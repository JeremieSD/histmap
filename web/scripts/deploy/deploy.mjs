// Deploy histmap to Cloudflare Pages (static files + Functions) and R2 (every .pmtiles file).
// usage: npm run deploy -- [--dry-run | --yes] [--site <url>]
//   default / --dry-run  print every step and command; run no command, change no file, no network
//   --yes                build, upload the changed R2 files, deploy Pages, check every R2 file through the site
//   --site <url>         the deployed site for the check (default https://histmap.pages.dev)
// Steps (main): build -> splitLarge (+ _routes.json, limits) -> uploadChanged -> deployPages -> verifyRemote.
// The script never creates Cloudflare resources (D1, bucket, Pages project): see docs/deploy/cloudflare.md.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { R2_FILES, listFiles } from './r2-files.mjs';
import { MAX_RULES, routesFor, writeRoutes } from './routes.mjs';

const require = createRequire(import.meta.url);
const WEB = resolve(import.meta.dirname, '../..');

// Cloudflare Pages: at most 25 MiB for one static file and 20,000 files for one deploy.
export const PAGES_MAX_FILE = 26_214_400;
export const PAGES_MAX_FILES = 20_000;
// wrangler 4.173.1 (r2 object put and r2 bulk put): at most 300 MiB for one file (MAX_UPLOAD_SIZE_BYTES).
export const R2_MAX_PUT = 314_572_800;
export const BUCKET = 'histmap-data';
export const PROJECT = 'histmap';
export const BRANCH = 'main';
export const DEFAULT_SITE = 'https://histmap.pages.dev';
export const VERIFY_CONCURRENCY = 8;

const toPosix = (p) => p.split('\\').join('/');

/** Throws if `path` or a folder between `root` and `path` is a symbolic link or junction. */
function assertNoLink(root, path) {
  const rel = relative(root, path);
  if (rel.startsWith('..')) throw new Error(`refusing: ${path} is not under ${root}`);
  let cur = root;
  for (const seg of ['', ...rel.split(/[\\/]/).filter(Boolean)]) {
    cur = seg ? join(cur, seg) : cur;
    let st;
    try {
      st = lstatSync(cur);
    } catch {
      return; // not there: nothing to delete through it
    }
    if (st.isSymbolicLink()) throw new Error(`refusing to delete: a link (symlink or junction) at ${cur}`);
  }
}

/** Step 1. vite build (mode data) with the API and the data version (git short sha). */
export function build({ dryRun, run, log, web = WEB, distDir = join(web, 'dist') }) {
  // vite empties dist/ before the build; never let it do that through a link.
  assertNoLink(web, join(distDir, 'data'));
  const vite = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
  const args = [vite, 'build', '--mode', 'data'];
  if (dryRun) {
    log(`$ VITE_SEARCH_API=/api VITE_DATA_VERSION=$(git rev-parse --short HEAD) node ${toPosix(relative(web, vite))} build --mode data`);
    return;
  }
  const sha = run('git', ['rev-parse', '--short', 'HEAD'], { cwd: web, capture: true }).trim();
  if (!/^[0-9a-f]{4,40}$/.test(sha)) throw new Error(`git rev-parse gave "${sha}"`);
  log(`$ VITE_SEARCH_API=/api VITE_DATA_VERSION=${sha} node ${toPosix(relative(web, vite))} build --mode data`);
  run(process.execPath, args, { cwd: web, env: { ...process.env, VITE_SEARCH_API: '/api', VITE_DATA_VERSION: sha } });
}

/**
 * Step 2a. Removes every R2 key (R2_FILES of dataDir) from dist/data; the R2 upload reads them from dataDir.
 * Checks every folder on the way for links first and deletes nothing if one is found. Never deletes a folder.
 */
export function splitLarge(distDir, dataDir, { dryRun = false, log = console.log } = {}) {
  const keys = R2_FILES(dataDir);
  const distData = join(distDir, 'data');
  const targets = keys.map((k) => join(distData, ...k.split('/')));
  for (const t of targets) assertNoLink(distDir, t);
  const removed = [];
  for (const [i, t] of targets.entries()) {
    let st;
    try {
      st = lstatSync(t);
    } catch {
      continue;
    }
    if (!st.isFile()) throw new Error(`refusing to delete: ${t} is not a file`);
    if (!dryRun) unlinkSync(t);
    removed.push(keys[i]);
  }
  log(`${dryRun ? 'would remove' : 'removed'} ${removed.length} of ${keys.length} R2 files from ${toPosix(distData)}`);
  return { keys, removed };
}

/**
 * Step 2b. Pages limits on the static files of `dir` (paths in `exclude` skipped: the R2 files in a dry run)
 * and on the _routes.json rules (`routes`, else dir/_routes.json when it is there).
 */
export function checkLimits(dir, {
  exclude = [], routes, maxFile = PAGES_MAX_FILE, maxFiles = PAGES_MAX_FILES, log = console.log,
} = {}) {
  const skip = new Set(exclude);
  const files = listFiles(dir).filter((f) => !skip.has(f)).map((path) => ({ path, size: statSync(join(dir, ...path.split('/'))).size }));
  const big = files.filter((f) => f.size > maxFile);
  if (big.length) {
    throw new Error(`files above ${maxFile} bytes (Pages limit, 25 MiB): ${big.map((f) => `${f.path} (${f.size} bytes)`).join(', ')}`);
  }
  if (files.length > maxFiles) throw new Error(`${files.length} files; Pages allows at most ${maxFiles} in one deploy`);
  const r = routes ?? (existsSync(join(dir, '_routes.json')) ? JSON.parse(readFileSync(join(dir, '_routes.json'), 'utf8')) : null);
  const rules = r ? r.include.length + r.exclude.length : 0;
  if (rules > MAX_RULES) throw new Error(`_routes.json has ${rules} rules; Pages allows at most ${MAX_RULES}`);
  const largest = files.reduce((a, f) => (a && a.size >= f.size ? a : f), null);
  const total = files.reduce((s, f) => s + f.size, 0);
  log(`static: ${files.length} files, ${total} bytes; largest ${largest?.path} (${largest?.size} bytes); _routes.json ${rules} rules`);
  return { files: files.length, bytes: total, largest, rules };
}

/** Throws if an R2 file is above what wrangler uploads (300 MiB). `sizes`: key -> { size }. */
export function checkR2Sizes(sizes) {
  const big = Object.entries(sizes).filter(([, v]) => v.size > R2_MAX_PUT);
  if (big.length) {
    throw new Error(`R2 files above ${R2_MAX_PUT} bytes (wrangler r2 upload limit, 300 MiB); nothing was uploaded: ${
      big.map(([k, v]) => `${k} (${v.size} bytes)`).join(', ')}`);
  }
}

function md5(file) {
  return new Promise((ok, fail) => {
    const h = createHash('md5');
    createReadStream(file).on('data', (b) => h.update(b)).on('error', fail).on('end', () => ok(h.digest('hex')));
  });
}

/**
 * Size and MD5 of each key, compared with `manifest` (the last verified upload).
 * changed: new keys and keys whose size or MD5 differs. gone: manifest keys no longer in the data.
 */
export async function r2Plan(dataDir, keys, manifest = {}) {
  const current = {};
  for (const k of keys) {
    const file = join(dataDir, ...k.split('/'));
    current[k] = { size: statSync(file).size, md5: await md5(file) };
  }
  const changed = keys.filter((k) => manifest[k]?.size !== current[k].size || manifest[k]?.md5 !== current[k].md5);
  const gone = Object.keys(manifest).filter((k) => !(k in current)).sort();
  return { current, changed, gone };
}

function readManifest(outDir) {
  const f = join(outDir, 'r2-manifest.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
}

/** Step 3. Uploads the changed R2 files with one `wrangler r2 bulk put --remote`. */
export async function uploadChanged(dataDir, keys, { dryRun, run, outDir, log, wrangler }) {
  const plan = await r2Plan(dataDir, keys, readManifest(outDir));
  checkR2Sizes(plan.current);
  const bytes = plan.changed.reduce((s, k) => s + plan.current[k].size, 0);
  log(`R2: ${keys.length} files; ${plan.changed.length} new or changed (${bytes} bytes) since the last verified upload`);
  if (plan.gone.length) log(`R2: ${plan.gone.length} keys of the last upload are not in the data (left in the bucket): ${plan.gone.join(', ')}`);
  const list = join(outDir, 'r2-upload.json');
  const args = ['r2', 'bulk', 'put', BUCKET, '--remote', '--filename', list, '--force', '--concurrency', String(VERIFY_CONCURRENCY)];
  if (!plan.changed.length) {
    log('R2: nothing to upload');
    return plan;
  }
  log(`$ npx wrangler ${args.map((a) => (a === list ? toPosix(relative(WEB, list) || list) : a)).join(' ')}`);
  if (dryRun) return plan;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(list, JSON.stringify(plan.changed.map((key) => ({ key, file: join(dataDir, ...key.split('/')) }))));
  wrangler(args);
  return plan;
}

/** Step 4. Direct upload of dist/ (and functions/) to the Pages project, production branch. */
export function deployPages({ dryRun, log, wrangler }) {
  const args = ['pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', BRANCH];
  log(`$ npx wrangler ${args.join(' ')}`);
  if (!dryRun) wrangler(args);
}

/**
 * Step 5 (--yes only). GET <site>/data/<key> with Range bytes=0-0 for every key: 206 and a Content-Range total
 * equal to the local size. bulk put does not report each file, so this is the upload check.
 */
export async function verifyRemote(siteUrl, keys, sizes, { fetch = globalThis.fetch, concurrency = VERIFY_CONCURRENCY, log = console.log } = {}) {
  const base = siteUrl.replace(/\/+$/, '');
  const bad = [];
  let next = 0;
  async function worker() {
    while (next < keys.length) {
      const i = next++;
      const key = keys[i];
      try {
        const res = await fetch(`${base}/data/${key}`, { headers: { Range: 'bytes=0-0' } });
        await res.body?.cancel();
        const m = /^bytes \d+-\d+\/(\d+)$/.exec(res.headers.get('Content-Range') ?? '');
        if (res.status !== 206) bad.push({ i, key, reason: `status ${res.status} (expected 206)` });
        else if (!m) bad.push({ i, key, reason: `no Content-Range total (${res.headers.get('Content-Range')})` });
        else if (Number(m[1]) !== sizes[key]) bad.push({ i, key, reason: `Content-Range total ${m[1]}, local size ${sizes[key]}` });
      } catch (e) {
        bad.push({ i, key, reason: `request failed: ${e.message}` });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, worker));
  bad.sort((a, b) => a.i - b.i);
  log(`remote check ${base}: ${keys.length - bad.length} of ${keys.length} R2 files OK`);
  for (const b of bad.slice(0, 50)) log(`  BAD ${b.key}: ${b.reason}`);
  if (bad.length > 50) log(`  ... and ${bad.length - 50} more`);
  return { bad: bad.map(({ key, reason }) => ({ key, reason })) };
}

export function parseArgs(argv) {
  const o = { dryRun: true, yes: false, explicitDry: false, site: DEFAULT_SITE };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--yes') o.yes = true;
    else if (a === '--dry-run') o.explicitDry = true;
    else if (a === '--site') o.site = argv[++i];
    else if (a.startsWith('--site=')) o.site = a.slice(7);
    else throw new Error(`unknown argument ${a}`);
  }
  if (!/^https:\/\/[^/\s]+/.test(o.site ?? '')) throw new Error(`--site needs an https:// URL (got ${o.site})`);
  o.dryRun = !o.yes || o.explicitDry; // --dry-run wins over --yes
  return o;
}

/** Runs a command; returns stdout when capture is set. Throws on a non-zero exit. */
export function runCommand(cmd, args, { cwd = WEB, env = process.env, capture = false } = {}) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (exit ${r.status})`);
  return r.stdout ?? '';
}

export async function main(argv, {
  run = runCommand, fetch = globalThis.fetch, log = console.log,
  web = WEB, dataDir = join(web, 'public', 'data'), distDir = join(web, 'dist'), outDir = join(web, 'deploy-out'),
} = {}) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    log(e.message);
    log('usage: npm run deploy -- [--dry-run | --yes] [--site <url>]');
    return 2;
  }
  const { dryRun } = o;
  const wranglerJs = join(dirname(require.resolve('wrangler/package.json')), 'bin', 'wrangler.js');
  const wrangler = (args) => run(process.execPath, [wranglerJs, ...args], { cwd: web, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  try {
    if (dryRun) log('DRY RUN: no command runs, no file changes, no network. Add --yes to deploy.');
    if (!existsSync(join(dataDir, 'basemaps'))) throw new Error(`missing ${dataDir}/basemaps (the full data set is not in public/data)`);

    log('== build');
    build({ dryRun, run, log, web, distDir });

    log('== splitLarge');
    const routes = routesFor(dataDir);
    let limits;
    let keys;
    if (dryRun) {
      // Nothing is built or removed: check what dist/ (or public/, which vite copies) would hold.
      const dir = existsSync(distDir) ? distDir : dirname(dataDir);
      log(`(limits from the files in ${toPosix(dir)} as they are now, without the R2 files)`);
      ({ keys } = existsSync(distDir) ? splitLarge(distDir, dataDir, { dryRun, log }) : { keys: R2_FILES(dataDir) });
      log(`would write ${toPosix(join(distDir, '_routes.json'))}`);
      limits = checkLimits(dir, { exclude: keys.map((k) => `data/${k}`), routes, log });
    } else {
      ({ keys } = splitLarge(distDir, dataDir, { log }));
      writeRoutes(dataDir, join(distDir, '_routes.json'));
      limits = checkLimits(distDir, { log });
    }
    const sizes = Object.fromEntries(keys.map((k) => [k, { size: statSync(join(dataDir, ...k.split('/'))).size }]));
    checkR2Sizes(sizes);
    const r2Bytes = Object.values(sizes).reduce((s, v) => s + v.size, 0);
    const r2Largest = keys.reduce((a, k) => (a && sizes[a].size >= sizes[k].size ? a : k), null);
    log(`R2 keys: ${keys.length}, ${r2Bytes} bytes; largest ${r2Largest} (${sizes[r2Largest]?.size} bytes, limit ${R2_MAX_PUT})`);

    log('== uploadChanged');
    const plan = await uploadChanged(dataDir, keys, { dryRun, run, outDir, log, wrangler });

    log('== deployPages');
    deployPages({ dryRun, log, wrangler });

    log('== verifyRemote');
    if (dryRun) {
      log(`would GET ${o.site}/data/<key> with Range: bytes=0-0 for ${keys.length} keys (expect 206 and the local size)`);
      log(`summary: R2 ${keys.length} keys / ${r2Bytes} bytes; static ${limits.files} files / ${limits.bytes} bytes; `
        + `largest static ${limits.largest?.path} (${limits.largest?.size} bytes); _routes.json ${limits.rules} rules`);
      log('DRY RUN done: nothing was changed.');
      return 0;
    }
    const check = await verifyRemote(o.site, keys, Object.fromEntries(keys.map((k) => [k, plan.current[k].size])), { fetch, log });
    if (check.bad.length) {
      log(`remote check failed for ${check.bad.length} files; the R2 manifest is not updated, so the next deploy uploads them again`);
      return 1;
    }
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'r2-manifest.json'), JSON.stringify(plan.current, null, 1) + '\n');
    log(`deployed; wrote ${toPosix(join(outDir, 'r2-manifest.json'))}`);
    return 0;
  } catch (e) {
    log(`deploy stopped: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
