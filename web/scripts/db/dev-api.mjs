// Local Cloudflare Pages run with the full data: search and item links through /api on the local D1,
// every .pmtiles file from the local R2 (functions/data/[[path]].js). Needs web/public/data (the full data set)
// and a loaded local D1 (npm run db:d1:local -- --sql db-out).
// usage: node scripts/db/dev-api.mjs [--seed-r2] [--no-build]
//   --seed-r2   put every .pmtiles file (R2_FILES) from public/data into the local R2 bucket first
//   --no-build  use the dist/ that is there
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { R2_FILES } from '../deploy/r2-files.mjs';
import { writeRoutes } from '../deploy/routes.mjs';
import { WRANGLER, wrangler } from './d1-local.mjs';

const require = createRequire(import.meta.url);
const WEB = resolve(import.meta.dirname, '../..');
const PORT = '5198';
const BUCKET = 'histmap-data';
const DATA = join(WEB, 'public', 'data');

const args = process.argv.slice(2);

if (!existsSync(join(DATA, 'basemaps'))) {
  console.error(`missing ${DATA}/basemaps (the full data set is not in public/data)`);
  process.exit(1);
}

if (!args.includes('--no-build')) {
  const vite = join(require.resolve('vite/package.json'), '..', 'bin', 'vite.js');
  const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'data'], {
    cwd: WEB,
    stdio: 'inherit',
    env: { ...process.env, VITE_SEARCH_API: '/api' },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// _routes.json from the data that is there, as the deploy does.
writeRoutes(DATA, join(WEB, 'dist', '_routes.json'));

if (args.includes('--seed-r2')) {
  // One wrangler process for all files (r2 bulk put, a key/file list in JSON).
  const keys = R2_FILES(DATA);
  const tmp = mkdtempSync(join(tmpdir(), 'histmap-r2-'));
  try {
    const list = join(tmp, 'r2-files.json');
    writeFileSync(list, JSON.stringify(keys.map((key) => ({ key, file: join(DATA, ...key.split('/')) }))));
    const t = Date.now();
    wrangler(['r2', 'bulk', 'put', BUCKET, '--local', '--filename', list]);
    console.log(`R2: ${keys.length} files in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const child = spawn(process.execPath, [WRANGLER, 'pages', 'dev', 'dist', '--port', PORT], {
  cwd: WEB,
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
