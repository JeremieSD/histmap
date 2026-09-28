// Makes builder/tests/fixtures/sample-dump.json: real Wikidata items, trimmed to the fields
// the builder reads, in the dump layout ("[", one entity per line with ",", "]").
import { writeFileSync } from 'node:fs';

const UA = 'histmap-builder/0.1 (make-sample-fixture script)';
const KEEP_CLAIMS = ['P625', 'P31', 'P279', 'P585', 'P571', 'P580', 'P1619', 'P582', 'P576'];
const ENWIKI = '?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.';

const QUERIES = {
  bce_battles: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q178561; wdt:P625 ?c; wdt:P585 ?d. ${ENWIKI} FILTER(YEAR(?d) < 0) } ORDER BY ?item LIMIT 15`,
  castles: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q23413; wdt:P625 ?c; wdt:P571 ?d. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
  undated_cities: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q515; wdt:P625 ?c. ${ENWIKI} FILTER NOT EXISTS { ?item wdt:P571 ?x } } ORDER BY ?item LIMIT 15`,
  moon: `SELECT DISTINCT ?item WHERE { ?item p:P625/psv:P625/wikibase:geoGlobe wd:Q405. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
  mars: `SELECT DISTINCT ?item WHERE { ?item p:P625/psv:P625/wikibase:geoGlobe wd:Q111. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sparql(query) {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' } });
  if (!res.ok) throw new Error(`SPARQL HTTP ${res.status}`);
  const json = await res.json();
  return json.results.bindings.map((b) => b.item.value.split('/').pop());
}

async function entity(qid) {
  const res = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`EntityData ${qid}: HTTP ${res.status}`);
  const json = await res.json();
  return Object.values(json.entities)[0];
}

function trim(e) {
  const claims = {};
  for (const p of KEEP_CLAIMS) if (e.claims?.[p]) claims[p] = e.claims[p];
  const sitelinks = {};
  for (const [k, v] of Object.entries(e.sitelinks ?? {})) sitelinks[k] = { site: k, title: v.title, badges: [] };
  const en = e.labels?.en;
  return {
    type: e.type,
    id: e.id,
    labels: en ? { en } : [],
    claims: Object.keys(claims).length ? claims : [],
    sitelinks: Object.keys(sitelinks).length ? sitelinks : [],
  };
}

const ids = [];
for (const [name, q] of Object.entries(QUERIES)) {
  const found = await sparql(q);
  console.log(`${name}: ${found.length} items`);
  ids.push(...found);
  await sleep(1000);
}
const lines = [];
for (const qid of [...new Set(ids)]) {
  const e = trim(await entity(qid));
  console.log(`${qid}  ${e.labels.en?.value ?? '(no label)'}`);
  lines.push(JSON.stringify(e));
  await sleep(200);
}
writeFileSync('builder/tests/fixtures/sample-dump.json', `[\n${lines.join(',\n')}\n]\n`);
console.log(`wrote ${lines.length} entities`);
