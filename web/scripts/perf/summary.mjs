// The medians of one batch against the speed budget, as Markdown tables. A value over the budget is bold;
// a dash is a result that is missing (a step failed or did not run).
// Usage: node scripts/perf/summary.mjs <results folder>
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUDGET } from './budget.mjs';

// [era button, era style id, name, hash of the cold load into the era]
export const ERAS = [
  ['antiquity', 'ptolemaic', 'Ptolemaic', '#y=-2999,117'],
  ['middle-ages', 'mappa', 'Mappa', '#y=500,1200'],
  ['early-modern', 'blaeu', 'Blaeu', '#y=1500,1650'],
  ['19th', 'imperial', 'Imperial', '#y=1800,1880'],
  ['20th', 'pictorial', 'Pictorial', '#y=1900,1938'],
  ['today', 'today', 'Today', ''],
];

const read = (dir, name) => (existsSync(join(dir, name)) ? JSON.parse(readFileSync(join(dir, name), 'utf8')) : null);
const round = (x) => (x === null || x === undefined ? null : Math.round(x));
/** A cell: the value, bold when it is over the limit (`atLeast`: under it). */
function cell(x, limit, atLeast = false) {
  const v = round(x);
  if (v === null) return '–';
  const over = limit !== undefined && (atLeast ? v < limit : v > limit);
  return over ? `**${v}**` : String(v);
}
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

export function summary(dir) {
  const era = { '1x': read(dir, 'era.json'), '4x': read(dir, 'era-cpu4.json'), net20: read(dir, 'era-net20.json') };
  const modes = ['1x', '4x', 'net20'];
  const out = [];
  out.push('### Era change (content ready, ms, median)');
  out.push(table(
    ['era', ...modes.flatMap((m) => [`${m} first`, `${m} revisit`])],
    [
      ['budget', ...modes.flatMap((m) => BUDGET.era[m].map(String))],
      ...ERAS.map(([button, , name]) => [name, ...modes.flatMap((m) => ['first', 'revisit'].map((p, i) => cell(era[m]?.median[p][button]?.contentReady, BUDGET.era[m][i])))]),
    ],
  ));
  const range = (m) => era[m]?.median.range['1600->1650']?.contentReady;
  const trange = (m) => era[m]?.median.trange['2010->2024']?.contentReady;
  out.push('### Year change (content ready, ms, median)');
  out.push(table(['change', ...modes], [
    [`Early modern 1600 -> 1650 (budget ${BUDGET.yearChange} at 1x)`, cell(range('1x'), BUDGET.yearChange), cell(range('4x')), cell(range('net20'))],
    ['Today 2010 -> 2024', cell(trange('1x')), cell(trange('4x')), cell(trange('net20'))],
  ]));
  out.push(`### Cold load to ready (ms; budget ${BUDGET.coldLoadNet20} at NET20)`);
  out.push(table(['era', '1x median', 'NET20 median', 'NET20 max'], ERAS.map(([, id, name]) => {
    const local = read(dir, `load-${id}.json`)?.median;
    const net = read(dir, `load-${id}-net20.json`)?.median;
    return [name, cell(local?.coldReady), cell(net?.coldReady, BUDGET.coldLoadNet20), cell(net?.coldReadyMax, BUDGET.coldLoadNet20)];
  })));
  const drag = { '1x': read(dir, 'drag.json'), '4x': read(dir, 'drag-cpu4.json') };
  out.push(`### Drag (fps during a 2 s slider drag, median; budget at least ${BUDGET.dragFps} at 1x)`);
  out.push(table(['era', '1x', '4x'], ERAS.map(([, id, name]) => [
    name, cell(drag['1x']?.median[id]?.during.fps, BUDGET.dragFps, true), cell(drag['4x']?.median[id]?.during.fps),
  ])));
  const blank = { '1x': read(dir, 'blank.json'), net20: read(dir, 'blank-net20.json') };
  const frames = (b, k) => (b ? `${cell(b.median[k].end.blankFrames, 0)} / ${cell(b.median[k].areas.blankFrames, 0)}` : '–');
  out.push('### Blank frames (lines / areas, median; the rule is 0)');
  out.push(table(['change', '1x', 'NET20'], [
    ['Early modern 1600 -> 1650', frames(blank['1x'], 'range'), frames(blank.net20, 'range')],
    ['Early modern -> 19th century', frames(blank['1x'], 'era'), frames(blank.net20, 'era')],
    ['19th century -> Middle Ages', frames(blank['1x'], 'eraMappa'), frames(blank.net20, 'eraMappa')],
  ]));
  return out.join('\n\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) {
    console.error('usage: node scripts/perf/summary.mjs <results folder>');
    process.exit(1);
  }
  console.log(summary(process.argv[2]));
}
