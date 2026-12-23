// The Countries tab: the renderer, the addresses, the forecasts and the armed groups. The files: country-files.test.js.
// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { checkForecasts, checkResult, keyOf } from '../../scripts/briefings/forecasts/check.mjs';
import { GROUP_LIST } from '../../scripts/briefings/groups/list.mjs';
import { setClock } from '../../src/countries/clock.js';
import { BANDS, forecastsView, rateOf, scoreOf } from '../../src/countries/forecasts-view.js';
import { groupView, groupsView } from '../../src/countries/groups-view.js';
import { all, h } from '../../src/countries/html.js';
import { groupAnchor, linksFrom, rootOf } from '../../src/countries/links.js';
import { brief, render, routesOf } from '../../src/countries/site.js';
import { countryView } from '../../src/countries/view.js';
import { dom } from './helpers/dom.js';

const dir = resolve('public/briefings');
const files = new Map();
const get = (path) => { if (!files.has(path)) files.set(path, JSON.parse(readFileSync(join(dir, path), 'utf8'))); return files.get(path); };
const pages = readdirSync(join(dir, 'pages')).map((f) => get(`pages/${f}`));

describe('HTML text', () => {
  it('writes texts as text, joins elements and leaves out what is empty', () => {
    expect(String(h('p', { class: 'a"b', hidden: true, id: null, title: false }, 'x < y & "z"', null, false, 0, [h('b', {}, 'B')]))).toBe('<p class="a&quot;b" hidden>x &lt; y &amp; &quot;z&quot;0<b>B</b></p>');
    expect(String(h('input', { disabled: true }))).toBe('<input disabled>');
    expect(String(all('a', undefined, h('i', {}, '1')))).toBe('a<i>1</i>');
  });
});

describe('addresses', () => {
  it('go up one step from a country or a group', () => {
    expect([rootOf('compare'), rootOf('country/poland')]).toEqual(['./', '../']);
    const links = linksFrom('../');
    expect([links.home, links.country('mali', 'armed'), links.group('jnim'), links.compare({ with: ['a', 'b'], by: '' })]).toEqual(['../countries', '../country/mali#armed', '../group/jnim', '../compare?with=a,b']);
    expect(groupAnchor("Jama'at Nusrat al-Islam (é)")).toBe('group-jama-at-nusrat-al-islam-e');
  });
  it('there is one for each country and each group with a page, and none for a wrong name', () => {
    const routes = routesOf(get);
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes.filter((r) => r.startsWith('country/'))).toHaveLength(COUNTRY_LIST.length);
    for (const wrong of ['country/atlantis', 'country/', 'group/x', 'constructor', 'briefings/pages/poland.json', '']) expect(render(wrong, get)).toBeNull();
  });
  it('the start of a text ends at a sentence or a word', () => {
    expect(brief('One. Two.')).toBe('One. Two.');
    expect(brief('One two three. Four five six.', 20)).toBe('One two three.');
    expect(brief('One two three four five', 12)).toBe('One two …');
  });
});

describe('a page that is read on another day', () => {
  it('shows and hides its parts', () => {
    document.body.innerHTML = '<p data-until="2027-01-10">a</p><p data-after="2027-01-10" hidden>b</p><p>c</p>';
    const seen = () => [...document.querySelectorAll('p')].filter((p) => !p.hidden).map((p) => p.textContent).join('');
    setClock(document.body, '2027-01-10');
    expect(seen()).toBe('ac');
    setClock(document.body, '2027-01-11');
    expect(seen()).toBe('bc');
  });
});

describe('forecasts', () => {
  const claim = (more = {}) => ({ id: 'mali-1', country: 'mali', said: '2026-12-22', likelihood: 'likely', of: ['x'], claim: 'Mali does something that we can see.', by: '2027-06', test: 'News of that month', p: 70, result: null, ...more });
  const result = (outcome, on = '2027-06-30') => ({ outcome, on, text: 'It came as we said it would.', source: { title: 'News', publisher: 'Reuters', url: 'https://example.org/' } });
  const links = linksFrom('./');
  const view = (items, today) => dom(forecastsView({ forecasts: { items, noTest: {} }, entries: get('index.json'), links }, today));

  it('counts the results, and gives a rate only for ten or more', () => {
    const score = scoreOf([claim({ result: result('right') }), claim({ result: result('wrong'), p: 80 }), claim(), claim({ p: 5 }), claim({ p: 99, plan: true })]);
    expect(score.bands[3]).toEqual({ low: 61, high: 80, right: 1, wrong: 1, unclear: 0, waiting: 1, said: 75 });
    expect(score.bands[0]).toMatchObject({ low: 1, high: 20, waiting: 1, said: null });
    expect(score).toMatchObject({ tested: 2, error: null, plans: { waiting: 1 } });
    expect(rateOf(score.bands[3])).toBeNull();
    expect(rateOf({ right: 9, wrong: 3 })).toBe(75);
  });
  it('has one number for all results: 0 is perfect, 0.25 is no better than a coin', () => {
    const ten = (p, outcome) => scoreOf(Array.from({ length: 10 }, () => claim({ p, result: result(outcome) }))).error;
    expect(ten(50, 'right')).toBeCloseTo(0.25);
    expect(ten(90, 'right')).toBeCloseTo(0.01);
    expect(ten(90, 'wrong')).toBeCloseTo(0.81);
    expect(BANDS.flatMap(([low, high]) => [low, high])).toEqual([1, 20, 21, 40, 41, 60, 61, 80, 81, 99]);
  });
  it('says when nothing is tested, then shows the results with their source', () => {
    expect(view([claim()], '2026-12-23').textContent).toContain('Nobody can say yet how good we are. We wrote the first 1 on 22 December 2026, and the first date comes on 30 June 2027.');
    const el = view([claim({ result: result('wrong') }), claim({ id: 'mali-2' }), claim({ id: 'mali-3', by: '2027-05' })], '2027-06-15');
    expect(el.querySelector('#results').parentElement.textContent).toMatch(/Did not.*Mali.*70%.*It came as we said it would\. Reuters 30 June 2027/);
    expect(el.querySelector('#waiting').parentElement.textContent).toMatch(/The date is over.*By the end of June 2027/);
  });
  it('a country page has its claims and its old results', () => {
    const el = dom(countryView({ page: get('pages/mali.json'), links, claims: [claim(), claim({ id: 'mali-2', result: result('right') })] }, '2027-07-01'));
    expect(el.querySelector('.checks').textContent).toContain('June 202770%Mali does something that we can see. We check: News of that month');
    expect(el.querySelector('.expected .right').textContent).toMatch(/^Came trueMali does something.*We said 70%.*Source$/);
  });
  it('a result needs its day, what happened and a source', () => {
    expect(checkResult(result('right'), '2026-12-22')).toEqual([]);
    expect(checkResult({ outcome: 'yes', on: '2026-12-22', text: 'ok', source: {} }, '2026-12-22')).toHaveLength(4);
  });
  it('forecasts.json has a claim, or a reason, for each likely and possible statement of the pages', () => {
    expect(keyOf('a', 'b')).toMatch(/^[0-9a-f]{10}$/);
    expect(checkForecasts(get('forecasts.json'), pages)).toEqual([]);
  });
});

describe('armed groups', () => {
  const index = existsSync(join(dir, 'groups/index.json')) ? get('groups/index.json') : [];

  it('each group on the pages of two or more countries has a page', () => {
    const on = new Map();
    for (const p of pages) for (const g of p.armed.groups) on.set(g.name, [...(on.get(g.name) ?? []), p.id]);
    const listed = new Set(GROUP_LIST.flatMap((g) => g.on.map(([c, name]) => `${c}|${name}`)));
    expect([...on].filter(([, c]) => c.length > 1).flatMap(([name, c]) => c.map((x) => `${x}|${name}`)).filter((x) => !listed.has(x))).toEqual([]);
    expect(index.map((g) => g.id)).toEqual(GROUP_LIST.map((g) => g.id));
  });
  it('each place of a group is on the page of that country, with the same name', () => {
    for (const g of GROUP_LIST) for (const [country, name] of g.on) expect(get(`pages/${country}.json`).armed.groups.map((x) => x.name), g.id).toContain(name);
  });
  it('the list has all groups once', () => {
    const el = dom(groupsView({ groups: index, pages, entries: get('index.json'), links: linksFrom('./') }));
    const shared = index.flatMap((g) => g.on).length;
    expect(el.querySelectorAll('.cross li')).toHaveLength(index.length);
    expect(el.querySelectorAll('.by-country dd')).toHaveLength(pages.reduce((n, p) => n + p.armed.groups.length, 0) - shared);
  });
  it('a group page shows the map, the facts and what the group does in each country', () => {
    const group = {
      id: 'g', name: 'Group G', short: 'GG', on: [['mali', get('pages/mali.json').armed.groups[0].name], ['niger', get('pages/niger.json').armed.groups[0].name]], asOf: '2026-12-23', kind: 'Rebels', summary: 'S.',
      facts: [['Founded', '2017']], parts: [{ title: 'How it began', text: 'T.', refs: [1] }], links: [{ group: 'gone', how: 'Rival' }], sources: [{ title: 'A', url: 'https://example.org/', date: '2026-10-01', publisher: 'Reuters' }],
    };
    const el = dom(groupView({ group, groups: [], pages: [get('pages/mali.json'), get('pages/niger.json')], world: get('world.json'), links: linksFrom('../') }, '2026-12-23'), { seen: true });
    expect([...el.querySelectorAll('h2')].map((x) => x.textContent)).toEqual(['How it began', 'In each country', 'Sources']);
    expect([...el.querySelectorAll('.names text')].map((x) => x.textContent)).toEqual(['Mali', 'Niger']);
    expect(el.querySelectorAll('.world .on')).toHaveLength(2);
    expect(el.querySelector('.party a').getAttribute('href')).toBe(`../country/mali#${groupAnchor(group.on[0][1])}`);
    expect(el.querySelector('.notice')).toBeNull();
  });
});
