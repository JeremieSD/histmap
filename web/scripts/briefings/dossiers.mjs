// Source material of the country briefings: npm run briefings:dossiers [-- id id ...]
// -> briefings-work/dossiers/<id>.md (plain text from English Wikipedia, CC BY-SA 4.0, numbered sources) and
//    <id>.sources.json (the numbered sources: title, permanent link of the revision, date of the revision).
// The writer of a briefing reads only the dossier; check.mjs tests the briefing against it. The folder is git-ignored.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { COUNTRY_LIST } from './countries.mjs';
import { createFetcher } from './fetch.mjs';
import { short } from './names.mjs';
import { daysOf, electionRows, newsOf, portalOf, rowOf } from './watch.mjs';
import { createWikipedia } from './wikipedia.mjs';
import { cut, infobox, lead, links, plain, sections } from './wikitext.mjs';

const work = fileURLToPath(new URL('../../briefings-work/', import.meta.url));
// why the pause: Wikipedia lets a client with no contact address make only a few requests a minute.
const get = createFetcher({ dir: `${work}cache`, pauseMs: 3000 });
const { load, fillLeaders, page } = createWikipedia(get);
mkdirSync(`${work}dossiers`, { recursive: true });
const figures = JSON.parse(readFileSync(new URL('../../public/briefings/figures.json', import.meta.url), 'utf8'));
const YEAR = new Date().getUTCFullYear();
/** In the first half of a year the article about it is short: the events of the last months are in the one before. */
const LAST_YEAR = new Date().getUTCMonth() < 6 ? YEAR - 1 : null;
const MAX_PARTIES = 14;
const NEWS_DAYS = 14;

/** chamber title -> { text, parties: [title, the largest first] } of the infobox as Wikipedia shows it. */
const shown = new Map();
/** why: the seat tables of many parliaments come from templates, which the wikitext of the article does not have. */
async function loadChamber(title) {
  if (!title || shown.has(title)) return;
  const query = new URLSearchParams({ action: 'parse', format: 'json', formatversion: '2', redirects: '1', prop: 'text', section: '0', page: title });
  const html = JSON.parse(await get(`https://en.wikipedia.org/w/api.php?${query}`)).parse?.text ?? '';
  const { document } = new JSDOM(html).window;
  const box = document.querySelector('.infobox');
  const best = new Map();
  const lines = [];
  for (const el of box?.querySelectorAll('style, sup, .mw-ref, .navbar') ?? []) el.remove();
  for (const row of box?.querySelectorAll('tr') ?? []) {
    if (row.querySelector('tr')) continue;
    const cells = [...row.children].map((cell) => {
      for (const br of cell.querySelectorAll('br')) br.replaceWith('\n');
      for (const li of cell.querySelectorAll('li, p, dd, div')) li.append('\n');
      return cell.textContent.replace(/[\u200b\ufeff]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim();
    }).filter(Boolean);
    if (cells.length) lines.push(cells.join(': '));
  }
  for (const a of box?.querySelectorAll('a[title]') ?? []) {
    const line = (a.closest('li') ?? a.closest('p, dd, tr'))?.textContent ?? '';
    const n = Number(/\((\d+)\)|\b(\d+) seats?\b/.exec(line)?.slice(1).find(Boolean) ?? 0);
    best.set(a.title, Math.max(best.get(a.title) ?? 0, n));
  }
  shown.set(title, { text: lines.filter((l) => !/^https?:|^Website|^www\.|^(Joint |Select )?Committees|^Meeting place|^Constitution$/i.test(l)).join('\n'), parties: [...best].sort((a, b) => b[1] - a[1]).map(([t]) => t) });
}

/** Parties and groups of a chamber infobox, the largest first (by the number in brackets on the line). */
function partyLinks(box) {
  const raw = Object.entries(box).filter(([k]) => /^(political_groups|house|structure)\d*$/.test(k) || /^political_groups/.test(k)).map(([, v]) => v).join('\n');
  const best = new Map();
  for (const line of raw.split(/\n|<br\s*\/?>|(?=\{\{efn)/)) {
    const n = Number(/\((\d+)\)/.exec(line.replace(/\{\{[^{}]*\}\}/g, ''))?.[1] ?? 0);
    for (const l of links(line)) best.set(l, Math.max(best.get(l) ?? 0, n));
  }
  return [...best].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

const isParty = (p) => p && /political party|party|political group|coalition|alliance/.test(infobox(p.text)._kind ?? '');

const AIM = /\b(support|oppos|advocat|call(s|ed|ing)? for|propos|favou?r|want|promis|pledg|aims? to|seek|introduc|abolish|reduc|increas|tax|reform|referendum|legali[sz]|nationali[sz]|privati[sz]|independen|autonom|welfare|pension|immigra|nuclear|climate|EU\b|NATO)/gi;
/** The paragraphs of the policy sections that say most about what the party wants, in the order of the article. */
function policyText(p, room) {
  const wanted = sections(p.text).filter((s) => s.level === 2 && /ideolog|platform|polic|politic|position|programme|program|views|manifesto|principles|objectives|goals|aims/i.test(s.title) && !/history|results|leader|international/i.test(s.title));
  const paragraphs = wanted.flatMap((s) => plain(s.text).split('\n')).filter((t) => t.length > 60)
    .map((t, i) => ({ t: cut(t, 700), i })).map((x) => ({ ...x, score: (x.t.match(AIM) ?? []).length / Math.sqrt(x.t.length) }));
  const keep = [];
  let used = 0;
  for (const x of [...paragraphs].sort((a, b) => b.score - a.score)) {
    if (!x.score || used + x.t.length > room) continue;
    keep.push(x);
    used += x.t.length;
  }
  return keep.sort((a, b) => a.i - b.i).map((x) => x.t).join('\n');
}

function partyText(p) {
  const box = infobox(p.text);
  const facts = ['leader', 'president', 'chairperson', 'leader1_name', 'general_secretary', 'secretary_general', 'founded', 'ideology', 'position', 'seats1_title', 'seats1', 'seats2_title', 'seats2', 'dissolved']
    .map((k) => [k, box[k] ? cut(plain(box[k]).replace(/\n/g, '; '), 220) : '']).filter(([k, v]) => v && !(/title$/.test(k) && !plain(box[k.replace('_title', '')] ?? ''))).map(([k, v]) => `${k}: ${v}`);
  const policy = policyText(p, 1900);
  return `${facts.join('\n')}\n${cut(lead(p.text), 1000)}${policy ? `\n[What it wants]\n${policy}` : ''}`;
}

const eventsText = (p) => {
  const events = sections(p?.text ?? '').find((s) => s.level === 2 && /^events/i.test(s.title));
  return events ? plain(events.text) : '';
};
/** The year article: the incumbents, the events to come, and the latest events that fit. `over` = an older year: only its events. */
function yearText(p, room, over = false) {
  const parts = over ? [] : sections(p.text).filter((s) => s.level === 2 && /incumbent|scheduled|predicted|upcoming|expected/i.test(s.title)).map((s) => `[${s.title}]\n${cut(plain(s.text), 1500)}`);
  const text = eventsText(p);
  // why: the end of the list is the newest; a long year loses its first months
  if (text) parts.push(`[Events${text.length > room ? ', the latest' : ''}]\n${text.length > room ? text.slice(-room).replace(/^[^\n]*\n/, '') : text}`);
  return parts.join('\n');
}

// The pages of a country come in steps, because each step reads the links of the step before. Every step is loaded
// for all countries together: 50 pages in a request, not one request for a country.
const titlesOf = (c) => ({
  year: `${YEAR} in ${c.inName}`, lastYear: LAST_YEAR ? `${LAST_YEAR} in ${c.inName}` : '', politics: `Politics of ${c.inName}`,
  list: `List of political parties in ${c.inName}`, economy: `Economy of ${c.inName}`,
});
const mainBox = (c) => infobox(page(c.title)?.text ?? '');
const chamberOf = (c) => {
  const box = mainBox(c);
  return links(box.lower_house ?? '')[0] ?? links(box.legislature ?? '')[0];
};
const electionsOf = (row) => (row ? links(row).filter((l) => /election/i.test(l) && /\d{4}|next/i.test(l)).slice(0, 4) : []);
const groupLinks = (c) => [...new Set([...(shown.get(chamberOf(c))?.parties ?? []).slice(0, 30), ...partyLinks(infobox(page(chamberOf(c))?.text ?? '')).slice(0, 24)])];
const unique = (list) => [...new Map(list.map((p) => [p.title, p])).values()];

/** When the chamber names few parties: the parties of the leaders, of the election row, and of the articles. */
function otherLinks(c, rows) {
  if (unique(groupLinks(c).map(page).filter(isParty)).length >= 4) return [];
  const t = titlesOf(c);
  const more = [page(t.politics), page(t.list)].filter(Boolean)
    .flatMap((p) => links(p.text.slice(p.title.startsWith('List') ? 0 : Math.max(0, p.text.search(/part(y|ies)/i)))));
  const leaders = links(Object.entries(mainBox(c)).filter(([k]) => /leader/.test(k)).map(([, v]) => v).join(' '));
  return [...leaders, ...links(rowOf(c, rows) ?? ''), ...more]
    .filter((x) => /party|movement|front|union|congress|alliance|coalition|league|rally|democra|national|people/i.test(x)).slice(0, 25);
}

/** The news pages with news about the country: the last two weeks, and the days that its page on the site names as a source. */
const lastDays = daysOf(new Date(Date.now() - NEWS_DAYS * 86_400_000).toISOString().slice(0, 10), new Date().toISOString().slice(0, 10)).map(portalOf);
function newsTitles(c) {
  const file = new URL(`../../public/briefings/pages/${c.id}.json`, import.meta.url);
  const cited = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).sources.map((s) => s.title).filter((t) => t.startsWith('Portal:Current events/')) : [];
  return [...new Set([...cited, ...lastDays])];
}

function dossier(c, rows) {
  const { year, lastYear, politics, list, economy } = titlesOf(c);
  const main = page(c.title);
  if (!main) throw new Error(`${c.id}: no article ${c.title}`);
  const box = infobox(main.text);
  const chamber = chamberOf(c);
  const row = rowOf(c, rows);
  const elections = electionsOf(row);
  const yearPage = page(year) ?? page(`${YEAR} in ${short(c)}`);
  const parties = unique([...groupLinks(c), ...otherLinks(c, rows)].map(page).filter(isParty)).slice(0, MAX_PARTIES);

  const sources = [];
  const out = [`# ${c.name} (${c.id})`, `Region: ${c.region}. Collected on ${new Date().toISOString().slice(0, 10)}.`];
  const add = (p, text) => {
    if (!p || !text?.trim()) return;
    sources.push({ n: sources.length + 1, title: p.title, url: `https://en.wikipedia.org/w/index.php?oldid=${p.rev}`, date: p.date });
    out.push(`\n## SOURCE ${sources.length}: ${p.title} (revision of ${p.date})\n${text.trim()}`);
  };

  const facts = Object.entries(box).filter(([k]) => /^(capital|government_type|leader_(title|name)\d+|legislature|upper_house|lower_house|sovereignty_type)$/.test(k)).map(([k, v]) => `${k}: ${plain(v).replace(/\n/g, '; ')}`).join('\n');
  const wanted = sections(main.text).filter((s) => s.level === 2 && /politic|government|governance|foreign|military|econom/i.test(s.title));
  add(main, `${facts}\n${wanted.map((s) => `[${s.title}] ${cut(plain(s.text), 2400)}`).join('\n')}`);
  add(yearPage, yearPage && yearText(yearPage, 9000));
  const before = LAST_YEAR && (page(lastYear) ?? page(`${LAST_YEAR} in ${short(c)}`));
  if (before) add(before, yearText(before, Math.max(3000, 9000 - eventsText(yearPage).length), true));
  if (row) add(page('List of next general elections'), `Table row (country | term, last, next legislative election | term, last, next presidential election | fairness | in power now; a "next" date can be the latest legal date):\n${plain(`{|\n|-\n${row}\n|}`)}`);
  add(page(politics), page(politics) && cut(lead(page(politics).text), 2200));
  if (chamber && page(chamber)) {
    add(page(chamber), `${cut(shown.get(chamber)?.text ?? '', 4500)}\n${cut(lead(page(chamber).text), 1200)}`);
  }
  for (const e of new Set(elections.map((t) => page(t)).filter(Boolean))) {
    const coming = !/\{\{\s*election results/i.test(e.text) || /^next/i.test(e.title);
    const results = /\{\{\s*election results/i.test(e.text) ? plain(e.text.slice(e.text.search(/\{\{\s*election results/i)).split(/^==/m)[0]) : '';
    const after = sections(e.text).find((s) => /aftermath|government formation|background/i.test(s.title));
    add(e, `${cut(lead(e.text), 2200)}\n${cut(results, 1800)}\n${after ? `[${after.title}] ${cut(plain(after.text), coming ? 3500 : 1500)}` : ''}`);
  }
  add(page(economy), page(economy) && cut(lead(page(economy).text), 1500));
  for (const p of parties) add(p, partyText(p));
  if (parties.length < 3 && page(list)) add(page(list), cut(plain(page(list).text), 5000));
  for (const p of newsTitles(c).map(page)) add(p, newsOf(p?.text, '').filter((n) => n.ids.includes(c.id)).map((n) => n.text).join('\n'));
  const fig = figures.countries[c.id];
  for (const [from, about] of Object.entries(figures.sources)) {
    const lines = [];
    if (fig.growth?.from === from) lines.push(`Growth of real GDP in % a year (F = forecast): ${fig.growth.points.map((p) => `${p.y}${p.f ? ' F' : ''}: ${p.v}`).join('; ')}`);
    if (from === 'worldbank') {
      if (fig.population) lines.push(`Population ${fig.population.y}: ${fig.population.v}`);
      if (fig.gdpPerHead) lines.push(`GDP per person ${fig.gdpPerHead.y}: ${fig.gdpPerHead.v} US dollars`);
      if (fig.inflation) lines.push(`Consumer price inflation ${fig.inflation.y}: ${fig.inflation.v} %`);
      if (fig.unemployment) lines.push(`Unemployment ${fig.unemployment.y}: ${fig.unemployment.v} %`);
    }
    if (!lines.length) continue;
    sources.push({ n: sources.length + 1, title: about.title, url: about.url, date: figures.made });
    out.push(`\n## SOURCE ${sources.length}: ${about.title}\n${lines.join('\n')}`);
  }

  writeFileSync(`${work}dossiers/${c.id}.md`, `${out.join('\n')}\n`);
  writeFileSync(`${work}dossiers/${c.id}.sources.json`, `${JSON.stringify(sources, null, 1)}\n`);
  return { id: c.id, chars: out.join('\n').length, year: !!yearPage, row: !!row, chamber: chamber ?? '-', parties: parties.length, elections: elections.length };
}

const ids = process.argv.slice(2);
const todo = COUNTRY_LIST.filter((c) => !ids.length || ids.includes(c.id));
await load(['List of next general elections']);
const rows = electionRows(page('List of next general elections').text);
const step = async (name, titles) => {
  await load(titles);
  console.log(`loaded ${name}: ${titles.length} titles`);
};
await step('countries', todo.flatMap((c) => [c.title, ...Object.values(titlesOf(c)), `${YEAR} in ${short(c)}`, LAST_YEAR && `${LAST_YEAR} in ${short(c)}`]));
await fillLeaders(todo.map((c) => c.title));
await step('chambers and elections', todo.flatMap((c) => [chamberOf(c), ...electionsOf(rowOf(c, rows))]));
for (const c of todo) await loadChamber(chamberOf(c));
console.log('loaded the seat tables');
await step('news', todo.flatMap(newsTitles));
await step('parties', todo.flatMap(groupLinks));
await step('more parties', todo.flatMap((c) => otherLinks(c, rows)));
let failed = 0;
for (const c of todo) {
  try {
    const r = dossier(c, rows);
    console.log(`${r.id.padEnd(26)} ${String(r.chars).padStart(6)} chars, ${String(r.parties).padStart(2)} parties, ${r.elections} elections, ${r.year ? 'year' : 'NO YEAR'}, ${r.row ? 'row' : 'NO ROW'}, ${r.chamber}`);
  } catch (e) {
    failed += 1;
    console.log(`${c.id}: FAILED ${e.message}`);
  }
}
if (failed) process.exitCode = 1;
