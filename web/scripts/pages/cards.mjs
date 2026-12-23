// The pictures of link previews: node scripts/pages/cards.mjs [id id ...]
// Writes public/briefings/cards/<id>.jpg for each country (its land today, from its history file) and for the general pages.
// They stay in git, because the build has no browser. Make a picture again when a name, an outline or a colour changes.
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { classOf, compareRows } from '../../src/countries/compare.js';
import { esc, h } from '../../src/countries/html.js';
import { colourOf } from '../../src/countries/site.js';
import { worldMap } from '../../src/countries/world-map.js';
import { CARD, reader } from './plugin.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = `${root}public/briefings/cards/`;
mkdirSync(out, { recursive: true });
const get = reader();
const only = process.argv.slice(2);

const font = (subset) => readFileSync(`${root}node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-${subset}-600-normal.woff2`).toString('base64');
const RANGE = { latin: 'U+0000-00FF, U+2013-2014', 'latin-ext': 'U+0100-02FF, U+1E00-1EFF' };
const faces = Object.entries(RANGE).map(([s, range]) => `@font-face { font-family: Card; font-weight: 600; src: url(data:font/woff2;base64,${font(s)}) format('woff2'); unicode-range: ${range}; }`).join('\n');
const css = `${faces}
  body { margin: 0; width: ${CARD.width}px; height: ${CARD.height}px; position: relative; overflow: hidden; background: #0d1533; font-family: Card; color: #efe3c4; }
  svg { position: absolute; }
  .own { right: 0; top: 0; width: 560px; height: 420px; }
  .own .land { fill: #26305a; stroke: #0d1533; stroke-width: 1; } .own .it { stroke: #efe3c4; stroke-width: 1.5; stroke-linejoin: round; }
  .old { inset: 0; width: 100%; height: 100%; } .old path { stroke: #0d1533; stroke-width: 0.5; stroke-linejoin: round; } .old .land { fill: #26305a; } .old .it { fill: none; stroke: #efe3c4; stroke-width: 1.2; }
  .fade { position: absolute; inset: 0; background: linear-gradient(90deg, #0d1533 30%, rgba(13, 21, 51, 0) 46%), linear-gradient(0deg, rgba(7, 11, 26, 0.75), rgba(7, 11, 26, 0) 34%); }
  .fade.low { background: linear-gradient(0deg, rgba(7, 11, 26, 0.95) 12%, rgba(7, 11, 26, 0) 60%); }
  h1 { position: absolute; left: 32px; right: 32px; bottom: 24px; margin: 0; font-size: 76px; line-height: 0.95; letter-spacing: -0.01em; }
  h1.long { font-size: 58px; }
  p { position: absolute; left: 34px; top: 24px; margin: 0; font-size: 26px; color: #c9a54a; }
  .world { width: 800px; left: 0; top: -8px; } .world path { stroke: #0d1533; stroke-width: 0.7; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .world .dot { stroke-width: 5; stroke-linecap: round; }`;
const RAMP = { none: '#26305a', s0: '#5e4c27', s1: '#86692c', s2: '#b08a38', s3: '#d4b05c', s4: '#f2dc9f' };
const ramp = Object.entries(RAMP).map(([k, v]) => `.world .${k} { fill: ${v}; } .world .dot.${k} { stroke: ${v}; }`).join('\n');
const card = (title, picture, low) => `<!doctype html><meta charset="utf-8"><style>${css}\n${ramp}</style>${picture}<div class="fade${low ? ' low' : ''}"></div><p>histmap</p><h1${title.length > 20 ? ' class="long"' : ''}>${esc(title)}</h1>`;

const entries = get('index.json');
const world = get('world.json');
const rows = compareRows({ index: entries, figures: get('figures.json'), long: get('long-term.json') });
const byNumber = (by) => worldMap({ world, classOf: (id) => classOf(by, rows.find((r) => r.id === id)?.values[by], get('long-term.json').now), label: '' });
const byColour = () => {
  const colours = entries.map((e) => `.world [data-id='${e.id}'] { fill: ${colourOf(e.id) ?? RAMP.none}; } .world .dot[data-id='${e.id}'] { stroke: ${colourOf(e.id) ?? RAMP.none}; }`).join('\n');
  return `<style>${colours}</style>${worldMap({ world, classOf: () => 'none', label: '' })}`;
};

const cards = new Map([
  ['histmap', () => card('The world and its history', byColour(), true)],
  ['countries', () => card('Countries today', byColour(), true)],
  ['compare', () => card('Compare countries', byNumber('fertility'), true)],
  ['groups', () => card('Armed groups', byNumber('deaths'), true)],
  ['forecasts', () => card('Forecasts', byNumber('vote'), true)],
  // The world of the year 200, each state in its colour on the globe.
  ['states', () => { const { land, states, own } = get('states/roman-empire.json').map; return card('Old states', h('svg', { class: 'old', viewBox: '0 40 480 252' }, h('path', { class: 'land', d: land }), states.map(([, fill, d]) => h('path', { fill, d })), h('path', { class: 'it', d: own })), true); }],
]);
for (const { id, name } of entries) {
  cards.set(id, () => {
    const { outline, points } = get(`history/${id}.json`);
    const map = points.findLast((p) => p.map)?.map; // the newest borders: the land round the country
    return card(name, h('svg', { class: 'own', viewBox: '0 0 480 360' }, map && [map.land, ...map.states.map(([, , d]) => d)].map((d) => d && h('path', { class: 'land', d })), h('path', { class: 'it', fill: colourOf(id) ?? '#c9a54a', d: outline })));
  });
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: CARD });
let n = 0;
for (const [id, make] of cards) {
  if (only.length && !only.includes(id)) continue;
  await page.setContent(make());
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}${id}.jpg`, type: 'jpeg', quality: 78 });
  n += 1;
}
await browser.close();
console.log(`${n} pictures in public/briefings/cards/`);
