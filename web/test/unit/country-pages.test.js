// The Countries tab: its pure functions, its DOM, and all pages in public/briefings/.
// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAgainstDossier, checkPage, checkProgramme } from '../../scripts/briefings/check.mjs';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { indexEntry } from '../../scripts/briefings/index-entry.mjs';
import { infobox, lead, links, plain, sections } from '../../scripts/briefings/wikitext.mjs';
import { NO_PAGE, countryPageId } from '../../src/countries/ids.js';
import { ageNotice, chamberSegments, findCountries, formatDate, isDate, lastDay, nextVotes } from '../../src/countries/model.js';
import { countryView, homeView, listView } from '../../src/countries/view.js';
import { COUNTRIES } from '../../src/era-styles/countries.js';

const dir = resolve('public/briefings'); // the tests run in web/; in jsdom import.meta.url is no file URL
const read = (path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));

const party = (name, role, seats, more = {}) => ({ name, short: null, role, position: 'Centre', seats, aims: ['Wants lower taxes on work'], refs: [1], ...more });
const samplePage = (more = {}) => ({
  id: 'x', name: 'X', asOf: '2026-12-22',
  summary: 'A coalition of two parties governs the country, and the next election is due in the spring of 2027.',
  system: 'Parliamentary republic',
  leaders: [{ role: 'Prime Minister', name: 'Ana Ivić', party: 'Blue Party' }],
  situation: ['Politics', 'Economy'].map((title) => ({ title, text: 'word '.repeat(30).trim(), refs: [1] })),
  expected: [
    { likelihood: 'likely', text: 'The government stays in office until the vote, because it has a majority.', refs: [1] },
    { likelihood: 'open', text: 'Nobody knows if the two partners will govern together again after the vote.', refs: [2] },
  ],
  calendar: [{ date: '2027-04-18', text: 'Parliamentary election', refs: [2] }],
  next: { date: '2027-04-18', what: 'Parliamentary election', by: false },
  chamber: { name: 'Assembly', seats: 100 },
  partiesNote: null,
  parties: [party('Blue Party', 'government', 40), party('Green Party', 'support', 12), party('Red Party', 'opposition', 45)],
  sources: [{ title: 'Politics of X', url: 'https://en.wikipedia.org/w/index.php?oldid=1', date: '2026-12-01' }, { title: 'World Bank', url: 'https://data.worldbank.org/', date: '2026-12-22' }],
  ...more,
});

describe('dates', () => {
  it('reads years, months and days', () => {
    expect(['2027', '2027-04', '2027-04-18'].map(formatDate)).toEqual(['2027', 'April 2027', '18 April 2027']);
    expect(['2027', '2027-02', '2028-02', '2027-04-18'].map(lastDay)).toEqual(['2027-12-31', '2027-02-28', '2028-02-29', '2027-04-18']);
    expect(['2027-13', '27', '2027-4-1', undefined].map(isDate)).toEqual([false, false, false, false]);
  });

  it('says when a page is out of date', () => {
    const page = samplePage();
    expect(ageNotice(page, '2027-04-18')).toBeNull();
    expect(ageNotice(page, '2027-04-19')).toBe('The parliamentary election was due on 18 April 2027, after this page was written. The government and the parties below can be out of date.');
    expect(ageNotice({ ...page, next: { ...page.next, date: '2027-04', by: true } }, '2027-05-01')).toContain('was due by April 2027');
    expect(ageNotice({ ...page, next: null }, '2027-06-01')).toBeNull();
    expect(ageNotice({ ...page, next: null }, '2027-07-22')).toContain('7 months old');
  });
});

describe('sources of the party aims', () => {
  const programme = { title: 'Manifesto 2026', publisher: 'Blue Party', url: 'https://example.org/m.pdf', date: '2026-05', text: 'The Blue Party wants to build 500 homes.' };

  it('needs a title, a publisher, an address and what the source says', () => {
    expect(checkProgramme(programme)).toEqual([]);
    expect(checkProgramme({ ...programme, date: null })).toEqual([]);
    expect(checkProgramme({ ...programme, date: 'May 2026', url: 'example.org' })).toHaveLength(2);
    expect(checkProgramme({ ...programme, text: '' })).toEqual(['text is missing']);
  });

  it('shows the publisher and the date, and says why a party has no list', () => {
    const page = samplePage({ parties: [party('Blue Party', 'government', 40, { refs: [3] }), party('Red Party', 'opposition', 45, { aims: [] })] });
    page.sources.push({ title: 'Manifesto 2026', publisher: 'Blue Party', url: 'https://example.org/m.pdf', date: null });
    const text = countryView({ page }).textContent;
    expect(text).toContain('Manifesto 2026 Blue Party');
    expect(text).toContain('A party without a list');
    expect(countryView({ page: samplePage() }).textContent).not.toContain('A party without a list');
  });
});

describe('chamber', () => {
  it('adds the seats by role; the seats that no party has are "other"', () => {
    expect(chamberSegments(samplePage())).toEqual({
      total: 100, majority: 51,
      segments: [{ role: 'government', seats: 40 }, { role: 'support', seats: 12 }, { role: 'other', seats: 3 }, { role: 'opposition', seats: 45 }],
    });
  });
  it('gives nothing without a chamber or without seats', () => {
    expect(chamberSegments(samplePage({ chamber: null }))).toBeNull();
    expect(chamberSegments(samplePage({ parties: [party('A', 'government', null)] }))).toBeNull();
  });
});

describe('list', () => {
  const entries = [
    { id: 'south-africa', name: 'South Africa', region: 'Africa', next: { date: '2027-03', what: 'General election', by: false }, find: ['Cyril Ramaphosa'] },
    { id: 'france', name: 'France', region: 'Europe', next: { date: '2027-04-18', what: 'Presidential election', by: false }, find: ['National Rally (RN)', 'Sébastien Lecornu'] },
    { id: 'italy', name: 'Italy', region: 'Europe', next: { date: '2027-02', what: 'General election', by: true }, find: [] },
    { id: 'japan', name: 'Japan', region: 'Asia', next: { date: '2027', what: 'Election', by: false }, find: [] },
  ];
  it('finds a country by its name, a leader or a party, with or without accents', () => {
    const ids = (q) => findCountries(entries, q).map((r) => r.entry.id);
    expect(ids('afr')).toEqual(['south-africa']);
    expect(ids('sebastien')).toEqual(['france']);
    expect(findCountries(entries, 'rally')[0].via).toBe('National Rally (RN)');
    expect(ids('')).toHaveLength(4);
    expect(ids('zz')).toEqual([]);
  });
  it('gives the next votes in the order of time, without legal limits, vague years and past votes', () => {
    expect(nextVotes(entries, '2026-12-22').map((e) => e.id)).toEqual(['south-africa', 'france']);
    expect(nextVotes(entries, '2027-04-01').map((e) => e.id)).toEqual(['france']);
  });
});

describe('view', () => {
  const figures = { population: { v: 5_400_000, y: 2025 }, growth: { from: 'oecd', points: [{ y: 2024, v: 2 }, { y: 2025, v: -1.5 }, { y: 2026, v: 1, f: 1 }] } };
  const figureSources = { oecd: { title: 'OECD', url: 'https://example.org/', licence: 'CC BY 4.0' } };

  it('shows the situation, the outlook, the parties by role and the sources', () => {
    const el = countryView({ page: samplePage(), figures, figureSources, local: 'Iks', mapLink: './#lat=1' }, '2026-12-22');
    expect([...el.querySelectorAll('h2')].map((x) => x.textContent)).toEqual(['The situation now', 'What comes next', 'Parties and what they want', 'Sources']);
    expect([...el.querySelectorAll('.role > h3')].map((x) => x.textContent)).toEqual(['In government', 'Supports the government', 'In opposition']);
    expect(el.querySelector('.notice')).toBeNull();
    expect(el.querySelectorAll('.columns li')).toHaveLength(3);
    expect(el.querySelector('.columns .forecast').textContent).toContain('forecast');
    expect(el.querySelector('.facts').textContent).toContain('5.4 million');
    for (const a of el.querySelectorAll('a[data-source]')) expect(el.querySelector(`#source-${a.dataset.source}`)).not.toBeNull();
  });
  it('writes the texts as text, not as HTML', () => {
    const el = countryView({ page: samplePage({ summary: '<img src=x onerror=alert(1)>' }) }, '2026-12-22');
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.summary').textContent).toContain('<img');
  });
  it('makes a list by region, or the hits with their reason', () => {
    const e = { id: 'a', name: 'A', region: 'Europe', next: null, find: ['B'] };
    expect(listView([{ entry: e, via: null }], 'a', true).querySelector('h2').textContent).toBe('Europe');
    expect(listView([{ entry: e, via: 'B' }], '', false).querySelector('.via').textContent).toBe('B');
    expect(homeView([e], '2026-12-22').querySelector('.calendar')).toBeNull();
  });
});

describe('page check', () => {
  it('accepts a good page and finds wrong ones', () => {
    expect(checkPage(samplePage())).toEqual([]);
    expect(checkPage(samplePage({ summary: 'Too short.' }))[0]).toContain('summary');
    expect(checkPage(samplePage({ next: { date: '2026-01-01', what: 'Vote' } })).join()).toContain('before the page');
    expect(checkPage(samplePage({ chamber: { name: 'A', seats: 50 } })).join()).toContain('97 seats');
    const bad = samplePage();
    bad.parties[0].refs = [9];
    expect(checkPage(bad)).toEqual(['Blue Party: ref 9 is not a source']);
  });
  it('finds names and numbers that the source text does not have', () => {
    const dossier = 'Ana Ivic of the Blue Party leads. Green Party 12 seats, Red Party 45, Blue Party 40, of 100. In April 2027. Debt 48,985 dollars.';
    expect(checkAgainstDossier(samplePage(), dossier)).toEqual([]);
    expect(checkAgainstDossier(samplePage({ system: 'Republic with 49,000 dollars' }), dossier)).toEqual([]);
    expect(checkAgainstDossier(samplePage({ system: 'Republic with 73 states' }), dossier)).toEqual(['system: the number 73 is not in the sources']);
    expect(checkAgainstDossier(samplePage({ leaders: [{ role: 'King', name: 'Karl V', party: null }] }), dossier)).toEqual(['leader "Karl V" is not in the sources']);
  });
});

describe('wikitext', () => {
  it('makes plain text of links, templates, notes and tables', () => {
    expect(plain("The '''[[Blue Party|Blues]]'''<ref>x</ref> won {{nowrap|40 seats}}.<!-- no -->[[File:a.png|thumb|A [[b]]]]")).toBe('The Blues won 40 seats.');
    expect(plain('{| class="wikitable"\n! Party !! Seats\n|-\n| [[Blue Party]] || style="x" | 40\n|}')).toBe('Party | Seats\nBlue Party | 40');
    expect(plain('{{ubl|[[A]]|B}} {{start date|2026|4|1}}')).toBe('A; B 2026-4-1');
  });
  it('reads infoboxes, sections and links', () => {
    const text = "{{Infobox legislature\n| name = House\n| seats = {{small|577}}\n| empty =\n}}\nLead.\n== Politics ==\nText [[A|b]] [[C#d]]\n=== Sub ===\nMore\n== End ==\n";
    expect(infobox(text)).toMatchObject({ _kind: 'infobox legislature', name: 'House', seats: '{{small|577}}' });
    expect(lead(text)).toBe('Lead.');
    expect(sections(text).map((s) => [s.title, /More/.test(s.text)])).toEqual([['Politics', true], ['Sub', true], ['End', false]]);
    expect(links(text)).toEqual(['A', 'C']);
  });
});

describe('pages in public/briefings', () => {
  const have = readdirSync(join(dir, 'pages')).map((f) => f.replace('.json', ''));
  const pages = new Map(have.map((id) => [id, read(`pages/${id}.json`)]));

  it('there is a page for each country, and no other page', () => {
    expect(have.sort()).toEqual(COUNTRY_LIST.map((c) => c.id).sort());
  });
  it.each(have)('%s follows the rules', (id) => {
    const page = pages.get(id);
    expect(page.id).toBe(id);
    expect(checkPage(page)).toEqual([]);
    const used = new Set([...page.situation, ...page.calendar, ...page.expected, ...page.parties, ...(page.partiesNote ? [page.partiesNote] : [])].flatMap((x) => x.refs));
    expect(used.size).toBe(page.sources.length);
  });
  it('index.json agrees with the pages (npm run briefings:finish)', () => {
    const index = read('index.json');
    expect(index).toHaveLength(have.length);
    for (const c of COUNTRY_LIST) expect(index.find((e) => e.id === c.id)).toEqual(indexEntry(c, pages.get(c.id)));
  });
  it('each country name of the today map has a page, or is in NO_PAGE', () => {
    for (const name of Object.keys(COUNTRIES)) {
      const id = countryPageId(name);
      if (id) expect(existsSync(join(dir, `pages/${id}.json`)), `${name}: ${id}`).toBe(true);
    }
    expect(countryPageId('Kingdom of Spain')).toBe('spain');
    expect(countryPageId('Turks and Caicos Islands')).toBeNull();
    expect(countryPageId('No such state')).toBeNull();
    expect(NO_PAGE.has('France')).toBe(false);
  });
  it('figures.json has the countries of the list', () => {
    const { countries, sources } = read('figures.json');
    expect(Object.keys(countries).sort()).toEqual(COUNTRY_LIST.map((c) => c.id).sort());
    for (const c of Object.values(countries)) if (c.growth) expect(sources[c.growth.from]).toBeDefined();
  });
});
