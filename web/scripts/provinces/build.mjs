// Builds the provinces of the modern map (plan H, spec section 5) into <out>/provinces.json (label points
// with local names per year) and <out>/provinces-lines.json (boundary lines between provinces of one
// country), from Natural Earth admin-1 units merged by merge.json, the border snapshots from 2000 (which
// state holds each province) and Wikidata labels; the sources and licences go to <out>/provinces-SOURCE.txt.
// Usage: node scripts/provinces/build.mjs --out <dir> [--bbox w,s,e,n] [--borders <dir>] [--cache <dir>] [--ne-cache <dir>]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import polygonClipping from 'polygon-clipping';
import { polygonsOf } from '../borders/lib.mjs';
import { controlLookup, controllersIn, plainLetters } from '../cities/names.mjs';
import { CURATED as CURATED_CITIES } from '../cities/curated.mjs';
import { createWikidata } from '../cities/wikidata.mjs';
import { englishName, groupUnits, labelPoint, provinceLines, provinceTimeline, stripGeneric } from './lib.mjs';

const MAX_BYTES = 3e6; // budget per output file
const FROM_YEAR = 2000; // the border snapshots from this year give control (the today era)
const LINE_TOLERANCE = 0.004; // degrees: about 0.7 px at zoom 8
const LINE_DIGITS = 3; // 0.001 degrees: about 0.2 px at zoom 8
const NE_COMMIT = '693f11422f4e08d2da4566b854dda53eb7c39fb3'; // the same Natural Earth commit as the borders
const NE_FILE = 'ne_10m_admin_1_states_provinces.geojson';
const NE_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_COMMIT}/geojson/${NE_FILE}`;

const here = dirname(fileURLToPath(import.meta.url));
const pinned = JSON.parse(readFileSync(join(here, 'files.json'), 'utf8'));

// Own parser: values like `--bbox -12,34,42,62` start with a dash, which node:util parseArgs refuses.
const args = {
  cache: resolve(here, '../../../../histmap-cities-cache'),
  'ne-cache': resolve(here, '../../../../histmap-borders-cache'),
  borders: resolve(here, '../../public/data/borders'),
};
for (let i = 2; i < process.argv.length; i += 2) {
  const m = /^--(out|bbox|borders|cache|ne-cache)$/.exec(process.argv[i]);
  if (!m || process.argv[i + 1] === undefined) {
    args.out = undefined;
    break;
  }
  args[m[1]] = process.argv[i + 1];
}
if (!args.out) {
  console.error('usage: node scripts/provinces/build.mjs --out <dir> [--bbox w,s,e,n] [--borders <dir>] [--cache <dir>] [--ne-cache <dir>]');
  process.exit(1);
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Path of the cached Natural Earth file; downloads it when it is missing or its checksum is wrong. */
async function cached(file, url) {
  mkdirSync(args['ne-cache'], { recursive: true });
  const path = join(args['ne-cache'], file);
  if (existsSync(path) && sha256(readFileSync(path)) === pinned[file]) return path;
  console.log(`download ${file}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== pinned[file]) throw new Error(`${file}: checksum does not match files.json`);
  writeFileSync(`${path}.part`, buf);
  renameSync(`${path}.part`, path);
  return path;
}

const started = Date.now();
const rules = JSON.parse(readFileSync(join(here, 'merge.json'), 'utf8'));
const { CURATED_PROVINCES = {}, CURATED_EN = {} } = await import(pathToFileURL(join(here, 'curated.mjs')).href);
const curated = new Map(Object.entries(CURATED_PROVINCES));
const hbQids = JSON.parse(readFileSync(join(here, '../borders/hb-qids.json'), 'utf8'));
const languageStates = new Map(Object.entries(JSON.parse(readFileSync(join(here, '../cities/state-languages.json'), 'utf8'))));

const ne = JSON.parse(readFileSync(await cached(NE_FILE, NE_URL), 'utf8'));
const groups = groupUnits(ne.features, rules);

// Units per country before and after the merge; a country with more than 40 provinces is a candidate
// for a rule in merge.json (README: decisions).
const perCountry = new Map();
for (const f of ne.features) {
  const c = f.properties.adm0_a3;
  if (!perCountry.has(c)) perCountry.set(c, { name: f.properties.admin, units: 0, provinces: 0 });
  perCountry.get(c).units++;
}
for (const g of groups.values()) perCountry.get(g.adm0).provinces++;
console.log('country  units -> provinces (flag: more than 40)');
for (const [c, n] of [...perCountry].sort((a, b) => b[1].units - a[1].units)) {
  if (n.units < 20 && n.units === n.provinces) continue;
  const rule = rules.merge[c] ? ` merged by ${rules.merge[c].field}` : '';
  console.log(`${c} ${n.name}: ${n.units} -> ${n.provinces}${rule}${n.provinces > 40 ? '  FLAG >40' : ''}`);
}
// A rule that leaves units out (a field value without a group) shows here.
for (const g of groups.values()) {
  if (rules.merge[g.adm0] && !g.merged) console.warn(`warning: ${g.adm0} unit "${g.features[0].properties.name}" not in a merge group`);
}

// Polygons per province: the units' polygons (for the lines) and, for a province of several units, their
// union (for the label point).
for (const g of groups.values()) {
  g.polygons = g.features.flatMap((f) => polygonsOf(f));
  let shape = g.polygons;
  if (g.features.length > 1) {
    try {
      shape = polygonClipping.union(...g.polygons.map((p) => [p]));
    } catch (e) {
      console.warn(`warning: union of ${g.key} failed (${e.message}); label on its largest unit`);
    }
  }
  g.label = labelPoint(shape);
}

// One province per QID: a QID on provinces of two countries (a Natural Earth error) stays with a merged
// province (its QID is checked in merge.json), else with the largest.
const byQid = new Map();
for (const g of groups.values()) {
  if (!g.qid || !g.label) continue;
  const other = byQid.get(g.qid);
  if (other) console.warn(`warning: ${g.qid} on ${other.key} and ${g.key}; the larger one keeps it`);
  if (!other || g.merged > other.merged || (g.merged === other.merged && g.label.area > other.label.area)) byQid.set(g.qid, g);
}
const provinces = [...byQid.values()].map((g) => ({ id: g.qid, qid: g.qid, adm0: g.adm0, ...g.label }));
console.log(`${ne.features.length} admin-1 units -> ${groups.size} provinces, ${provinces.length} with a QID`);

// The state that holds each province's label point in each snapshot from 2000.
const indexPath = join(args.borders, 'index.json');
const indexText = readFileSync(indexPath, 'utf8');
const snapshots = JSON.parse(indexText).filter((s) => s.year >= FROM_YEAR);
const years = snapshots.map((s) => s.year);
const table = new Map(provinces.map((p) => [p.id, []]));
for (const s of snapshots) {
  const { features } = JSON.parse(readFileSync(join(args.borders, s.areas ?? s.file), 'utf8'));
  controllersIn(features, provinces, hbQids).forEach((q, k) => table.get(provinces[k].id).push(q));
}
if (readFileSync(indexPath, 'utf8') !== indexText) {
  console.error(`${indexPath} changed during the build (borders rebuilt): run the build again`);
  process.exit(1);
}

// Wikidata: the provinces, the states and countries, and their languages (as the city build).
const wikidata = createWikidata({ cacheDir: args.cache });
const provinceEntities = await wikidata.entities(provinces.map((p) => p.qid));
const states = new Set();
for (const qids of table.values()) for (const q of qids) if (q) states.add(q);
for (const e of provinceEntities.values()) if (e.claims.P17?.[0]) states.add(e.claims.P17[0]);
for (const q of languageStates.values()) states.add(q);
const stateEntities = await wikidata.entities([...states]);
// Languages of the states and of the provinces themselves (a province's own official languages go first).
const languages = await wikidata.entities(
  [...stateEntities.values(), ...provinceEntities.values()].flatMap((e) => [...(e.claims.P37 ?? []), ...(e.claims.P2936 ?? [])]),
);
const codeless = [...languages.values()].filter((e) => !e.claims.P424 && !e.claims.P218);
const parents = await wikidata.entities(codeless.flatMap((e) => e.claims.P279 ?? []));
// Capital cities (P36): a genitive region name takes its capital's name when the stems match.
const capitals = await wikidata.entities([...provinceEntities.values()].flatMap((e) => e.claims.P36 ?? []));
const entities = new Map([...capitals, ...stateEntities, ...languages, ...parents, ...provinceEntities]);

const stats = {};
const ctx = { entities, languageStates, stateLanguages: rules.stateLanguages, curated, stats, controlAt: controlLookup(years, table) };
const label = (qid) => entities.get(qid)?.labels?.en ?? entities.get(qid)?.labels?.mul ?? qid;

// The merged provinces with their QID labels, to check merge.json by eye.
const merged = [...byQid.values()].filter((g) => g.merged);
console.log(`merged provinces (${merged.length}): ${merged.map((g) => `${g.key}=${label(g.qid)}`).join('; ')}`);

const box = args.bbox?.split(',').map(Number);
const inBox = (lon, lat) => !box || (lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3]);
const out = [];
const needCurated = [];
for (const p of provinces) {
  const names = provinceTimeline(p, years, ctx);
  if (names.some((n) => n.name === null)) {
    const holders = [...new Set(table.get(p.id).map((q) => (q ? label(q) : 'none')))].join('/');
    needCurated.push(`${p.id} ${p.adm0} ${label(p.id)} (${holders})`);
  }
  if (names.every((n) => n.name === null) || !inBox(p.lon, p.lat)) continue;
  const labels = entities.get(p.id)?.labels ?? {};
  // The English name: the checked one of the curated table, else the label without generic words.
  const en = CURATED_EN[p.id] ?? englishName(plainLetters(labels.en ?? labels.mul ?? ''));
  out.push({ id: p.id, lon: p.lon, lat: p.lat, area: p.area, en, names });
}
console.log(`name rules (provinces per rule, in any year; curated names not counted): ${Object.entries(stats).map(([k, v]) => `${k} ${v.size}`).join(', ')}`);
console.log(`provinces that need a curated name (no accepted label in a year; Task 5): ${needCurated.length}`);
for (const line of needCurated) console.log(`  ${line}`);

// Provinces whose capital (P36), or the province itself, is in the city table: written with the full set
// (no box) to capitals.json, where the test checks that a province named after its capital agrees with the
// city's checked name.
if (!box) {
  const cityQids = new Set(CURATED_CITIES.map((c) => c.qid));
  const pairs = {};
  for (const p of out) {
    const city = cityQids.has(p.id) ? p.id : entities.get(p.id)?.claims?.P36?.find((q) => cityQids.has(q));
    if (!city) continue;
    const cityLabels = entities.get(city)?.labels ?? {};
    pairs[p.id] = { city, cityEn: stripGeneric(plainLetters(cityLabels.en ?? cityLabels.mul ?? '')) || null, en: p.en, names: p.names };
  }
  const rows = Object.entries(pairs).map(([q, v]) => `  ${JSON.stringify(q)}: ${JSON.stringify(v)}`);
  const text = ['{', rows.join(',\n'), '}', ''].join('\n');
  writeFileSync(join(here, 'capitals.json'), text);
  console.log(`capitals.json: ${Object.keys(pairs).length} provinces with a capital (or themselves) in the city table`);
}

// Lines between provinces of one country; the sample keeps the lines that reach into its box.
const lines = provinceLines(groups, LINE_TOLERANCE, LINE_DIGITS);
if (box) {
  for (const f of lines.features) f.geometry.coordinates = f.geometry.coordinates.filter((line) => line.some(([x, y]) => inBox(x, y)));
  lines.features = lines.features.filter((f) => f.geometry.coordinates.length);
}

const texts = { 'provinces.json': JSON.stringify(out), 'provinces-lines.json': JSON.stringify(lines) };
for (const [file, text] of Object.entries(texts)) {
  const bytes = Buffer.byteLength(text);
  if (bytes > MAX_BYTES) {
    console.error(`${file} would be ${(bytes / 1e6).toFixed(2)} MB (budget 3 MB): nothing written`);
    process.exit(1);
  }
}
mkdirSync(args.out, { recursive: true });
for (const [file, text] of Object.entries(texts)) {
  const path = join(args.out, file);
  writeFileSync(`${path}.part`, text);
  renameSync(`${path}.part`, path);
  console.log(`${path}: ${(Buffer.byteLength(text) / 1e6).toFixed(2)} MB`);
}
writeFileSync(
  join(args.out, 'provinces-SOURCE.txt'),
  [
    'Province shapes (provinces.json label points and areas, provinces-lines.json): Natural Earth 1:10m admin-1 states and provinces, public domain, https://www.naturalearthdata.com',
    `Source: https://github.com/nvkelso/natural-earth-vector (commit ${NE_COMMIT}), geojson/${NE_FILE}`,
    'Province names: Wikidata, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ (labels, P17, P37, P2936, P1705)',
    'Changed: units merged into first-level provinces (merge.json), label points and lines derived, lines simplified;',
    'names romanized (plain Latin letters), generic words removed, merged into year ranges by the state that holds each province.',
    '',
  ].join('\n'),
);
console.log(`${out.length} provinces with a name, ${lines.features.reduce((n, f) => n + f.geometry.coordinates.length, 0)} lines, ${((Date.now() - started) / 1000).toFixed(1)} s`);
