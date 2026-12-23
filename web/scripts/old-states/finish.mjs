// Drafts -> pages of the old states: npm run old-states:finish [-- [--check] id id ...]
// Reads briefings-work/states/drafts/<id>.json, checks it, draws the small map, and writes public/briefings/states/<id>.json; with no ids
// also index.json and map.json (what the globe opens at a click). `--check` writes nothing. The proofs stay in the drafts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../briefings/countries.mjs';
import { yearsOf } from '../briefings/history/check.mjs';
import { checkState, checkStateSources } from './check.mjs';
import { STATES } from './list.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const work = `${root}briefings-work/states/`;
const out = `${root}public/briefings/states/`;
const args = process.argv.slice(2);
const onlyCheck = args.includes('--check');
const ids = args.filter((a) => !a.startsWith('--'));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const { states: land } = readJson(`${work}land.json`);
const allSources = readJson(`${work}sources.json`);
const byId = new Map(STATES.filter((s) => s.id).map((s) => [s.id, s]));

/** A name of `before` or `after` -> [name, address or null]: an old state with a page, or a country of today. */
const simple = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‐-―]/g, '-').replace(/^the /i, '').toLowerCase().trim();
const places = new Map();
for (const c of COUNTRY_LIST) for (const n of [c.name, c.title, c.inName]) if (n) places.set(simple(n), `country/${c.id}`);
for (const s of [...byId.values()].reverse()) for (const n of [...s.names.filter((x) => x.from === null).map((x) => x.name), s.article, s.name]) places.set(simple(n), `state/${s.id}`);
const COUNTRY_TODAY = new Set(COUNTRY_LIST.map((c) => simple(c.name)));
function linked(name, own) {
  const to = places.get(simple(name)) ?? null;
  // "Hungary" and "Poland" are also names in the border data for the old kingdoms: a bare country name is the country.
  const place = COUNTRY_TODAY.has(simple(name)) ? `country/${COUNTRY_LIST.find((c) => simple(c.name) === simple(name)).id}` : to;
  return [name, place === `state/${own}` ? null : place];
}

/** Today's countries on the land of the state: { all, most, part } by how much of each country it held. */
function todayOf(id, year) {
  const rows = land[id].now[year].filter(([, v, w]) => (v >= 3 && w >= 2) || w >= 50);
  const pick = (low, high) => rows.filter(([, , w]) => w >= low && w < high).map(([c]) => c);
  return { all: pick(85, 1000), most: pick(50, 85), part: pick(0, 50) };
}

/** The computed countries with the corrections of a draft: `today` adds a country that the borders leave out, `without` takes one away. */
function corrected(today, more, without, bad) {
  const has = Object.values(today).flat();
  for (const c of Object.values(more).flat()) if (has.includes(c)) bad.push(`today: the borders already give ${c}`);
  for (const c of without) if (!has.includes(c)) bad.push(`without: the borders do not give ${c}`);
  const of = (share) => [...today[share].filter((c) => !without.includes(c)), ...(more[share] ?? [])];
  return { all: of('all'), most: of('most'), part: of('part') };
}

/** The sources of a page and the pages that the reviewer added: { title, url, date }. */
function withAdded(sources, added, date) {
  const list = [...sources];
  for (const url of new Set(added.match(/https?:\/\/\S+[^\s.,;]/g) ?? [])) {
    const wiki = /^https:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(url);
    const title = wiki ? decodeURIComponent(wiki[1]).replaceAll('_', ' ') : new URL(url).hostname.replace(/^www\./, '');
    if (!list.some((s) => s.title === title)) list.push({ title, url, date });
  }
  return list;
}

let drawing;
let problems = 0;
const wanted = ids.length ? ids : [...byId.keys()].filter((id) => existsSync(`${work}drafts/${id}.json`));
if (!onlyCheck) mkdirSync(out, { recursive: true });
for (const id of wanted) {
  let bad;
  let draft;
  const notes = [];
  try {
    const state = byId.get(id);
    if (!state) throw new Error('not in list.txt');
    const file = readFileSync(`${work}dossiers/${id}.md`, 'utf8');
    const added = file.split(/^## Added by the reviewer.*$/m)[1] ?? '';
    // A fact that the reviewer looked up counts in every part, and its page is one more source.
    const texts = file.split(/^## THE MAP /m)[0].split(/^## SOURCE \d+: /m).slice(1).map((t) => (added ? `${t}\n${added.replace(/https?:\S+/g, '')}` : t));
    if (texts.length !== allSources[id].length) throw new Error('the dossier and its list of sources differ');
    draft = readJson(`${work}drafts/${id}.json`);
    const years = land[id] ? Object.keys(land[id].area).map(Number).sort((a, b) => a - b) : [];
    const known = [state.name, ...STATES.map((s) => s.name), ...COUNTRY_LIST.map((c) => c.name)];
    bad = [...checkState(draft, years), ...checkStateSources(draft, texts, known)];
    const [before, after] = [draft.before, draft.after].map((list) => (list ?? []).map((n) => linked(n, id)));
    const none = [...before, ...after].filter(([, to]) => !to).map(([n]) => n);
    if (none.length) notes.push(`no page for: ${none.join(', ')}`);
    const countries = (key, list = draft[key] ?? []) => list.map((n) => { const [, to] = linked(n, id); if (!to?.startsWith('country/')) bad.push(`${key}: ${n} is not a country with a page`); return to?.slice(8); });
    // With a map: { all: [...], most: [...], part: [...] }, the countries that the borders leave out. A plain list means `part`.
    const more = Object.fromEntries(Object.entries(Array.isArray(draft.today ?? []) ? { part: draft.today ?? [] } : draft.today).map(([share, list]) => [share, countries('today', list)]));
    const without = countries('without');
    const today = draft.map === null ? more : land[id]?.now[draft.map] && corrected(todayOf(id, draft.map), more, without, bad);
    if (draft.map !== null && today) notes.push(`borders of ${draft.map}: ${Math.round(land[id].area[draft.map] / 1000).toLocaleString('en')} thousand km²; today all of ${today.all.join(', ') || '-'}; most of ${today.most.join(', ') || '-'}; part of ${today.part.join(', ') || '-'}`);
    if (!bad.length && !onlyCheck) {
      drawing ??= await import('./draw.mjs');
      const used = [...new Set(Object.values(draft.proof).flat().map((q) => q.ref))].sort((a, b) => a - b);
      const page = {
        id, name: state.name, asOf: draft.asOf, when: draft.when, years: yearsOf(draft.when), summary: draft.summary, facts: draft.facts, parts: draft.parts, before, after, today,
        map: draft.map === null ? null : drawing.mapOf(state, draft.map),
        // For the small chart and for the link to the globe.
        area: years.map((y) => [y, Number(land[id].area[y].toPrecision(3))]),
        sources: withAdded(used.map((r) => allSources[id][r - 1]), added, draft.asOf),
      };
      writeFileSync(`${out}${id}.json`, `{\n${Object.entries(page).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
    }
  } catch (e) {
    bad = [e.message];
  }
  if (bad.length) { problems += 1; console.log(`${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}`); } else console.log(`${id}: good`);
  if (onlyCheck) for (const n of notes) console.log(`    ${n}`);
}

if (!onlyCheck && !ids.length) {
  const done = [...byId.values()].filter((s) => existsSync(`${out}${s.id}.json`)).map((s) => ({ s, page: readJson(`${out}${s.id}.json`) }));
  const index = done.map(({ s, page }) => ({ id: s.id, name: s.name, when: page.when, years: page.years, region: s.region, asOf: page.asOf, find: [...new Set([s.article, ...s.names.map((n) => n.name)])].filter((n) => simple(n) !== simple(s.name)) }));
  writeFileSync(`${out}index.json`, `[\n${index.map((e) => ` ${JSON.stringify(e)}`).join(',\n')}\n]\n`);
  const { mapNames } = await import('./names.mjs');
  const names = mapNames(new Set(index.map((e) => e.id)));
  const countries = new Set(Object.values(names).flat().map(([page]) => page).filter((p) => p?.startsWith('country/')));
  const pages = Object.fromEntries([...index.map((e) => [`state/${e.id}`, [e.name, e.when]]), ...COUNTRY_LIST.filter((c) => countries.has(`country/${c.id}`)).map((c) => [`country/${c.id}`, [c.name]])]);
  writeFileSync(`${out}map.json`, `{\n "pages": ${JSON.stringify(pages)},\n "names": {\n${Object.entries(names).map(([n, l]) => `  ${JSON.stringify(n)}: ${JSON.stringify(l)}`).join(',\n')}\n }\n}\n`);
  console.log(`index.json: ${index.length} states; map.json: ${Object.keys(names).length} names`);
}
if (problems) process.exitCode = 1;
