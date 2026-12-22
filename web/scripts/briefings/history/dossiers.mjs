// Source texts for the history of each country: npm run history:dossiers [-- id id ...]
// -> briefings-work/history/dossiers/<id>.md (plain text from English Wikipedia, CC BY-SA 4.0, numbered sources) and
//    <id>.sources.json. At the end of the text: what the map shows on the land of the country in each year of the
//    border data (land.json of history:land), and what the page says about today. These two parts help to choose the points
//    and the maps; they are no source for a fact.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../countries.mjs';
import { createFetcher } from '../fetch.mjs';
import { sentences } from '../text.mjs';
import { createWikipedia } from '../wikipedia.mjs';
import { lead, plain, sections } from '../wikitext.mjs';

const work = fileURLToPath(new URL('../../../briefings-work/', import.meta.url));
const { load, page } = createWikipedia(createFetcher({ dir: `${work}cache`, pauseMs: 3000 }));
mkdirSync(`${work}history/dossiers`, { recursive: true });
const { countries: land } = JSON.parse(readFileSync(`${work}history/land.json`, 'utf8'));

/** The article "History of X" has another name, or that name is another subject. */
const HISTORY = {
  china: 'History of China', congo: 'History of the Republic of the Congo', 'dr-congo': 'History of the Democratic Republic of the Congo',
  georgia: 'History of Georgia (country)', ireland: 'History of Ireland', micronesia: 'History of the Federated States of Micronesia',
  'north-korea': 'History of North Korea', 'south-korea': 'History of South Korea', palestine: 'History of Palestine', taiwan: 'History of Taiwan',
};
const historyOf = (c) => HISTORY[c.id] ?? `History of ${c.inName}`;

/** The lead of more articles, for the events that the first two leave out: the writers and readers asked for them. */
const EXTRA = JSON.parse(readFileSync(new URL('extra.json', import.meta.url), 'utf8'));
const EXTRA_ROOM = 2800;

const ROOM = 24_000; // characters for the history section of the country's article
const MORE = 10_000; // from "History of X", when that section is short

/** Words of a sentence that tells a turning point. */
const TURN = /independen|sovereign|treat(y|ies)|revolution|\bcoup|constitution|annex|coloni|protectorate|found(ed|ing)|abolish|slave|unif|union\b|united|partition|occup|inva(d|s)|conque|referendum|republic|kingdom|empire|civil war|genocide|massacre|famine|deport|settle|migrat|convert|christian|islam|buddhis|join|member|nato\b|communis|democra|election|oil\b|border|surrender|ceded|liberat|apartheid|martial law|overthr|uprising|rebellion/gi;
/** A text in `room` characters: when it is longer, the sentences that say least about turning points go first. */
function fit(text, room) {
  if (text.length <= room) return text;
  const lines = text.split('\n').map((line) => sentences(line).map((t, i) => ({
    // The first sentence of a paragraph says what it is about.
    t, keep: true, score: new Set((t.match(TURN) ?? []).map((w) => w.toLowerCase())).size + (/\b\d{3,4}\b|\d(st|nd|rd|th)[- ]century/.test(t) ? 2 : 0) + (i ? 0 : 1),
  })));
  let size = text.length;
  for (const x of lines.flat().sort((p, q) => p.score - q.score || q.t.length - p.t.length)) {
    if (size <= room) break;
    x.keep = false;
    size -= x.t.length;
  }
  return lines.map((l) => l.map((x) => (x.keep ? x.t : '\u0001')).join(' ').replace(/(\u0001 ?)+/g, '[…] ').trim()).filter((l) => l && l !== '[…]').join('\n');
}

/** The history section with its parts, each with the same room, so that no period is lost. */
function historyText(p, room, wanted) {
  const all = sections(p.text);
  const top = all.filter((s) => s.level === 2 && wanted.test(s.title));
  const parts = top.flatMap((s) => {
    const from = all.indexOf(s);
    const end = all.findIndex((n, i) => i > from && n.level <= 2);
    const inside = all.slice(from + 1, end < 0 ? undefined : end).filter((n) => n.level === 3);
    const first = plain(s.text.split(/^===/m)[0]);
    return [{ title: s.title, text: first }, ...inside.map((n) => ({ title: n.title, text: plain(n.text.replace(/^={4}\s*(.*?)\s*={4}\s*$/gm, '$1:')) }))];
  }).filter((x) => x.text.length > 40);
  // The room that a short part leaves goes to the longer ones.
  let left = room;
  const sorted = [...parts].sort((a, b) => a.text.length - b.text.length);
  sorted.forEach((x, i) => { x.cut = Math.min(x.text.length, Math.floor(left / (sorted.length - i))); left -= x.cut; });
  return parts.map((x) => `[${x.title}]\n${fit(x.text, x.cut)}`).join('\n');
}

const nameOf = (y) => (y < 1 ? `${1 - y} BCE` : String(y));
/** The years in which the states on the land of the country change, as lines. */
function landText(id) {
  const lines = [];
  let before = '';
  let shares = new Map();
  for (const [year, list] of Object.entries(land[id]).map(([y, l]) => [Number(y), l]).sort((a, b) => a[0] - b[0])) {
    const now = new Map(list.filter(([, v]) => v >= 10));
    const key = [...now.keys()].sort().join('|');
    if (key === before && [...now].every(([n, v]) => Math.abs(v - shares.get(n)) < 15)) continue;
    [before, shares] = [key, now];
    if (now.size) lines.push(`${year} (${nameOf(year)}): ${[...now].map(([n, v]) => `${n} ${v}%`).join(', ')}`);
  }
  return lines;
}

/** What the page says about now: the history must lead to it. */
function todayText(id) {
  const p = JSON.parse(readFileSync(new URL(`../../../public/briefings/pages/${id}.json`, import.meta.url), 'utf8'));
  return [p.summary, ...p.situation.filter((s) => s.title !== 'Economy').map((s) => `[${s.title}] ${s.text}`), `[Armed groups] ${p.armed.text}`].join('\n');
}

const ids = process.argv.slice(2);
const todo = COUNTRY_LIST.filter((c) => !ids.length || ids.includes(c.id));
await load(todo.flatMap((c) => [c.title, historyOf(c)]));
await load(todo.flatMap((c) => EXTRA[c.id] ?? []));
let failed = 0;
for (const c of todo) {
  const [main, more] = [page(c.title), page(historyOf(c))];
  if (!main) { failed += 1; console.log(`${c.id}: NO ARTICLE ${c.title}`); continue; }
  const sources = [];
  const out = [`# The history of ${c.name} (${c.id})`, `Collected on ${new Date().toISOString().slice(0, 10)}.`];
  const add = (p, text) => {
    if (!text.trim()) return;
    sources.push({ n: sources.length + 1, title: p.title, url: `https://en.wikipedia.org/w/index.php?oldid=${p.rev}`, date: p.date });
    out.push(`\n## SOURCE ${sources.length}: ${p.title} (revision of ${p.date})\n${text.trim()}`);
  };
  const own = historyText(main, ROOM, /histor/i);
  add(main, own);
  if (more && more.title !== main.title) {
    const parts = own.length < 10_000 ? historyText(more, Math.max(MORE, 16_000 - own.length), /^(?!see also|references|notes|further|external|bibliography|sources|citations|works cited|footnotes|gallery)/i) : '';
    add(more, `${fit(lead(more.text), 5000)}\n${parts}`);
  }
  // Always after the first two, so that the numbers of the sources in a draft stay right.
  for (const title of EXTRA[c.id] ?? []) {
    if (page(title)) add(page(title), fit(lead(page(title).text), EXTRA_ROOM));
    else console.log(`${c.id}: NO ARTICLE ${title}`);
  }
  const lines = landText(c.id);
  out.push(`\n## TODAY (the page of the country; no source for the history)\n${todayText(c.id)}`);
  out.push(`\n## THE MAP (no source for a fact)\n${lines.length ? lines.join('\n') : 'The border data has no state here.'}`);
  writeFileSync(`${work}history/dossiers/${c.id}.md`, `${out.join('\n')}\n`);
  writeFileSync(`${work}history/dossiers/${c.id}.sources.json`, `${JSON.stringify(sources, null, 1)}\n`);
  console.log(`${c.id.padEnd(26)} ${String(own.length).padStart(6)} own, ${String(out.join('\n').length).padStart(6)} in all, ${more ? more.title : `NO "${historyOf(c)}"`}, ${lines.length} map lines`);
}
if (failed) process.exitCode = 1;
