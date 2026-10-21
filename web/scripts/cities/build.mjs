// Builds the era city names (spec 4) into <out>/cities.json: the city set (Wikidata items and Pleiades),
// the state that holds each city in each border snapshot, and each city's name timeline; the sources and
// licences go to <out>/cities-SOURCE.txt.
// Usage: node scripts/cities/build.mjs --out <dir> [--bbox w,s,e,n] [--borders <dir>] [--cache <dir>]
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ERAS, eraFor } from '../../src/eras.js';
import { curatedTwins, loadCitySet } from './cityset.mjs';
import { cityEnglish, controlLookup, controllersIn, resolveName, shadowed, timeline } from './names.mjs';
import { COMMIT as PLEIADES_COMMIT, SOURCES as PLEIADES_SOURCES, ensurePleiades, loadPleiades } from './pleiades.mjs';
import { createWikidata } from './wikidata.mjs';

const MAX_BYTES = 3e6; // cities.json budget
const SHARE_FROM = -2999; // slider minimum (3000 BCE): the step shares count from here

const here = dirname(fileURLToPath(import.meta.url));

// Own parser: values like `--bbox -12,34,42,62` start with a dash, which node:util parseArgs refuses.
const args = { cache: resolve(here, '../../../../histmap-cities-cache'), borders: resolve(here, '../../public/data/borders') };
for (let i = 2; i < process.argv.length; i += 2) {
  const m = /^--(out|bbox|borders|cache)$/.exec(process.argv[i]);
  if (!m || process.argv[i + 1] === undefined) {
    args.out = undefined;
    break;
  }
  args[m[1]] = process.argv[i + 1];
}
if (!args.out) {
  console.error('usage: node scripts/cities/build.mjs --out <dir> [--bbox w,s,e,n] [--borders <dir>] [--cache <dir>]');
  process.exit(1);
}

const itemsPath = join(args.cache, 'items.parquet');
if (!existsSync(itemsPath)) {
  console.error(`${itemsPath} is missing: copy items.parquet from the Rust builder there (see scripts/cities/README.md)`);
  process.exit(1);
}
const indexPath = join(args.borders, 'index.json');
const indexText = readFileSync(indexPath, 'utf8');
const snapshots = JSON.parse(indexText);
const years = snapshots.map((s) => s.year);

// The checked name table (Task 5); an empty table until it exists.
const curatedPath = join(here, 'curated.mjs');
const { CURATED = [] } = existsSync(curatedPath) ? await import(pathToFileURL(curatedPath).href) : {};
const curated = new Map(CURATED.map((c) => [c.qid, c.names]));
const hbQids = JSON.parse(readFileSync(join(here, '../borders/hb-qids.json'), 'utf8'));
// State items without languages (mostly Cliopatria dynasty items) → a language-bearing item (a mapping).
const languageStates = new Map(Object.entries(JSON.parse(readFileSync(join(here, 'state-languages.json'), 'utf8'))));

const started = Date.now();
await ensurePleiades(args.cache);
const pleiades = loadPleiades(args.cache);
const wikidata = createWikidata({ cacheDir: args.cache });
// The cities of the checked table are always in the set (they are named by hand).
// First checked year per city: Pleiades names without a language tag are not used before it.
const checkedFrom = new Map(CURATED.map((c) => [c.qid, Math.min(...c.names.map((n) => n.from ?? -Infinity))]));
let cities = await loadCitySet({ itemsPath, wikidata, pleiades, always: [...curated.keys()], checkedFrom, log: console.log });
if (args.bbox) {
  const [w, s, e, n] = args.bbox.split(',').map(Number);
  cities = cities.filter((c) => c.lon >= w && c.lon <= e && c.lat >= s && c.lat <= n);
}
console.log(`${cities.length} cities`);

// The state that holds each city in each snapshot (one snapshot file in memory at a time).
const table = new Map(cities.map((c) => [c.id, []]));
// Since Plan G a snapshot is split into `lines` and `areas` files; the areas give control.
for (const s of snapshots) {
  const { features } = JSON.parse(readFileSync(join(args.borders, s.areas ?? s.file), 'utf8'));
  controllersIn(features, cities, hbQids).forEach((q, k) => table.get(cities[k].id).push(q));
}
if (readFileSync(indexPath, 'utf8') !== indexText) {
  console.error(`${indexPath} changed during the build (borders rebuilt): run the build again`);
  process.exit(1);
}

// Wikidata: the cities, the states and modern countries, and their languages.
const states = new Set();
for (const qids of table.values()) for (const q of qids) if (q) states.add(q);
const cityEntities = await wikidata.entities(cities.map((c) => c.qid));
for (const e of cityEntities.values()) if (e.claims.P17?.[0]) states.add(e.claims.P17[0]);
for (const q of languageStates.values()) states.add(q);
const stateEntities = await wikidata.entities([...states]);
const languages = await wikidata.entities([...stateEntities.values()].flatMap((e) => [...(e.claims.P37 ?? []), ...(e.claims.P2936 ?? [])]));
// A language without a code takes the code of its parent language (names.mjs `languagesOf`).
const codeless = [...languages.values()].filter((e) => !e.claims.P424 && !e.claims.P218);
const parents = await wikidata.entities(codeless.flatMap((e) => e.claims.P279 ?? []));
const entities = new Map([...cityEntities, ...stateEntities, ...languages, ...parents]);

const round = (v) => Math.round(v * 1e4) / 1e4;
// A city within 10 km of a checked city has no label in the years the checked city names the place.
const twins = curatedTwins(cities, curated);
const ctx = { curated, pleiades, entities, languageStates, twins, controlAt: controlLookup(years, table) };
const out = [];
const steps = new Map(ERAS.map((e) => [e.id, [0, 0, 0, 0, 0]]));
const early = [0, 0]; // before 1800: [steps 1–3, all]
for (const city of cities) {
  const names = timeline(city, years, ctx);
  // Shares over the shown cities (spec 4.2): cities that have a label in some year, in the years they exist
  // (a city with no known start from its first named year; not where a checked city names the place).
  if (names.every((n) => n.name === null)) continue;
  const first = names[0].from ?? names.find((n) => n.name !== null).from ?? -Infinity;
  const last = names.at(-1).to ?? Infinity;
  for (const year of years) {
    if (year < SHARE_FROM || year < first || year > last || shadowed(city, year, ctx)) continue;
    const { step } = resolveName(city, year, ctx);
    steps.get(eraFor(year))[step - 1]++;
    if (year < 1800) {
      early[1]++;
      if (step <= 3) early[0]++;
    }
  }
  // `en`: the English name for the hover text "Local (English)" (Plan H, spec goal 6).
  const local = names.map((n) => n.name);
  const en = cityEnglish(entities.get(city.qid)?.labels, local) ?? cityEnglish({ en: city.label }, local);
  out.push({ id: city.id, lon: round(city.lon), lat: round(city.lat), rank: city.rank, en, names });
}

console.log('share of shown cities per step, per era (city-snapshot pairs from 3000 BCE, cities with a label in some year):');
console.log('era         pairs     1 table  2 Pleiades  3 state  4 modern  5 none');
for (const [era, counts] of steps) {
  const total = counts.reduce((a, b) => a + b, 0);
  const pct = (n) => `${((100 * n) / (total || 1)).toFixed(1)}%`.padStart(8);
  console.log(`${era.padEnd(10)} ${String(total).padStart(7)} ${counts.map(pct).join('   ')}`);
}
console.log(`before 1800: steps 1-3 give ${((100 * early[0]) / (early[1] || 1)).toFixed(1)}% (target 60%)`);
const istanbul = out.find((c) => c.id === 'Q406');
if (istanbul) console.log(`Istanbul: ${istanbul.names.map((n) => `${n.from}..${n.to ?? ''} ${n.name}`).join(' | ')}`);

const text = JSON.stringify(out);
const bytes = Buffer.byteLength(text);
if (bytes > MAX_BYTES) {
  console.error(`cities.json would be ${(bytes / 1e6).toFixed(2)} MB (budget 3 MB): not written`);
  process.exit(1);
}
const path = join(args.out, 'cities.json');
writeFileSync(`${path}.part`, text);
renameSync(`${path}.part`, path);
writeFileSync(
  join(args.out, 'cities-SOURCE.txt'),
  [
    'City names (cities.json): Wikidata, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/',
    'Source: https://www.wikidata.org (labels, P17, P37, P2936, P1584 and the items of items.parquet)',
    'City names also from Pleiades (https://pleiades.stoa.org), CC BY 3.0, licence https://creativecommons.org/licenses/by/3.0/',
    `Source: https://github.com/isawnyu/pleiades.datasets (commit ${PLEIADES_COMMIT}), files ${Object.values(PLEIADES_SOURCES)
      .filter((u) => u.endsWith('.csv'))
      .map((u) => u.split(`${PLEIADES_COMMIT}/`)[1])
      .join(' and ')}`,
    'Changed: romanized (plain Latin letters), merged into year ranges.',
    '',
  ].join('\n'),
);
console.log(`${path}: ${out.length} cities with a name, ${(bytes / 1e6).toFixed(2)} MB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
