// Identity colour fixtures (Plan I, task 3): read the full border snapshots before the year 2000 and write
//  - test/fixtures/colours/names-all.json: every distinct area/label `name` and `ruler`, with its roles,
//    feature count, total area (km²) and years (the shape of countries/names-2000.json);
//  - test/fixtures/colours/neighbours-all.json: the pairs [a, b, count, rulers] (a < b) of area names that
//    touch, with the number of snapshots in which they touch and the distinct [ruler of a, ruler of b]
//    (null for none) of the touching areas, so a test colours each side as identityOf({ name, ruler }) does
//    in the snapshots where they touch.
// Touching is the rule of scripts/countries/extract.mjs (TOUCH_KM). When the pairs file would be over
// MAX_BYTES, only pairs where both names have areaKm2 >= MIN_AREA_KM2 are kept, and the file says so.
// The snapshots are read one at a time (the full set is about 290 MB of JSON).
// Usage: node scripts/colours/extract.mjs [bordersDir]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOUCH_KM, namesOf, neighbourPairs } from '../countries/extract.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const BEFORE_YEAR = 2000;
const MAX_BYTES = 1.5 * 1024 * 1024;
const MIN_AREA_KM2 = 1000;

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Joins an area's name and ruler into the one `name` that neighbourPairs reads.
const SEP = '\u0001';

/** The snapshots of the index, read lazily; each one's touching pairs go into `union`
 *  (key -> [a, b, count, Map of ruler pairs]). */
function* snapshotsOf(dir, index, union) {
  for (const e of index) {
    const areas = readJson(join(dir, e.areas)).features;
    const labels = readJson(join(dir, e.lines)).features.filter((f) => f.properties.k === 'label');
    const byRuler = areas
      .filter((f) => f.properties.name)
      .map((f) => ({ ...f, properties: { name: `${f.properties.name}${SEP}${f.properties.ruler || ''}` } }));
    const seen = new Set();
    for (const [x, y] of neighbourPairs(byRuler, TOUCH_KM)) {
      const [nx, rx] = x.split(SEP), [ny, ry] = y.split(SEP);
      if (nx === ny) continue;
      const [a, ra, b, rb] = nx < ny ? [nx, rx, ny, ry] : [ny, ry, nx, rx];
      const key = `${a}\u0000${b}`;
      if (!union.has(key)) union.set(key, [a, b, 0, new Map()]);
      const row = union.get(key);
      if (!seen.has(key)) row[2] += 1;
      seen.add(key);
      row[3].set(`${ra}${SEP}${rb}`, [ra || null, rb || null]);
    }
    yield { year: e.year, areas, labels };
  }
}

/** Code-unit order of two strings (not localeCompare, so the output does not depend on the locale). */
const byCodeUnits = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
/** Order of two rulers (null first). */
const byRulerName = (x, y) => (x === y ? 0 : x === null ? -1 : y === null ? 1 : byCodeUnits(x, y));

function main() {
  const dir = process.argv[2] ?? join(WEB, 'public', 'data', 'borders');
  const index = readJson(join(dir, 'index.json')).filter((e) => e.year < BEFORE_YEAR);
  const years = index.map((e) => e.year);
  const union = new Map();
  const names = namesOf(snapshotsOf(dir, index, union));
  const out = join(WEB, 'test', 'fixtures', 'colours');
  mkdirSync(out, { recursive: true });
  const namesText = `${JSON.stringify({ years, names }, null, 1)}\n`;
  writeFileSync(join(out, 'names-all.json'), namesText);
  let pairs = [...union.values()]
    .map(([a, b, count, rulers]) => [a, b, count, [...rulers.values()].sort((x, y) => byRulerName(x[0], y[0]) || byRulerName(x[1], y[1]))])
    .sort((x, y) => byCodeUnits(x[0], y[0]) || byCodeUnits(x[1], y[1]));
  let text = `${JSON.stringify({ touchKm: TOUCH_KM, pairs })}\n`;
  const allPairs = pairs.length;
  if (Buffer.byteLength(text) > MAX_BYTES) {
    const area = new Map(names.map((n) => [n.name, n.areaKm2]));
    pairs = pairs.filter(([a, b]) => (area.get(a) ?? 0) >= MIN_AREA_KM2 && (area.get(b) ?? 0) >= MIN_AREA_KM2);
    const rule = `only pairs where both names have areaKm2 >= ${MIN_AREA_KM2} (all pairs: ${allPairs})`;
    text = `${JSON.stringify({ touchKm: TOUCH_KM, rule, pairs })}\n`;
  }
  writeFileSync(join(out, 'neighbours-all.json'), text);
  console.log(`${years.length} snapshots, ${names.length} names (${Buffer.byteLength(namesText)} bytes), `
    + `${pairs.length} of ${allPairs} neighbour pairs (${Buffer.byteLength(text)} bytes)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
