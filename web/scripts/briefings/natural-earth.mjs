// Today's countries from Natural Earth 1:10m (public domain), by one rule: land belongs to the state that administers it,
// but land that a state took by force and that the UN does not count as its own stays with the state that lost it
// (Crimea, the Golan Heights, East Jerusalem), and an area that broke away stays with its state (Transnistria, Abkhazia, Northern Cyprus,
// Somaliland). Western Sahara is a territory of its own. Kosovo and Taiwan have their own page, so they have their own area.
import { fileURLToPath } from 'node:url';
import clip from 'polygon-clipping';
import { createFetcher } from './fetch.mjs';

const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';
const get = createFetcher({ dir: fileURLToPath(new URL('../../briefings-work/cache', import.meta.url)) });
/** Codes of Natural Earth that differ from ISO 3166. */
const CODE = { XKX: 'KOS', PSE: 'PSX', SSD: 'SDS' };

const inRing = (x, y, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
};
const holds = (polygon, [x, y]) => inRing(x, y, polygon[0]) && !polygon.slice(1).some((hole) => inRing(x, y, hole));

/** -> { of(iso3): polygons [[ring, ...], ...], other: polygons of all land that no country of the list has } */
export async function countriesOfNaturalEarth(codes) {
  const read = async (name) => {
    const out = new Map();
    for (const { geometry: g, properties: p } of JSON.parse(await get(`${BASE}${name}.geojson`)).features) {
      const key = p.ADM0_A3;
      out.set(key, [...(out.get(key) ?? []), ...(g.type === 'Polygon' ? [g.coordinates] : g.coordinates)]);
    }
    return out;
  };
  const land = await read('ne_10m_admin_0_countries');
  const iso = await read('ne_10m_admin_0_countries_iso');
  const take = (code, test) => { const all = land.get(code); land.set(code, all.filter((p) => !test(p))); return all.filter(test); };

  land.set('UKR', clip.union(land.get('UKR'), take('RUS', (p) => holds(p, [34.1, 45.2]))));
  // What Israel holds but not in the view of the ISO: the Golan Heights, East Jerusalem and the strip at Latrun.
  const taken = clip.difference(land.get('ISR'), iso.get('ISR'));
  const golan = taken.filter((p) => holds(p, [35.78, 33.05]));
  if (!golan.length) throw new Error('the Golan Heights are not there');
  land.set('ISR', iso.get('ISR'));
  land.set('SYR', clip.union(land.get('SYR'), golan));
  land.set('PSX', clip.union(land.get('PSX'), taken.filter((p) => !golan.includes(p))));
  land.set('SOM', clip.union(land.get('SOM'), land.get('SOL')));
  land.delete('SOL');
  land.set('CYP', iso.get('CYP'));
  for (const code of ['CYN', 'CNM', 'ESB', 'WSB']) land.delete(code);
  land.set('KAZ', clip.union(land.get('KAZ'), land.get('KAB')));
  land.delete('KAB');
  // The border of Morocco and Western Sahara is the parallel of 27 degrees 40 minutes.
  const south = [[[-18, 20], [-8.6, 20], [-8.6, 27.667], [-18, 27.667], [-18, 20]]];
  const sahara = clip.intersection(land.get('MAR'), south);
  land.set('SAH', clip.union(land.get('SAH'), sahara));
  land.set('MAR', clip.difference(land.get('MAR'), south));

  const own = new Set(codes.map((c) => CODE[c] ?? c));
  for (const c of own) if (!land.has(c)) throw new Error(`no area for ${c}`);
  return { of: (code) => land.get(CODE[code] ?? code), other: [...land].filter(([c]) => !own.has(c) && c !== 'ATA').flatMap(([, p]) => p) };
}
