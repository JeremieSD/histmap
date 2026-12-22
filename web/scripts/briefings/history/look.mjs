// The small maps of the drafts as one picture for each country: npm run history:look -- id id ...
// -> briefings-work/history/look/<id>.png. A reader of the drafts looks at them: does each map fit its text?
// With `--years 1914,1920` it shows these years, to choose a map.
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { SNAPSHOTS, countriesToday, polygonsIn } from './areas.mjs';
import { FRAME, outlineOf, smallMap, smallView } from './small-map.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const work = `${root}briefings-work/history/`;
mkdirSync(`${work}look`, { recursive: true });
const args = process.argv.slice(2);
const at = args.indexOf('--years');
const years = at < 0 ? null : args.splice(at, 2)[1].split(',').map(Number);
const figures = JSON.parse(readFileSync(`${root}public/briefings/figures.json`, 'utf8')).countries;
const { countries: land } = JSON.parse(readFileSync(`${work}land.json`, 'utf8'));
const today = countriesToday();
const states = new Map();
const statesOf = (y) => { if (!states.has(y)) states.set(y, polygonsIn(y)); return states.get(y); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 100 } });
for (const id of args) {
  const view = smallView(today.get(id) ?? [], figures[id].at.slice(0, 2), statesOf(SNAPSHOTS.at(-1)));
  const outline = outlineOf(view);
  const points = years ? years.map((y) => ({ map: SNAPSHOTS.filter((s) => s <= y).at(-1), when: y, title: '' })) : JSON.parse(readFileSync(`${work}drafts/${id}.json`, 'utf8')).points;
  const cards = points.map((p) => {
    if (p.map === null) return `<div><p><b>${esc(p.when)}</b> ${esc(p.title)}</p><p>no map</p></div>`;
    const m = smallMap(view, statesOf(p.map));
    // The names of the states that have a visible part, where their largest part is.
    const on = (land[id][p.map] ?? []).map(([n, v]) => `${n} ${v}%`).join(', ');
    return `<div><p><b>${esc(p.when)}</b> ${esc(p.title)}</p><svg viewBox="0 0 ${FRAME.w * 2} ${FRAME.h * 2}"><path d="${m.land}" fill="#232c4b"/>${m.states.map((s) => `<path d="${s.d}" fill="${s.colour}" fill-opacity=".66" stroke="#0d1533" stroke-width="1.5"/>`).join('')}<path d="${outline}" fill="none" stroke="#efe3c4" stroke-width="3"/></svg><p>Borders of ${p.map}: ${esc(on || 'no state on this land')}</p>
      <p class="all">In the picture: ${esc(m.states.map((s) => s.label).join(', '))}</p></div>`;
  }).join('');
  await page.setContent(`<style>body{background:#070b1a;color:#d8ccb0;font:14px serif;margin:12px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}p{margin:4px 0}svg{width:100%;background:#0d1533}.all{font-size:11px;opacity:.75}</style>${cards}`);
  await page.screenshot({ path: `${work}look/${id}.png`, fullPage: true });
  console.log(`${work}look/${id}.png`);
}
await browser.close();
