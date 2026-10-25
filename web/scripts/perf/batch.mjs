// The standard speed batch on the perf build (npm run perf:build first): the cold load into each era (1x, NET20),
// the era sequence (1x, CPU 4x, NET20), the drags (1x, CPU 4x) and the blank frames (1x, NET20). Each script runs
// in its own process; the server (server.mjs) runs on a free port and stops at the end. Prints the medians against
// the speed budget and writes them to perf-out/results/<label>/summary.md.
// Usage: npm run perf -- [--label <name>] [--runs 3] [--quick]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIST as dist, WEB as web, startPreview } from './server.mjs';
import { ERAS, summary } from './summary.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const args = { runs: 3, quick: false, label: null };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--quick') args.quick = true;
  else if (a === '--runs' && process.argv[i + 1]) args.runs = Number(process.argv[++i]);
  else if (a === '--label' && process.argv[i + 1]) args.label = process.argv[++i];
  else {
    console.error('usage: npm run perf -- [--label <name>] [--runs 3] [--quick]');
    process.exit(1);
  }
}
if (!existsSync(join(dist, 'perf-build.json'))) {
  console.error('no perf build: run npm run perf:build first');
  process.exit(1);
}
const { commit } = JSON.parse(readFileSync(join(dist, 'perf-build.json'), 'utf8'));
// why: the quick run is a check that the scripts work, not a measurement
const runs = args.quick ? 1 : args.runs;
const label = args.label ?? `${new Date().toISOString().slice(0, 10)}-${commit}${args.quick ? '-quick' : ''}`;
const results = join(web, 'perf-out', 'results', label);
mkdirSync(results, { recursive: true });

const steps = [];
if (args.quick) {
  steps.push({ script: 'load', label: 'today', env: {} }, { script: 'era', env: {} }, { script: 'drag', env: { ERAS: 'blaeu' } }, { script: 'blank', env: {} });
} else {
  for (const [, id, , hash] of ERAS) for (const env of [{}, { NET: '20' }]) steps.push({ script: 'load', label: id, env: { HASH: hash, ...env } });
  for (const env of [{}, { CPU: '4' }, { NET: '20' }]) steps.push({ script: 'era', env });
  for (const env of [{}, { CPU: '4' }]) steps.push({ script: 'drag', env });
  for (const env of [{}, { NET: '20' }]) steps.push({ script: 'blank', env });
}

/** Runs one script in its own process; gives true when it ends without an error. */
const run = (url, { script, label: l = '', env }) => new Promise((res) => {
  const child = spawn(process.execPath, [join(here, `${script}.mjs`), url, l, String(runs)], {
    cwd: web, stdio: 'inherit', env: { ...process.env, PERF_RESULTS: results, ...env },
  });
  child.on('exit', (code) => res(code === 0));
});

const { url, stop } = await startPreview();
console.log(`perf batch "${label}" on the build of ${commit} at ${url}: ${steps.length} steps, ${runs} run(s) each`);
const failed = [];
for (const step of steps) {
  const name = [step.script, step.label, ...Object.entries(step.env).map(([k, v]) => `${k}=${v}`)].filter(Boolean).join(' ');
  console.log(`\n== ${name}`);
  if (!(await run(url, step))) failed.push(name);
}
await stop();
const text = `# Speed batch ${label}\n\nBuild ${commit}; ${runs} run(s) per step; medians.\n\n${summary(results)}\n`;
writeFileSync(join(results, 'summary.md'), text);
console.log(`\n${text}`);
if (failed.length) console.log(`failed steps: ${failed.join('; ')}`);
console.log(`results in ${results}`);
