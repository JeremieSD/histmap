// The languages among the marker items (plan H, "map first, markers second"): below zoom 7 the today era
// shows their markers without a label, since a language marker sits near the middle of its country and its
// label ("Romanian", "Serbian") repeats the country name there.
// Usage: node scripts/cities/languages.mjs --out <dir> [--bbox w,s,e,n] [--cache <dir>]
// Writes <out>/languages.json: a sorted list of QIDs (numbers, as `qid` in the tiles), and
// <out>/languages-SOURCE.txt. Built like states.json (states.mjs), with the same SPARQL helpers.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClassTest, readItems } from './cityset.mjs';
import { instancesQuery, parseSparqlQids, sparql, subclassesQuery } from './states.mjs';
import { createWikidata } from './wikidata.mjs';

const EARTH = 2;
/** Language (Q34770): its instances and the instances of its subclasses. */
export const LANGUAGE_CLASSES = ['Q34770'];
/** The SPARQL answers are kept in the cache folder, so a second run makes no query. */
const CANDIDATES_FILE = 'languages-candidates.json';
/** Classes per instances query: language has about 16,000 subclasses, too many for one request URL. */
const CLASSES_PER_QUERY = 400;

/**
 * Candidate QIDs: the items with coordinates that are an instance of a subclass of LANGUAGE_CLASSES (the
 * subclasses in one query, as for the states; the instances in queries of CLASSES_PER_QUERY classes). The
 * answer is kept in `cacheDir`.
 */
export async function languageCandidates(cacheDir, options) {
  const path = join(cacheDir, CANDIDATES_FILE);
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const classes = parseSparqlQids(await sparql(subclassesQuery(LANGUAGE_CLASSES), options), 'cls');
  const found = new Set();
  for (let i = 0; i < classes.length; i += CLASSES_PER_QUERY) {
    const answer = await sparql(instancesQuery(classes.slice(i, i + CLASSES_PER_QUERY)), options);
    for (const q of parseSparqlQids(answer, 'item')) found.add(q);
  }
  const candidates = [...found];
  writeFileSync(path, JSON.stringify(candidates));
  return candidates;
}

/**
 * The languages among the marker items: the Earth rows of `items` (in `bbox` [w, s, e, n] when given)
 * that are in `candidates` and whose P31 passes the class test for LANGUAGE_CLASSES. Returns the QIDs as
 * numbers, sorted.
 */
export async function selectLanguages({ items, candidates, wikidata, bbox = null }) {
  const wanted = new Set(candidates);
  const inBox = (r) => !bbox || (r.lon >= bbox[0] && r.lat >= bbox[1] && r.lon <= bbox[2] && r.lat <= bbox[3]);
  const qids = items
    .filter((r) => (r.globe ?? EARTH) === EARTH && wanted.has(`Q${r.qid}`) && inBox(r))
    .map((r) => `Q${r.qid}`);
  const entities = await wikidata.entities([...new Set(qids)]);
  const isLanguage = createClassTest(wikidata, { targets: LANGUAGE_CLASSES, maxDepth: 10 });
  await isLanguage.prepare([...entities.values()].flatMap((e) => e.claims.P31 ?? []));
  const languages = [];
  for (const e of entities.values()) {
    if (await isLanguage(e.claims.P31 ?? [])) languages.push(Number(e.id.slice(1)));
  }
  return languages.sort((a, b) => a - b);
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  // Own parser, as in states.mjs: `--bbox -12,34,42,62` starts with a dash.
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
    console.error('usage: node scripts/cities/languages.mjs --out <dir> [--bbox w,s,e,n] [--cache <dir>]');
    process.exit(1);
  }
  const itemsPath = join(args.cache, 'items.parquet');
  if (!existsSync(itemsPath)) {
    console.error(`${itemsPath} is missing: copy items.parquet from the Rust builder there (see scripts/cities/README.md)`);
    process.exit(1);
  }
  const items = await readItems(itemsPath);
  const candidates = await languageCandidates(args.cache);
  const bbox = args.bbox ? args.bbox.split(',').map(Number) : null;
  const languages = await selectLanguages({ items, candidates, wikidata: createWikidata({ cacheDir: args.cache }), bbox });
  const text = JSON.stringify(languages);
  const out = join(args.out, 'languages.json');
  writeFileSync(`${out}.part`, text);
  renameSync(`${out}.part`, out);
  writeFileSync(join(args.out, 'languages-SOURCE.txt'), [
    'Languages (languages.json): Wikidata, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/',
    'Source: https://www.wikidata.org (P31, P279, P625; the items of items.parquet)',
    '',
  ].join('\n'));
  console.log(`${candidates.length} candidates, ${languages.length} languages in the marker data, ${text.length} bytes → ${out}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
