// Builds the app for the speed scripts: a production build in mode "data" (.env.data, the full data set) into
// perf-out/dist/, without public/ (gigabytes; server.mjs links public/data and public/fonts while it serves).
// Usage: npm run perf:build
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { DIST, WEB, removeLinks } from './server.mjs';

if (!existsSync(join(WEB, 'public', 'data', 'borders', 'index.json'))) {
  console.error('public/data has no full data set: build it first (README.md, "Map data of the era styles")');
  process.exit(1);
}
// why: emptying the build folder must never meet a link into public/ (a run that was stopped hard leaves them)
removeLinks(DIST);
await build({ root: WEB, mode: 'data', publicDir: false, logLevel: 'warn', build: { outDir: DIST, emptyOutDir: true } });
const commit = execFileSync('git', ['describe', '--always', '--dirty'], { cwd: WEB, encoding: 'utf8' }).trim();
writeFileSync(join(DIST, 'perf-build.json'), `${JSON.stringify({ commit, built: new Date().toISOString() })}\n`);
console.log(`perf build of ${commit} in ${DIST}`);
