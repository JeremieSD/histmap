// The states and former states among the marker items (plan H, "map first, markers second"): the today
// era shows their markers without a label, since the country names on the map already name them.
// Usage: node scripts/cities/states.mjs --out <dir> [--bbox w,s,e,n] [--cache <dir>]
// Writes <out>/states.json: a sorted list of QIDs (numbers, as `qid` in the tiles), and <out>/states-SOURCE.txt.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COUNTRY_CLASSES, createClassTest, readItems } from './cityset.mjs';
import { createWikidata, defaultUserAgent } from './wikidata.mjs';

const SPARQL = 'https://query.wikidata.org/sparql';
const EARTH = 2;
/** The SPARQL answers are kept in the cache folder, so a second run makes no query. */
const CANDIDATES_FILE = 'states-candidates.json';

const values = (name, qids) => `VALUES ?${name} { ${qids.map((q) => `wd:${q}`).join(' ')} }`;

/** All subclasses (P279, any depth) of `classes`, the classes included. */
export function subclassesQuery(classes) {
  return `SELECT DISTINCT ?cls WHERE { ${values('c', classes)} ?cls wdt:P279* ?c . }`;
}

/** The items with coordinates (P625) whose P31 is one of `classes`. */
export function instancesQuery(classes) {
  return `SELECT DISTINCT ?item WHERE { ${values('cls', classes)} ?item wdt:P31 ?cls . ?item wdt:P625 [] . }`;
}

/** The QIDs of the variable `name` in a SPARQL JSON answer. */
export function parseSparqlQids(answer, name) {
  return answer.results.bindings.map((b) => b[name].value.split('/').pop());
}

async function sparql(query, { fetch = globalThis.fetch, userAgent = defaultUserAgent() } = {}) {
  const url = `${SPARQL}?query=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': userAgent } });
  if (!res.ok) throw new Error(`SPARQL: HTTP ${res.status}`);
  return res.json();
}

/**
 * Candidate QIDs: the items with coordinates that are an instance of a subclass of COUNTRY_CLASSES
 * (two small queries; the single query with P279* times out). The answer is kept in `cacheDir`.
 */
export async function stateCandidates(cacheDir, options) {
  const path = join(cacheDir, CANDIDATES_FILE);
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const classes = parseSparqlQids(await sparql(subclassesQuery(COUNTRY_CLASSES), options), 'cls');
  const candidates = parseSparqlQids(await sparql(instancesQuery(classes), options), 'item');
  writeFileSync(path, JSON.stringify(candidates));
  return candidates;
}

/**
 * The states among the marker items: the Earth rows of `items` (in `bbox` [w, s, e, n] when given) that
 * are in `candidates` and whose P31 passes the class test for COUNTRY_CLASSES (`createClassTest`, as the
 * capitals of the city set). Returns the QIDs as numbers, sorted.
 */
export async function selectStates({ items, candidates, wikidata, bbox = null }) {
  const wanted = new Set(candidates);
  const inBox = (r) => !bbox || (r.lon >= bbox[0] && r.lat >= bbox[1] && r.lon <= bbox[2] && r.lat <= bbox[3]);
  const qids = items
    .filter((r) => (r.globe ?? EARTH) === EARTH && wanted.has(`Q${r.qid}`) && inBox(r))
    .map((r) => `Q${r.qid}`);
  const entities = await wikidata.entities([...new Set(qids)]);
  const isState = createClassTest(wikidata, { targets: COUNTRY_CLASSES });
  await isState.prepare([...entities.values()].flatMap((e) => e.claims.P31 ?? []));
  const states = [];
  for (const e of entities.values()) if (await isState(e.claims.P31 ?? [])) states.push(Number(e.id.slice(1)));
  return states.sort((a, b) => a - b);
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  // Own parser, as in build.mjs: `--bbox -12,34,42,62` starts with a dash.
  const args = { cache: resolve(here, '../../../../histmap-cities-cache') };
  for (let i = 2; i < process.argv.length; i += 2) {
    const m = /^--(out|bbox|cache)$/.exec(process.argv[i]);
    if (!m || process.argv[i + 1] === undefined) {
      args.out = undefined;
      break;
    }
    args[m[1]] = process.argv[i + 1];
  }
  if (!args.out) {
    console.error('usage: node scripts/cities/states.mjs --out <dir> [--bbox w,s,e,n] [--cache <dir>]');
    process.exit(1);
  }
  const itemsPath = join(args.cache, 'items.parquet');
  if (!existsSync(itemsPath)) {
    console.error(`${itemsPath} is missing: copy items.parquet from the Rust builder there (see scripts/cities/README.md)`);
    process.exit(1);
  }
  const items = await readItems(itemsPath);
  const candidates = await stateCandidates(args.cache);
  const bbox = args.bbox ? args.bbox.split(',').map(Number) : null;
  const states = await selectStates({ items, candidates, wikidata: createWikidata({ cacheDir: args.cache }), bbox });
  const text = JSON.stringify(states);
  const out = join(args.out, 'states.json');
  writeFileSync(`${out}.part`, text);
  renameSync(`${out}.part`, out);
  writeFileSync(join(args.out, 'states-SOURCE.txt'), [
    'States (states.json): Wikidata, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/',
    'Source: https://www.wikidata.org (P31, P279, P625; the items of items.parquet)',
    '',
  ].join('\n'));
  console.log(`${candidates.length} candidates, ${states.length} states in the marker data, ${text.length} bytes → ${out}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
