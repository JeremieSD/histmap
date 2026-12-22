// Who held the land of today's countries in each year of the border data: npm run history:land
// -> briefings-work/history/land.json: { years, countries: { id: { year: [[state, share in %], ...] } } }.
// The writers see with it what the map shows. The data has errors: it is no source for a fact.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../countries.mjs';
import { SNAPSHOTS, countriesToday, polygonsIn } from './areas.mjs';
import { labelOf } from './names.mjs';
import { contains, mainPart, pointsIn } from './small-map.mjs';

const work = fileURLToPath(new URL('../../../briefings-work/history/', import.meta.url));
mkdirSync(work, { recursive: true });
const figures = JSON.parse(readFileSync(new URL('../../../public/briefings/figures.json', import.meta.url), 'utf8')).countries;
const today = countriesToday();
const points = new Map(COUNTRY_LIST.map(({ id }) => {
  const at = figures[id].at.slice(0, 2);
  const polygons = today.get(id) ?? [];
  if (!polygons.length) console.log(`${id}: no area in the last snapshot; its place is one point`);
  return [id, polygons.length ? pointsIn(mainPart(polygons, at).polygons) : [[at[1], at[0]]]];
}));
const countries = Object.fromEntries(COUNTRY_LIST.map((c) => [c.id, {}]));
for (const year of SNAPSHOTS) {
  const polygons = polygonsIn(year);
  for (const [id, list] of points) {
    const count = new Map();
    let last;
    for (const [x, y] of list) {
      // The next point is mostly in the same state.
      if (!last || !contains(last, x, y)) last = polygons.find((p) => contains(p, x, y));
      const name = last ? labelOf(last) : null;
      if (name) count.set(name, (count.get(name) ?? 0) + 1);
    }
    const shares = [...count].map(([name, n]) => [name, Math.round((n / list.length) * 100)]).filter(([, v]) => v >= 3).sort((a, b) => b[1] - a[1]);
    if (shares.length) countries[id][year] = shares;
  }
}
writeFileSync(`${work}land.json`, JSON.stringify({ years: SNAPSHOTS, countries }));
console.log(`land.json: ${SNAPSHOTS.length} years, ${COUNTRY_LIST.length} countries`);
