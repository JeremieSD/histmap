// The border snapshots of the map (borders/<year>.areas.json) for the history of the countries, and the land of today's
// countries. small-map.mjs draws them.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { countryPageId } from '../../../src/countries/ids.js';
import { boxOf } from './small-map.mjs';

const own = fileURLToPath(new URL('../../../public/data/borders/', import.meta.url));
/** The full border set is not in git: `npm run borders`, or HISTMAP_BORDERS = the folder in another checkout. */
const dir = process.env.HISTMAP_BORDERS ? `${process.env.HISTMAP_BORDERS.replace(/[\\/]$/, '')}/` : own;
if (!existsSync(`${dir}index.json`)) throw new Error(`no border set in ${dir}: set HISTMAP_BORDERS`);

const FIRST_YEAR = -2999; // the start of the time slider
const index = JSON.parse(readFileSync(`${dir}index.json`, 'utf8')).filter((e) => e.year >= FIRST_YEAR);
export const SNAPSHOTS = index.map((e) => e.year);

const polygonsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/** The polygons of a snapshot: [{ name, ruler, year, rings, box }]. */
export function polygonsIn(year) {
  const { areas } = index.find((e) => e.year === year);
  return JSON.parse(readFileSync(dir + areas, 'utf8')).features
    .flatMap((f) => polygonsOf(f.geometry).map((rings) => ({ name: f.properties.name ?? null, ruler: f.properties.ruler ?? null, year, rings, box: boxOf(rings[0]) })));
}

/** The border data of 2024 shows Crimea as a part of Russia: these two take the borders of 2010. */
const BEFORE_2014 = new Set(['ukraine', 'russia']);

/** page id -> the polygons of today's country: the last snapshot, with the corrections of outlines.json. */
export function countriesToday() {
  const out = new Map();
  for (const [year, wanted] of [[SNAPSHOTS.at(-1), (id) => !BEFORE_2014.has(id)], [2010, (id) => BEFORE_2014.has(id)]]) {
    for (const p of polygonsIn(year)) {
      const id = countryPageId(p.name);
      if (id && wanted(id)) out.set(id, [...(out.get(id) ?? []), p]);
    }
  }
  const better = JSON.parse(readFileSync(new URL('outlines.json', import.meta.url), 'utf8'));
  for (const [id, polygons] of Object.entries(better)) out.set(id, polygons.map((rings) => ({ rings, box: boxOf(rings[0]) })));
  return out;
}
