// Loads the SQL files of `builder db` into the local D1 database (wrangler, .wrangler/state), in load order.
// usage: node scripts/db/d1-local.mjs --sql <dir>
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sqlFiles } from './local.mjs';

const require = createRequire(import.meta.url);
export const WRANGLER = join(require.resolve('wrangler/package.json'), '..', 'bin', 'wrangler.js');

/** Runs `wrangler <args>` in web/; returns stdout. Throws with the tail of the output on a non-zero exit. */
export function wrangler(args, { cwd = resolve(import.meta.dirname, '../..') } = {}) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  if (r.status !== 0) {
    const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').slice(-20).join('\n');
    throw new Error(`wrangler ${args.join(' ')} failed (${r.status}):\n${tail}`);
  }
  return r.stdout;
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--sql');
  const dir = i >= 0 ? args[i + 1] : undefined;
  if (!dir) {
    console.error('usage: node scripts/db/d1-local.mjs --sql <dir>');
    process.exit(2);
  }
  const sql = resolve(dir);
  const files = sqlFiles(sql);
  const t0 = Date.now();
  for (const [k, f] of files.entries()) {
    const t = Date.now();
    wrangler(['d1', 'execute', 'histmap', '--local', '--file', join(sql, f)]);
    console.log(`${k + 1}/${files.length} ${f} ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
  const out = wrangler(['d1', 'execute', 'histmap', '--local', '--json', '--command', 'SELECT count(*) AS n FROM items']);
  const items = JSON.parse(out)[0].results[0].n;
  const expected = JSON.parse(readFileSync(join(sql, 'report.json'), 'utf8')).items;
  console.log(JSON.stringify({ items, files: files.length, seconds: Math.round((Date.now() - t0) / 1000) }));
  if (items !== expected) {
    console.error(`item count ${items} differs from report.json (${expected})`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
