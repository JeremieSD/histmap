// The old states: the names of the border data, the pages, and the panel on the globe.
// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { checkState } from '../../scripts/old-states/check.mjs';
import { STATES, namesOf, parseList } from '../../scripts/old-states/list.mjs';
import { linksFrom } from '../../src/countries/links.js';
import { oldStateAt } from '../../src/countries/old-states.js';
import { stateView, statesView } from '../../src/countries/states-view.js';
import { stateHover, stateOf, statePanel, stateSummary } from '../../src/state-panel.js';
import { dom } from './helpers/dom.js';

const dir = 'public/briefings/states/';
const read = (file) => JSON.parse(readFileSync(dir + file, 'utf8'));
const written = STATES.filter((s) => s.id);

describe('the list of old states', () => {
  it('reads names with years and places', () => {
    const [a, b] = parseList('## Asia\n# a note\njin | Jin | Jin dynasty | Jin@265..420; Liao@1115..1234[100,30,130,50]\n~ | Pergamon | Kingdom of Pergamon | Pergamon');
    expect(a).toMatchObject({ id: 'jin', name: 'Jin', article: 'Jin dynasty', region: 'Asia' });
    expect(a.names).toMatchObject([{ name: 'Jin', from: 265, to: 420 }, { name: 'Liao', from: 1115, to: 1234, box: [100, 30, 130, 50] }]);
    expect(b.id).toBeNull();
  });
  it('has each id once, and all names of one state in one row', () => {
    const ids = written.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('finds the state of a name: a place wins over years, and years win over the name alone', () => {
    const names = { X: [['state/a', null, 100, 200, [0, 0, 10, 10]], ['state/b', null, 100, 200, null], [null, 'X (kingdom)', null, null, null]] };
    expect(oldStateAt(names, { name: 'X', year: 150, lon: 5, lat: 5 })).toEqual({ page: 'state/a', article: null });
    expect(oldStateAt(names, { name: 'X', year: 150, lon: 50, lat: 5 })).toEqual({ page: 'state/b', article: null });
    expect(oldStateAt(names, { name: 'X', year: 900, lon: 5, lat: 5 })).toEqual({ page: null, article: 'X (kingdom)' });
    expect(oldStateAt(names, { name: 'constructor', year: 1, lon: 0, lat: 0 })).toBeNull();
    expect(oldStateAt(names, { name: undefined, year: 1, lon: 0, lat: 0 })).toBeNull();
    const all = namesOf();
    for (const list of Object.values(all)) {
      const rank = list.map(([, , from, , box]) => (box ? 0 : from !== null ? 1 : 2));
      expect(rank).toEqual([...rank].sort());
    }
  });
});

describe('the pages of old states', () => {
  const index = read('index.json');
  const map = read('map.json');
  const countries = new Set(COUNTRY_LIST.map((c) => c.id));
  const links = linksFrom('../');

  it('each state of the list has a page, and each page is in the list', () => {
    expect(index.map((e) => e.id)).toEqual(written.map((s) => s.id));
    const files = readdirSync(dir).map((f) => f.replace('.json', '')).filter((f) => !['index', 'map'].includes(f));
    expect(files.sort()).toEqual(written.map((s) => s.id).sort());
  });
  it.each(index.map((e) => e.id))('%s follows the rules', (id) => {
    const page = read(`${id}.json`);
    expect(checkState(page)).toEqual([]);
    for (const [, to] of [...page.before, ...page.after]) {
      if (to?.startsWith('state/')) expect(existsSync(`${dir}${to.slice(6)}.json`), to).toBe(true);
      else if (to) expect(countries.has(to.slice(8)), to).toBe(true);
    }
    for (const c of Object.values(page.today ?? {}).flat()) expect(countries.has(c), c).toBe(true);
    expect(page.sources.length).toBeGreaterThan(0);
    for (const s of page.sources) expect(s.url).toMatch(/^https:\/\//);
    if (page.map) expect(page.map.own).toMatch(/^M/);
    const view = dom(stateView({ state: page, nameOf: (c) => c, links }));
    expect(view.textContent).not.toMatch(/undefined|NaN|\[object/);
  });
  it('the table of the globe names only pages that exist', () => {
    for (const [name, list] of Object.entries(map.names)) for (const [page, article] of list) {
      expect(Boolean(page) !== Boolean(article), name).toBe(true);
      if (page) expect(map.pages[page], `${name}: ${page}`).toBeTruthy();
    }
    for (const page of Object.keys(map.pages)) expect(page.startsWith('state/') ? existsSync(`${dir}${page.slice(6)}.json`) : countries.has(page.slice(8)), page).toBe(true);
  });
  it('the list shows each region with its states, the oldest first', () => {
    const el = dom(statesView({ entries: [{ id: 'b', name: 'B', when: '500–600', years: [500, 600], region: 'Asia' }, { id: 'a', name: 'A', when: '300 BCE–100 CE', years: [-299, 100], region: 'Asia' }], links }));
    expect([...el.querySelectorAll('.eras a')].map((a) => a.getAttribute('href'))).toEqual(['../state/a', '../state/b']);
  });
});

describe('the panel on the globe', () => {
  const table = { names: { Songhay: [['state/songhai', null, null, null, null]], Sweden: [['country/sweden', null, null, null, null]], Foix: [[null, 'County of Foix', null, null, null]] }, pages: { 'state/songhai': ['Songhai Empire', 'c. 1430–1591'], 'country/sweden': ['Sweden'] } };
  const at = (name) => stateOf(table, { name, year: 1500, lon: 0, lat: 15 });

  it('has the name, the years and a link to the page', () => {
    const state = at('Songhay');
    expect(stateHover(state)).toBe('Songhai Empire · c. 1430–1591');
    expect(statePanel(state)).toMatchObject({ heading: 'Songhai Empire', dates: 'c. 1430–1591', page: { href: './state/songhai' }, articleUrl: null });
    expect(statePanel(at('Sweden'))).toMatchObject({ heading: 'Sweden', dates: '', page: { href: './country/sweden#history' } });
    expect(statePanel(at('Foix'))).toMatchObject({ heading: 'County of Foix', page: null, articleUrl: 'https://en.wikipedia.org/wiki/County_of_Foix' });
    expect(at('minor states')).toBeNull();
  });
  it('takes its text from the page, and says nothing when the file does not load', async () => {
    const files = { 'states/songhai.json': { summary: 'An empire.', sources: [{ url: 'https://en.wikipedia.org/wiki/Songhai_Empire' }] }, 'history/sweden.json': { lead: 'A kingdom.' } };
    const load = async (path) => { if (!files[path]) throw new Error('404'); return files[path]; };
    expect(await stateSummary(at('Songhay'), load)).toEqual({ extract: 'An empire.', thumbnail: null, url: 'https://en.wikipedia.org/wiki/Songhai_Empire' });
    expect(await stateSummary(at('Sweden'), load)).toEqual({ extract: 'A kingdom.', thumbnail: null, url: null });
    expect(await stateSummary(at('Songhay'), async () => { throw new Error('offline'); })).toBeNull();
  });
});
