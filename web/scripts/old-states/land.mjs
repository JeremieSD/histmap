// Where each old state was, from the border data: npm run old-states:land -> briefings-work/states/land.json
// { years, states: { id: { area: { year: km² }, top: year of the largest area, before, after, now } } }
// `before` / `after`: who held its first land one snapshot earlier, and its last land one snapshot later; `now`: today's countries on its
// largest land, [country id, share of the state in %, share of the country in %]. A grid of cells of a quarter degree is exact enough.
// The data has errors: it is no source for a fact, and the writers see it as a help.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { oldStateAt } from '../../src/countries/old-states.js';
import { SNAPSHOTS, countriesToday, polygonsIn } from '../briefings/history/areas.mjs';
import { labelOf } from '../briefings/history/names.mjs';
import { STATES, namesOf } from './list.mjs';

const PER_DEGREE = 4;
const [W, H] = [360 * PER_DEGREE, 180 * PER_DEGREE];
const RAD = Math.PI / 180;
const cellArea = Array.from({ length: H }, (_, row) => (6371.0088 * RAD / PER_DEGREE) ** 2 * Math.cos((-90 + (row + 0.5) / PER_DEGREE) * RAD));

/** Calls `cell(index)` for each cell whose centre is in the polygon (even-odd rule, so holes stay empty). */
function fill({ rings, box }, cell) {
  const [low, high] = [Math.max(0, Math.floor((box[1] + 90) * PER_DEGREE)), Math.min(H - 1, Math.ceil((box[3] + 90) * PER_DEGREE))];
  let any = false;
  for (let row = low; row <= high; row++) {
    const y = -90 + (row + 0.5) / PER_DEGREE;
    const cuts = [];
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
      if ((yi > y) !== (yj > y)) cuts.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      for (let col = Math.max(0, Math.ceil((cuts[k] + 180) * PER_DEGREE - 0.5)); col < W && -180 + (col + 0.5) / PER_DEGREE < cuts[k + 1]; col++) { any = true; cell(row * W + col); }
    }
  }
  // A town or an island between the points of the grid.
  if (!any) cell(Math.min(H - 1, Math.floor(((box[1] + box[3]) / 2 + 90) * PER_DEGREE)) * W + Math.min(W - 1, Math.floor(((box[0] + box[2]) / 2 + 180) * PER_DEGREE)));
}
const sum = (cells) => { let s = 0; for (const c of cells) s += cellArea[Math.floor(c / W)]; return s; };

const names = namesOf();
/** The page id of a polygon, or null. */
const who = (p) => oldStateAt(names, { name: p.name, year: p.year, lon: (p.box[0] + p.box[2]) / 2, lat: (p.box[1] + p.box[3]) / 2 })?.page?.slice('state/'.length) ?? null;

const states = Object.fromEntries(STATES.filter((s) => s.id).map((s) => [s.id, { area: {}, cells: new Map() }]));
/** year -> cell -> index in `keys`: '=id' for a state with a page, or a label. */
const keys = [null];
const indexOf = new Map();
const keyIndex = (key) => { if (!indexOf.has(key)) { indexOf.set(key, keys.length); keys.push(key); } return indexOf.get(key); };
const rasters = new Map();
for (const year of SNAPSHOTS) {
  const raster = new Uint16Array(W * H);
  for (const p of polygonsIn(year)) {
    const id = who(p);
    const label = id ? `=${id}` : labelOf(p);
    if (!label) continue;
    const key = keyIndex(label);
    const own = id && states[id];
    if (own && !own.cells.has(year)) own.cells.set(year, new Set());
    fill(p, (c) => { raster[c] = key; own?.cells.get(year).add(c); });
  }
  rasters.set(year, raster);
}
const today = new Map();
const nowRaster = new Uint16Array(W * H);
const nowIds = [null];
for (const [id, polygons] of countriesToday()) {
  nowIds.push(id);
  let area = 0;
  for (const p of polygons) fill({ box: p.box, rings: p.rings }, (c) => { nowRaster[c] = nowIds.length - 1; area += cellArea[Math.floor(c / W)]; });
  today.set(id, area);
}

/** [[key, share in %]] of the cells in a raster, from `least` % on. */
function shares(cells, raster, nameOfKey, least, most) {
  const count = new Map();
  for (const c of cells) if (raster[c]) count.set(raster[c], (count.get(raster[c]) ?? 0) + cellArea[Math.floor(c / W)]);
  const all = sum(cells);
  return [...count].map(([k, a]) => [nameOfKey(k), Math.round((a / all) * 100), a]).filter(([, v]) => v >= least).sort((a, b) => b[2] - a[2]).slice(0, most);
}

const out = {};
for (const [id, { cells }] of Object.entries(states)) {
  const years = [...cells.keys()].sort((a, b) => a - b);
  if (!years.length) { console.log(`${id}: not in the border data`); continue; }
  const area = Object.fromEntries(years.map((y) => [y, Math.round(sum(cells.get(y)))]));
  const top = years.reduce((best, y) => (area[y] > area[best] ? y : best));
  const [first, last] = [years[0], years.at(-1)];
  const [previous, next] = [SNAPSHOTS[SNAPSHOTS.indexOf(first) - 1], SNAPSHOTS[SNAPSHOTS.indexOf(last) + 1]];
  const others = (list) => list.map(([k, v]) => [k, v]);
  out[id] = {
    area, top,
    before: previous === undefined ? [] : others(shares(cells.get(first), rasters.get(previous), (k) => keys[k], 10, 6)),
    after: next === undefined ? [] : others(shares(cells.get(last), rasters.get(next), (k) => keys[k], 10, 6)),
    now: Object.fromEntries(years.map((y) => [y, shares(cells.get(y), nowRaster, (k) => nowIds[k], 0, 60).map(([k, v, a]) => [k, v, Math.round((a / today.get(k)) * 100)]).filter(([, v, w]) => v >= 1 || w >= 25)])),
  };
}
const work = fileURLToPath(new URL('../../briefings-work/states/', import.meta.url));
mkdirSync(work, { recursive: true });
writeFileSync(`${work}land.json`, JSON.stringify({ years: SNAPSHOTS, states: out }));
console.log(`land.json: ${Object.keys(out).length} states`);
