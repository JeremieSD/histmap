// Source material for the armed groups and the long term: npm run briefings:dossiers-long [-- id id ...]
// -> briefings-work/dossiers-long/<id>.md and <id>.sources.json. Same form as the dossiers of dossiers.mjs, but the
// sources have the numbers L1, L2, ... (in a draft: "l1", "l2"), so the two do not mix.
// From: English Wikipedia (conflicts, armed groups, population, climate, energy, plans), the OECD.AI list of national
// AI policies, and the figures of long-term.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { COUNTRY_LIST } from './countries.mjs';
import { createFetcher } from './fetch.mjs';
import { createWikipedia } from './wikipedia.mjs';
import { cut, infobox, lead, links, plain, sections, stripNotes } from './wikitext.mjs';

const work = fileURLToPath(new URL('../../briefings-work/', import.meta.url));
const get = createFetcher({ dir: `${work}cache`, pauseMs: 3000 });
const { load, page } = createWikipedia(get);
mkdirSync(`${work}dossiers-long`, { recursive: true });
const longTerm = JSON.parse(readFileSync(new URL('../../public/briefings/long-term.json', import.meta.url), 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const YEAR = Number(today.slice(0, 4));
const MAX_CONFLICTS = 6;
const MAX_GROUPS = 14;

const CONFLICTS = 'List of ongoing armed conflicts';
const TERRITORY = 'List of rebel groups that control territory';
const SEPARATISTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'].map((x) => `List of active separatist movements in ${x}`);
const AI_LAW = 'Regulation of artificial intelligence';
/** Articles about a region: the sentences about a country go into its dossier. */
const REGIONS = ['Climate change in Africa', 'Climate change in Europe', 'Climate change in Asia', 'Climate change in the Caribbean', 'Climate change in the Middle East and North Africa',
  'Climate change in South America', 'Effects of climate change on small island countries', 'Sea level rise', 'Climate change in Oceania', 'Desertification'];
const EU = new Set(['austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czechia', 'czech-republic', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden']);

/** Other names of a country in the lists of Wikipedia. */
const ALIASES = {
  'dr-congo': ['Democratic Republic of the Congo', 'DR Congo'], congo: ['Republic of the Congo', 'Republic of Congo'],
  'ivory-coast': ['Ivory Coast', "Côte d'Ivoire"], myanmar: ['Myanmar', 'Burma'], 'east-timor': ['East Timor', 'Timor-Leste'],
  palestine: ['Palestine', 'Gaza Strip', 'West Bank'], 'united-kingdom': ['United Kingdom', 'Northern Ireland'],
  'united-states': ['United States'], micronesia: ['Micronesia'], georgia: ['Georgia'], ireland: ['Republic of Ireland', 'Ireland'],
  'saint-vincent': ['Saint Vincent and the Grenadines'], 'sao-tome-and-principe': ['São Tomé and Príncipe'], turkey: ['Turkey', 'Türkiye'],
};
const short = (c) => c.inName.replace(/^the /, '');
const namesOf = (c) => ALIASES[c.id] ?? [...new Set([c.title.replace(/ \(.*\)$/, ''), short(c), c.name])];
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Niger" is not "Nigeria", "Guinea" is not "Guinea-Bissau" or "Papua New Guinea", "Congo" is not "DR Congo", "Sudan" is not "South Sudan".
const testOf = new Map(COUNTRY_LIST.map((c) => [c.id, new RegExp(`(?<!\\p{L}|New |Equatorial |South |Democratic Republic of the |New South )(?:${namesOf(c).map(literal).join('|')}|\\{\\{${c.iso3}\\}\\})(?!\\p{L}|-Bissau)`, 'u')]));
const mentions = (c, text) => testOf.get(c.id).test(text ?? '');
const count = (c, text) => (text.match(new RegExp(testOf.get(c.id).source, 'gu')) ?? []).length;

const unique = (list) => [...new Map(list.filter(Boolean).map((p) => [p.title, p])).values()];

/** Prose only: without the lines that come from tables. */
const prose = (wikitext) => plain(wikitext).split('\n').filter((l) => l.length > 50 && (l.match(/ \| /g) ?? []).length < 2 && (l.match(/\d/g) ?? []).length < l.length / 4).join('\n');
/** The sections with these titles, one after the other, cut to `room` characters. */
function pick(p, wanted, room, unwanted = /histor|see also|reference|note|further reading/i) {
  const parts = [];
  let left = room;
  for (const s of sections(p.text)) {
    if (s.level > 3 || !wanted.test(s.title) || unwanted.test(s.title) || left < 200) continue;
    const text = cut(prose(s.text), Math.min(left, Math.ceil(room / 2)));
    if (!text) continue;
    parts.push(`[${s.title}] ${text}`);
    left -= text.length;
  }
  return parts.join('\n');
}

// ---- Conflicts and groups

const rowsOf = (title) => stripNotes(page(title).text).split(/^\|-.*$/m).slice(1);
/** Rows of the list of conflicts: { place (raw), links, text }. The place is the cell with the flags. */
let conflicts;
function readConflicts() {
  const main = sections(page(CONFLICTS).text).find((s) => /^List of current/.test(s.title)).text;
  conflicts = main.split(/^\|-.*$/m).slice(1).map((raw) => {
    const cells = raw.split(/\n\s*\|(?!\})/);
    const place = cells.find((x, i) => i > 1 && /\{\{\s*flag/i.test(x)) ?? '';
    return { place, links: links(cells.slice(0, cells.indexOf(place)).join('\n')).filter((t) => !/^(Asia|Africa|Europe|Oceania|(North|South) America|Americas?)$/.test(t)), text: plain(`{|\n|-\n${raw}\n|}`) };
  }).filter((r) => r.place && r.links.length);
}
const conflictRows = (c) => conflicts.filter((r) => mentions(c, r.place));

/** The conflict articles that are about this country, the nearest first. */
function conflictPages(c) {
  const seen = new Map();
  for (const row of conflictRows(c)) {
    const places = links(row.place).length + (row.place.match(/\{\{\s*flag/gi) ?? []).length;
    row.links.forEach((t, i) => {
      const p = page(t);
      if (!p || seen.has(p.title)) return;
      const box = infobox(p.text);
      const where = plain(box.place ?? box.location ?? '');
      let score = 0;
      if (mentions(c, p.title)) score += 4;
      if (mentions(c, where.slice(0, 300))) score += 2;
      if (mentions(c, lead(p.text).slice(0, 700))) score += 2;
      if (places <= 2) score += 2;
      if (/military conflict|civil conflict/.test(box._kind ?? '')) score += 1;
      if (score >= 3) seen.set(p.title, { p, score: score - i * 0.1 });
    });
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, MAX_CONFLICTS).map((x) => x.p);
}

const sides = (p) => Object.entries(infobox(p.text)).filter(([k]) => /^(combatant|side)\d/.test(k)).map(([, v]) => v).join('\n');
/** The parts about the country in the lists of separatist movements: a state with land on two continents is in two lists. */
const separatistSections = (c) => SEPARATISTS.flatMap((title) => sections(page(title)?.text ?? '')
  .filter((x) => x.level === 2 && namesOf(c).includes(x.title.replace(/^The /, ''))).map((x) => ({ p: page(title), text: x.text })));
const territoryRows = (c) => rowsOf(TERRITORY).filter((r) => mentions(c, r.split(/\n\s*\|/).slice(0, 2).join('\n')) || mentions(c, r));
const ARMED_LINE = /milit|armed|rebel|guerr|insurg|liberation (army|front)|paramil|terror/i;
/** Titles that can be armed groups of the country. */
function groupTitles(c) {
  const separatists = separatistSections(c).flatMap((s) => s.text.split('\n')).filter((l) => ARMED_LINE.test(l)).join('\n');
  return [...new Set([...territoryRows(c).flatMap(links), ...conflictPages(c).flatMap((p) => links(sides(p))), ...links(separatists)])];
}
const GROUP = /war faction|militant|criminal organi|criminal group|organi[sz]ed crime|terror|paramilitary|rebel|guerrilla|gang/;
function groups(c) {
  const titles = groupTitles(c);
  const sidesText = conflictPages(c).map(sides).join('\n');
  const seen = new Map();
  for (const t of titles) {
    const p = page(t);
    if (!p || seen.has(p.title) || COUNTRY_LIST.some((x) => x.title === p.title)) continue;
    const box = infobox(p.text);
    const kind = box._kind ?? '';
    const party = /political party/.test(kind) && ARMED_LINE.test(lead(p.text).slice(0, 500));
    if (!GROUP.test(kind) && !party) continue;
    const first = lead(p.text).slice(0, 1200);
    const holds = territoryRows(c).some((r) => links(r).includes(t));
    if (!holds && !mentions(c, first) && !mentions(c, plain(box.area ?? box.headquarters ?? '')) && count(c, p.text) < 12) continue;
    const active = plain(box.active ?? box.dates ?? box['years active'] ?? '');
    const end = Number(/[–-]\s*(?:\w+ )?(?:\d{1,2} )?(?:\w+ )?(\d{4})\s*$/.exec(active)?.[1] ?? 0);
    if ((end && end < YEAR - 2) || /^(was|were) (a|an|the)\b/i.test(first.replace(/^.*?\b(?=(is|was|were|are) )/s, ''))) continue;
    const score = Math.min(6, count(c, p.text) / 10) + (holds ? 6 : 0) + (sidesText.split(`[[${t}`).length - 1) * 1.5;
    seen.set(p.title, { p, score });
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, MAX_GROUPS).map((x) => x.p);
}
const FACTS = ['other_name', 'ideology', 'position', 'objective', 'motives', 'status', 'active', 'dates', 'leader', 'leaders', 'leader1_name', 'founded', 'headquarters', 'area', 'territory', 'size', 'strength', 'membership', 'revenue', 'criminal activities', 'allies', 'opponents', 'enemies', 'rivals', 'disbanded', 'split'];
function groupText(p) {
  const box = infobox(p.text);
  const facts = FACTS.filter((k) => box[k]).map((k) => [k, cut(plain(box[k]).replace(/\n/g, '; '), 240)]).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  return `${facts.join('\n')}\n${cut(lead(p.text), 1100)}`;
}
function conflictText(p) {
  const box = infobox(p.text);
  const facts = ['date', 'place', 'status', 'territory', 'combatant1', 'combatant2', 'combatant3', 'combatant4', 'strength1', 'strength2', 'strength3', 'casualties3'].filter((k) => box[k])
    .map((k) => `${k}: ${cut(plain(box[k]).replace(/\n/g, '; '), /status|territory/.test(k) ? 500 : 350)}`);
  return `${facts.join('\n')}\n${cut(lead(p.text), 1900)}`;
}

// ---- The long term

const titlesOf = (c) => {
  const x = c.inName;
  return {
    terrorism: [`Terrorism in ${x}`, `Insurgency in ${x}`, `Organized crime in ${x}`, `Crime in ${x}`],
    people: [`Demographics of ${x}`], ageing: [`Aging of ${x}`, `Ageing of ${x}`, `Aging in ${x}`, `Population decline in ${x}`], moves: [`Immigration to ${x}`, `Emigration from ${x}`],
    ai: [`Artificial intelligence industry in ${x}`, `Artificial intelligence in ${x}`, `Regulation of artificial intelligence in ${x}`],
    climate: [`Climate change in ${x}`, `Environmental issues in ${x}`, `Climate of ${x}`], energy: [`Renewable energy in ${x}`, `Energy in ${x}`],
    economy: [`Economy of ${x}`], more: [`${YEAR} in ${x}`, `Science and technology in ${x}`, `Telecommunications in ${x}`, `Internet in ${x}`, `Politics of ${x}`, c.title],
  };
};
const PLAN = /\b(vision|agenda|plan|strategy|horizon)\b.*\b20[3-9]\d\b|\b20[3-9]\d\b.*\b(vision|agenda|plan|strategy)\b/i;
/** Long-term plans of the state: linked in the articles about the country, with a year from 2030 in the title. */
const planTitles = (c) => [...new Set([...titlesOf(c).economy, ...titlesOf(c).more].map(page).filter(Boolean).flatMap((p) => links(p.text)))]
  .filter((t) => PLAN.test(t) && !/^(Agenda 2030|2030 Agenda|Sustainable Development)/i.test(t)).slice(0, 6);

/** The first article of the list that exists and is about this subject (not a redirect to the country). */
const first = (c, titles, subject) => titles.map(page).find((p) => p && p.title !== c.title && (!subject || subject.test(p.title)));

const AI = /\bartificial intelligence\b|\bA\.?I\.?\b(?![-–]\d)|\bdata cent(?:er|re)s?\b|\bsemiconductor|\bautomation\b/;
/** Sentences about AI in the articles about the country. */
function aiSentences(c) {
  const out = [];
  for (const p of unique([...titlesOf(c).more, ...titlesOf(c).economy].map(page))) {
    const found = prose(p.text).split('\n').flatMap((l) => l.split(/(?<=[.!?]) (?=[A-Z])/)).filter((s) => AI.test(s));
    if (found.length) out.push({ p, text: cut([...new Set(found)].join('\n'), 1400) });
  }
  return out.slice(0, 4);
}

const OECD_NAMES = {
  brunei: 'brunei-darussalam', china: 'china-peoples-republic-of', 'ivory-coast': 'cote-divoire', czechia: 'czech-republic', 'czech-republic': 'czech-republic',
  'vatican-city': 'holy-see', 'south-korea': 'korea', slovakia: 'slovak-republic', turkey: 'turkiye', vietnam: 'viet-nam',
};
const oecd = new Map(); // country id -> { url, text }
async function loadPolicies(list) {
  const pause = createFetcher({ dir: `${work}cache`, pauseMs: 2000 });
  const base = 'https://oecd.ai/en/dashboards/national';
  const have = new Set([...(await pause(base)).matchAll(/dashboards\/national\/([^"?#<\s]+)/g)].map((m) => m[1]));
  for (const c of list) {
    const name = OECD_NAMES[c.id] ?? c.id;
    if (!have.has(name)) continue;
    const { document } = new JSDOM(await pause(`${base}/${name}`)).window;
    const items = new Map(); // address -> [title, text]
    for (const a of document.querySelectorAll('a[href*="/policy-initiatives/"]')) {
      const text = a.textContent.replace(/\s+/g, ' ').trim();
      if (!items.has(a.getAttribute('href'))) items.set(a.getAttribute('href'), []);
      if (text) items.get(a.getAttribute('href')).push(text);
    }
    const text = [...items.values()].map((t) => `- ${cut([...new Set(t)].join(': '), 700)}`).join('\n');
    if (text) oecd.set(c.id, { url: `${base}/${name}`, text: cut(text, 4000) });
  }
}

/** Names in the addresses of the World Bank that are not the name without spaces. */
const BANK_NAMES = {
  'dr-congo': 'drc', congo: 'congo', 'ivory-coast': 'cotedivoire', 'cape-verde': 'caboverde', gambia: 'gambia', palestine: 'westbankandgaza', kyrgyzstan: 'kyrgyzrepublic',
  laos: 'lao', 'east-timor': 'timor-leste', 'papua-new-guinea': 'png', 'sao-tome-and-principe': 'saotome', 'south-korea': 'korea', turkey: 'turkey', 'czech-republic': 'czechrepublic',
};
const PACIFIC = new Set(['micronesia', 'fiji', 'kiribati', 'marshall-islands', 'nauru', 'palau', 'samoa', 'solomon-islands', 'tonga', 'tuvalu', 'vanuatu']);
/** The page of Botswana shows the text about Bosnia and Herzegovina (seen on 22 December 2026). */
const BANK_WRONG = new Set(['botswana']);
const bank = new Map(); // country id -> { url, title, text }
/** The overview of the World Bank for each country that it works with: the economy now and what it expects. */
async function loadBank(list) {
  const slow = createFetcher({ dir: `${work}cache`, pauseMs: 1500 });
  for (const c of list) {
    if (BANK_WRONG.has(c.id)) continue;
    const name = PACIFIC.has(c.id) ? 'pacificislands' : BANK_NAMES[c.id] ?? c.id.replace(/-/g, '');
    const url = `https://www.worldbank.org/en/country/${name}/overview`;
    let html;
    try { html = await slow(url); } catch { continue; } // no page: a country that gets no loans
    const { document } = new JSDOM(html).window;
    for (const e of document.querySelectorAll('script, style, nav, header, footer, form')) e.remove();
    for (const e of document.querySelectorAll('p, li, h2, h3, h4, div, br')) e.append('\n');
    const lines = [...new Set(document.body.textContent.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()))]
      .filter((l) => l.length > 160 && !/https?:|^\{|\bIDA financing\b|Country Partnership Framework|portfolio|million (grant|credit|loan)/.test(l));
    if (lines.join(' ').length > 500) bank.set(c.id, { url, title: PACIFIC.has(c.id) ? 'Pacific Island Countries' : c.name, text: cut(lines.join('\n'), 4500) });
  }
}

/** What two reports say about the world; opened and read on 22 December 2026. */
const WORLD = [
  {
    title: 'One in four jobs at risk of being transformed by GenAI', publisher: 'International Labour Organization', date: '2025-05-20',
    url: 'https://www.ilo.org/resource/news/one-four-jobs-risk-being-transformed-genai-new-ilo%E2%80%93nask-global-index-shows',
    text: 'The world: 25% of the workers are in occupations that generative AI can change (are "exposed"); in high-income countries 34%. Exposed does not mean lost: a change of the tasks is more likely than the loss of the job. Office (clerical) work is the most exposed. In high-income countries 9.6% of the jobs of women and 3.5% of the jobs of men are in the group with the highest risk of automation. Weak infrastructure and missing skills slow the change.',
  },
  {
    title: 'AI Offers Lifeline to Developing Economies in an Era of Weak Growth', publisher: 'World Bank', date: '2026-08-04',
    url: 'https://www.worldbank.org/en/news/press-release/2026/08/04/ai-offers-lifeline-to-developing-economies-in-an-era-of-weak-growth',
    text: 'World Development Report 2026. In low- and middle-income countries generative AI puts 4.5% of the jobs at risk of automation, in high-income countries 14.2%. It can make 16.2% of the jobs in developing economies clearly more productive, and 18.7% in high-income countries. For developing countries the gain is less in the replacement of workers than in help for what they can do: medical diagnosis, advice for farmers, teaching, tax collection. Many lack reliable electricity, internet, data and skills; without them AI can make the gaps between countries wider. In Sub-Saharan Africa nearly one third of the rural schools have no reliable electricity.',
  },
];

function figureSources(c) {
  const f = longTerm.countries[c.id];
  const { un, microsoft, ilo, ucdp } = longTerm.sources;
  const list = (o, unit = '') => Object.entries(o).map(([y, v]) => `${y}: ${v}${unit}`).join('; ');
  const out = [];
  if (f.population) {
    const p = f.population;
    out.push([un, [
      `Population. ${list(p.at)}.${p.falls ? ' It falls from now on.' : p.peak ? ` It is highest in ${p.peak.y} with ${p.peak.v}.` : ' It still rises in 2100.'}`,
      `Population by five years from 1950: ${p.line.join(', ')}.`,
      `Total fertility rate (children per woman; about 2.1 keep a population stable without migration). ${list(f.fertility.at)}. In 1960: ${f.fertility.line[2]}, 1980: ${f.fertility.line[6]}, 2000: ${f.fertility.line[10]}, 2015: ${f.fertility.line[13]}, 2030: ${f.fertility.line[16]}.`,
      `Median age. ${list(f.age)}.`, `People aged 65 or more. ${list(f.old, '%')}.`, `People aged 15 to 64. ${list(f.work, '%')}.`,
      'These are projections (medium variant), not facts: say "the UN expects".',
    ]]);
  }
  if (f.ai) out.push([microsoft, [`People aged 15 to 64 who used a generative AI tool: ${f.ai.v}% (quarter that ended on ${f.ai.day})${f.ai.before ? `, ${f.ai.before.v}% (quarter that ended on ${f.ai.before.day})` : ''}. The world: 18.8% in the second quarter of 2026. An estimate from Microsoft, made from the use of its own products.`]]);
  if (f.exposed) out.push([ilo, [`Workers in occupations that generative AI can change (all four levels of exposure): ${f.exposed.v}% (${f.exposed.y})${f.exposed.high !== undefined ? `; in the highest level, where most tasks can be automated: ${f.exposed.high}%` : ''}.`]]);
  if (f.deaths) out.push([ucdp, [`Deaths in armed conflicts on the territory of the country (fighters and civilians, best estimate): ${YEAR - 1}: ${f.deaths[YEAR - 1] ?? 'no data'}; ${YEAR}, first three quarters, provisional: ${f.deaths[YEAR] ?? 'no data'}.`]]);
  return out;
}

function dossier(c) {
  const t = titlesOf(c);
  const sources = [];
  const out = [`# ${c.name} (${c.id}): armed groups and the long term`, `Collected on ${today}.`];
  const add = (source, text) => {
    if (!text?.trim()) return;
    const n = sources.length + 1;
    sources.push({ n, ...source });
    out.push(`\n## SOURCE L${n}: ${source.title}${source.date ? ` (${source.date})` : ''}\n${text.trim()}`);
  };
  const wiki = (p, text) => p && add({ title: p.title, url: `https://en.wikipedia.org/w/index.php?oldid=${p.rev}`, date: p.date }, text);

  out.push('\n# PART 1: ARMED GROUPS');
  const rows = conflictRows(c);
  const held = territoryRows(c);
  wiki(page(CONFLICTS), rows.length ? `Rows about this country (start | conflict | continent | places | all deaths | deaths in ${YEAR - 1} | deaths in ${YEAR}):\n${rows.map((r) => cut(r.text.replace(/\n/g, '; '), 900)).join('\n')}` : 'The list of armed conflicts that go on now has no conflict on the territory of this country.');
  if (held.length) wiki(page(TERRITORY), `Rows (state | group | conflict | since | territory | notes | leader | seat):\n${held.map((r) => cut(plain(`{|\n|-\n${r}\n|}`).replace(/\n/g, '; '), 700)).join('\n')}`);
  const conflictsHere = conflictPages(c);
  const groupsHere = groups(c);
  for (const p of conflictsHere) wiki(p, conflictText(p));
  for (const p of groupsHere) wiki(p, groupText(p));
  const separatists = separatistSections(c);
  for (const x of separatists) wiki(x.p, cut(plain(x.text), 2600));
  const shown = new Set([...conflictsHere, ...groupsHere].map((p) => p.title));
  for (const p of unique(t.terrorism.map(page)).filter((x) => /terror|insurgen|crime/i.test(x.title) && x.title !== c.title && !shown.has(x.title))) wiki(p, cut(lead(p.text) || prose(p.text), 1300));

  out.push('\n# PART 2: THE LONG TERM');
  for (const [about, lines] of figureSources(c)) add({ title: about.title, url: about.url, date: longTerm.made }, lines.join('\n'));
  const people = first(c, t.people, /demograph|population/i);
  if (people) wiki(people, `${cut(prose(lead(people.text)), 1300)}\n${pick(people, /fertil|project|forecast|ageing|aging|decline|growth|migra|emigra|diaspora|birth/i, 2600)}`);
  const ageing = first(c, t.ageing, /aging|ageing|decline/i);
  if (ageing) wiki(ageing, `${cut(prose(lead(ageing.text)), 1300)}\n${pick(ageing, /effect|econom|polic|government|social/i, 1600)}`);
  for (const p of unique(t.moves.map(page)).filter((x) => /migrat/i.test(x.title))) wiki(p, cut(prose(lead(p.text)), 900));
  if (oecd.has(c.id)) add({ title: `OECD.AI: national AI policies of ${c.inName}`, url: oecd.get(c.id).url, date: today }, `Policies and laws about AI (the newest first; not each one is new: look for the year):\n${oecd.get(c.id).text}`);
  const industry = first(c, t.ai, /artificial intelligence/i);
  if (industry && industry.title !== AI_LAW) wiki(industry, `${cut(prose(lead(industry.text)), 1600)}\n${pick(industry, /polic|strateg|econom|impact|job|employ|labou?r|industr|chip|govern/i, 2600)}`);
  const union = EU.has(c.id) ? 'European Union' : c.region === 'Sub-Saharan Africa' || /^(algeria|egypt|libya|morocco|tunisia)$/.test(c.id) ? 'African Union' : null;
  const laws = sections(page(AI_LAW).text).filter((s) => s.level === 3 && (namesOf(c).includes(s.title) || s.title === union));
  if (laws.length) wiki(page(AI_LAW), laws.map((s) => `[${s.title}] ${cut(prose(s.text), s.title === union ? 1000 : 1800)}`).join('\n'));
  for (const { p, text } of aiSentences(c)) wiki(p, `[Sentences about AI, chips and data centres]\n${text}`);
  for (const w of WORLD) add({ title: w.title, url: w.url, date: w.date, publisher: w.publisher }, w.text);
  const climate = first(c, t.climate, /climat|environment/i);
  if (climate) wiki(climate, `${cut(prose(lead(climate.text)), 1600)}\n${pick(climate, /impact|effect|climate change|sea level|drought|flood|water|desert|adapt|mitigat|polic|econom|agricultur|emission|target/i, 2800)}`);
  for (const p of unique(REGIONS.map(page)).filter((x) => /climat|sea level|desertif/i.test(x.title))) {
    const about = [...new Set(prose(p.text).split('\n').flatMap((l) => l.split(/(?<=[.!?]) (?=[A-Z])/)).filter((s) => mentions(c, s)))];
    wiki(p, cut(about.join('\n'), 900));
  }
  // For a small state the article about the country has often the only text about these subjects.
  wiki(page(c.title), pick(page(c.title), /climat|environment|energy|demograph|migrat|infrastructure|science/i, climate && people ? 1200 : 3000));
  const energy = first(c, t.energy, /energy|electric|power/i);
  if (energy) wiki(energy, `${cut(prose(lead(energy.text)), 1200)}\n${pick(energy, /plan|target|polic|future|nuclear|solar|goal/i, 1000)}`);
  for (const p of unique(planTitles(c).map(page))) wiki(p, cut(prose(lead(p.text)) || prose(p.text), 1200));
  if (bank.has(c.id)) add({ title: `${bank.get(c.id).title}: overview`, url: bank.get(c.id).url, date: null, publisher: 'World Bank' }, bank.get(c.id).text);
  const economy = first(c, t.economy);
  if (economy) wiki(economy, pick(economy, /challeng|future|outlook|reform|development plan|development strateg|vision|prospect|forecast|long.term|pension|demograph|debt|divers/i, 2400));

  writeFileSync(`${work}dossiers-long/${c.id}.md`, `${out.join('\n')}\n`);
  writeFileSync(`${work}dossiers-long/${c.id}.sources.json`, `${JSON.stringify(sources, null, 1)}\n`);
  return `${c.id.padEnd(26)} ${String(out.join('\n').length).padStart(6)} chars, ${rows.length} rows, ${conflictsHere.length} conflicts, ${String(groupsHere.length).padStart(2)} groups, ${separatists.length} separatist lists, ${oecd.has(c.id) ? 'AI policy' : 'NO AI POLICY'}, ${climate ? climate.title : 'NO CLIMATE'}, ${planTitles(c).length} plans, ${bank.has(c.id) ? 'World Bank' : 'NO BANK'}`;
}

const ids = process.argv.slice(2);
const todo = COUNTRY_LIST.filter((c) => !ids.length || ids.includes(c.id));
const step = async (name, titles) => {
  await load(titles);
  console.log(`loaded ${name}: ${new Set(titles).size} titles`);
};
await step('lists', [CONFLICTS, TERRITORY, AI_LAW, ...SEPARATISTS]);
await step('regions', REGIONS);
readConflicts();
await step('articles', todo.flatMap((c) => Object.values(titlesOf(c)).flat()));
await step('conflicts', todo.flatMap((c) => conflictRows(c).flatMap((r) => r.links)));
await step('groups', todo.flatMap(groupTitles));
await step('plans', todo.flatMap(planTitles));
await loadPolicies(todo);
console.log(`loaded the AI policies: ${oecd.size} countries`);
await loadBank(todo);
console.log(`loaded the overviews of the World Bank: ${bank.size} countries`);
for (const c of todo) console.log(dossier(c));
