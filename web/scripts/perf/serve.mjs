// Serves the perf build for one script alone, until Ctrl+C (which also removes the links of server.mjs).
// Usage: npm run perf:serve -- [--port 5311]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, startPreview } from './server.mjs';

const at = process.argv.indexOf('--port');
const port = at > 0 ? Number(process.argv[at + 1]) : 0;
if (!existsSync(join(DIST, 'perf-build.json'))) {
  console.error('no perf build: run npm run perf:build first');
  process.exit(1);
}
const { url } = await startPreview({ port });
console.log(`perf build at ${url} (Ctrl+C stops it)`);
