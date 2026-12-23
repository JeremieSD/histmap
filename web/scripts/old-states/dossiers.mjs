// Source texts for the pages of the old states: npm run old-states:dossiers [-- id id ...]
// -> briefings-work/states/dossiers/<id>.md (plain text from English Wikipedia, CC BY-SA 4.0) and sources.json with the revisions.
//    Also checks the articles of the states without a page. THE MAP comes from the border data (land.json): no source for a fact.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../briefings/countries.mjs';
import { createFetcher } from '../briefings/fetch.mjs';
import { fit, historyText } from '../briefings/history/fit.mjs';
import { createWikipedia } from '../briefings/wikipedia.mjs';
import { infobox, lead, plain } from '../briefings/wikitext.mjs';
import { STATES } from './list.mjs';

const work = fileURLToPath(new URL('../../briefings-work/', import.meta.url));
const { load, page } = createWikipedia(createFetcher({ dir: `${work}cache`, pauseMs: 3000 }));
mkdirSync(`${work}states/dossiers`, { recursive: true });
const { states: land } = JSON.parse(readFileSync(`${work}states/land.json`, 'utf8'));

/** More articles, for a state that is several states or that its own article tells in few words. */
const EXTRA = JSON.parse(readFileSync(new URL('extra.json', import.meta.url), 'utf8'));

const LEAD = 4000;
const ROOM = 9500; // for the parts of the article that tell the history
const HISTORY = /histor|origin|background|found|rise|expan|heyday|golden|height|peak|zenith|decline|fall|collapse|disintegrat|dissol|fragment|end\b|aftermath|legacy|conquest|wars?\b|period|reign|dynast|kingdom|empire|republic|centur|\d{3}/i;
const NO_TEXT = /^(?!see also|references|notes|further|external|bibliography|sources|citations|works cited|footnotes|gallery|list of|genealog|family tree|coin|rulers|monarchs)/i;
/** The facts of the box: dates, capital, languages, religion, what came before and after. */
const FACT = /^(name|conventional_long_name|native_name|status|status_text|empire|government_type|era|date_(start|end)|year_(start|end|exile_start)|event(_start|_end|_pre|_post|\d+)?|date_(event\d*|pre|post)|title_leader|leader\d+|year_leader\d+|capital\d?|capital_exile|largest_city|common_languages|official_languages|languages?|religion|p\d+|s\d+|predecessors?|successors?|preceded by|followed by|today|stat_(year|area|pop)\d|region|period|dates|currency|founder|founded|dissolution|extent)$/;

const nameOf = (y) => (y < 1 ? `${1 - y} BCE` : String(y));
const titleOf = new Map([...STATES.filter((s) => s.id).map((s) => [`=${s.id}`, s.name]), ...COUNTRY_LIST.map((c) => [c.id, c.name])]);
const million = (km2) => (km2 >= 1e6 ? `${(km2 / 1e6).toFixed(1)} million km²` : `${Number(km2.toPrecision(2)).toLocaleString('en')} km²`);

function mapText(s) {
  const l = land[s.id];
  const years = Object.keys(l.area).map(Number).sort((a, b) => a - b);
  const now = (y) => l.now[y].slice(0, 8).map(([id, v, w]) => `${titleOf.get(id)} ${v}% (${w}% of that country)`).join(', ');
  // The years in which the land is much larger or smaller than before.
  const lines = [];
  let before = 0;
  for (const y of years) {
    if (before && Math.abs(l.area[y] / before - 1) < 0.15 && y !== l.top && y !== years.at(-1)) continue;
    lines.push(`${y} (${nameOf(y)}): ${million(l.area[y])}: ${now(y)}`);
    before = l.area[y];
  }
  const list = (rows) => rows.map(([k, v]) => `${titleOf.get(k) ?? k} ${v}%`).join(', ') || 'nobody in the data';
  return [`Names in the border data: ${s.names.map((n) => n.name).join(', ')}`, `Largest in ${l.top}. Its land one step before the first year: ${list(l.before)}. One step after the last year: ${list(l.after)}.`, ...lines].join('\n');
}

const ids = process.argv.slice(2);
const todo = STATES.filter((s) => s.id && (!ids.length || ids.includes(s.id)));
await load(todo.flatMap((s) => [s.article, ...(EXTRA[s.id] ?? [])]));
if (!ids.length) {
  const minor = STATES.filter((s) => !s.id);
  await load(minor.map((s) => s.article));
  for (const s of minor) if (!page(s.article)) console.log(`NO ARTICLE ${s.article}`);
}
const file = `${work}states/sources.json`;
const sources = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
let failed = 0;
for (const s of todo) {
  const p = page(s.article);
  if (!p || /\{\{(disambiguation|disambig|hndis|geodis)\b/i.test(p.text)) { failed += 1; console.log(`${s.id}: ${p ? 'DISAMBIGUATION' : 'NO ARTICLE'} ${s.article}`); continue; }
  const box = Object.entries(infobox(p.text)).filter(([k]) => FACT.test(k)).map(([k, v]) => [k, plain(v).replace(/\n/g, '; ')]).filter(([, v]) => v && v.length < 600);
  const first = fit(lead(p.text), LEAD);
  let body = historyText(p, ROOM, HISTORY);
  if (body.length < 4000) body = historyText(p, ROOM, NO_TEXT);
  const more = (EXTRA[s.id] ?? []).filter((t) => page(t) || console.log(`${s.id}: NO ARTICLE ${t}`)).map(page).filter((x) => x.title !== p.title);
  sources[s.id] = [p, ...more].map((x) => ({ title: x.title, url: `https://en.wikipedia.org/w/index.php?oldid=${x.rev}`, date: x.date }));
  const others = more.map((x, i) => `\n## SOURCE ${i + 2}: ${x.title} (revision of ${x.date})\n${fit(lead(x.text), LEAD)}\n`).join('');
  const text = `# ${s.name} (${s.id})\n\n## SOURCE 1: ${p.title} (revision of ${p.date})\n[Box]\n${box.map(([k, v]) => `${k}: ${v}`).join('\n')}\n[Lead]\n${first}\n${body}\n${others}\n## THE MAP (no source for a fact)\n${land[s.id] ? mapText(s) : 'Not in the border data.'}\n`;
  // The facts that a reviewer looked up stay (finish.mjs reads them).
  const md = `${work}states/dossiers/${s.id}.md`;
  const added = existsSync(md) ? /^## Added by the reviewer[^]*/m.exec(readFileSync(md, 'utf8')) : null;
  writeFileSync(md, added ? `${text}\n${added[0]}` : text);
  console.log(`${s.id.padEnd(24)} ${String(text.length).padStart(6)}  box ${String(box.length).padStart(2)}  ${p.title === s.article ? '' : `-> ${p.title}`}${text.length < 4000 ? ' SHORT' : ''}`);
}
writeFileSync(file, `${JSON.stringify(sources, null, 1)}\n`);
writeFileSync(`${work}states/pages.txt`, `${STATES.filter((s) => s.id).map((s) => s.name).join('\n')}\n`);
if (failed) process.exitCode = 1;
