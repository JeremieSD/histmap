// Local Cloudflare Pages run with the full data: search and item links through /api on the local D1,
// the large PMTiles files from the local R2. Needs web/public/data (the full data set) and a loaded local D1
// (npm run db:d1:local -- --sql db-out).
// usage: node scripts/db/dev-api.mjs [--seed-r2] [--no-build]
//   --seed-r2   put the large files (LARGE_FILES) from public/data into the local R2 bucket first
//   --no-build  use the dist/ that is there
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { LARGE_FILES } from '../../functions/_lib/large-files.js';
import { WRANGLER, wrangler } from './d1-local.mjs';

const require = createRequire(import.meta.url);
const WEB = resolve(import.meta.dirname, '../..');
const PORT = '5198';
const BUCKET = 'histmap-data';

const args = process.argv.slice(2);

if (!args.includes('--no-build')) {
  const vite = join(require.resolve('vite/package.json'), '..', 'bin', 'vite.js');
  const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'data'], {
    cwd: WEB,
    stdio: 'inherit',
    env: { ...process.env, VITE_SEARCH_API: '/api' },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (args.includes('--seed-r2')) {
  for (const key of LARGE_FILES) {
    const file = join(WEB, 'public', 'data', key);
    if (!existsSync(file)) {
      console.error(`missing ${file} (the full data set is not in public/data)`);
      process.exit(1);
    }
    const t = Date.now();
    wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, '--local', '--file', file]);
    console.log(`R2 ${key} ${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
}

const child = spawn(process.execPath, [WRANGLER, 'pages', 'dev', 'dist', '--port', PORT], {
  cwd: WEB,
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
