// The page "Compare": the numbers, the classes of the map, the order, the address, the world map and the views.
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { lineChart } from '../../src/countries/charts.js';
import { METRICS, METRIC_GROUPS, classOf, compareRows, groupOf, inOrder, legendOf, middleOf, placeOf, queryOf, readQuery, usualYear } from '../../src/countries/compare.js';
import { captionView, compareView, sideView, tableView, tipView } from '../../src/countries/compare-view.js';
import { linksFrom } from '../../src/countries/links.js';
import { cropWorld, pathBox, viewRound, worldMap } from '../../src/countries/world-map.js';
import { dom } from './helpers/dom.js';

const read = (path) => JSON.parse(readFileSync(join(resolve('public/briefings'), path), 'utf8'));
const data = { index: read('index.json'), figures: read('figures.json'), long: read('long-term.json'), world: read('world.json') };
const rows = compareRows(data);
const { now } = data.long;
const links = linksFrom('./');
const start = () => readQuery('', rows, []);

describe('numbers', () => {
  const small = {
    index: [{ id: 'a', name: 'A', region: 'R', next: { date: '2027-04', what: 'Vote', by: true } }, { id: 'b', name: 'B', region: 'R', next: null }, { id: 'c', name: 'C', region: 'S', next: null }],
    figures: { countries: { a: { population: { v: 6e6, y: 2025 }, gdpPerHead: { v: 1999.6, y: 2025 } }, b: { gdpPerHead: { v: 50000, y: 2020 } }, c: { gdpPerHead: { v: 7000, y: 2025 }, growth: { points: [{ y: 2025, v: 1 }, { y: 2026, v: -3 }] } } } },
    long: { now: 2026, countries: { a: { population: { at: { 2026: 200, 2050: 100, 2100: 500 } }, deaths: { 2025: 12 } } } },
  };
  const list = compareRows(small);

  it('reads the number of each country with its year, and leaves out what is not there', () => {
    expect(list[0].values).toMatchObject({ population: { v: 6e6, y: 2025, text: '6.0 million' }, 'to-2050': { v: -50, text: '−50%' }, 'to-2100': { v: 150, text: '+150%' }, deaths: { v: 12 }, vote: { text: 'by April 2027', year: 2027 } });
    expect(list[0].values.fertility).toBeUndefined();
    expect(list[1].values.deaths.v).toBe(0); // the file has only the countries with deaths
    expect(list[2].values.growth.text).toBe('−3%');
  });
  it('sorts, with the countries without a number at the end, and gives places', () => {
    expect(inOrder(list, 'gdp').map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(inOrder(list, 'population').map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(inOrder(list, 'gdp', true).map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(placeOf(list, 'gdp', 'c')).toEqual({ place: 2, of: 3 });
    expect(placeOf(list, 'growth', 'a')).toBeNull();
    expect(middleOf(list, 'gdp').v).toBe(7000);
    expect(usualYear(list, 'gdp')).toBe(2025);
  });
  it('puts each number in its class, and the key names the same classes', () => {
    expect([1.4, 1.5, 2.1, 4.4, 4.5].map((v) => classOf('fertility', { v }, 2026))).toEqual(['s0', 's1', 's2', 's3', 's4']);
    expect([-20, -10, 0, 10, 30, 70].map((v) => classOf('to-2050', { v }, 2026))).toEqual(['b2', 'b1', 'mid', 'a1', 'a2', 'a3']);
    expect([2026, 2027, 2028, 2030, 2033].map((year) => classOf('vote', { v: 1, year }, 2026))).toEqual(['s4', 's4', 's3', 's1', 's1']);
    expect(classOf('fertility', undefined, 2026)).toBe('none');
    expect(legendOf('deaths', 2026)).toEqual([['s0', 'None counted'], ['s1', '1 to 100'], ['s2', '100 to 1,000'], ['s3', '1,000 to 10,000'], ['s4', '10,000 or more']]);
    for (const by of Object.keys(METRICS)) {
      const key = new Set(legendOf(by, now).map(([colour]) => colour));
      expect(rows.filter((r) => !key.has(classOf(by, r.values[by], now))).map((r) => r.id), by).toEqual([]);
      expect(METRIC_GROUPS[groupOf(by)]).toContain(by);
    }
  });
  it('keeps its state in the address, and does not read what is wrong', () => {
    const state = readQuery('?by=age&region=Europe&with=poland,atlantis,germany,poland&order=up', rows, ['Europe']);
    expect(state).toEqual({ by: 'age', region: 'Europe', up: true, slots: ['poland', 'germany', null, null] });
    expect(links.compare(queryOf(state))).toBe('./compare?by=age&region=Europe&order=up&with=poland,germany');
    expect(readQuery('?by=constructor&region=Mars', rows, ['Europe'])).toEqual({ by: 'fertility', region: '', up: false, slots: [null, null, null, null] });
    expect(links.compare(queryOf(start()))).toBe('./compare');
  });
});

describe('world map', () => {
  it('has each country of the list, as land or as a dot, and a view for each region', () => {
    for (const { id } of COUNTRY_LIST) expect(data.world.countries[id] ?? data.world.dots[id], id).toBeDefined();
    expect(Object.keys(data.world.views).sort()).toEqual([...new Set(COUNTRY_LIST.map((c) => c.region))].sort());
  });
  it('reads the box of a path, and cuts a view round countries', () => {
    expect(pathBox('M10 10l5 0 0-3zM40 20l-1 1')).toEqual([10, 7, 40, 21]);
    const [x, y, w, high] = viewRound(data.world, ['mali', 'niger']);
    expect(w / high).toBeCloseTo(1.5, 1);
    const crop = cropWorld(data.world, [x, y, w, high]);
    expect(Object.keys(crop.countries)).toEqual(expect.arrayContaining(['mali', 'niger', 'algeria']));
    expect(crop.countries.china).toBeUndefined();
    // Russia does not make the view of Ukraine as large as itself; a country without land on this map has its dot.
    expect(viewRound(data.world, ['russia', 'ukraine'])[2]).toBeLessThan(600);
    expect(viewRound(data.world, ['tuvalu']).every(Number.isFinite)).toBe(true);
  });
  it('draws the land, the dots on top, and the outlines of chosen countries', () => {
    const el = dom(worldMap({ world: { w: 9, h: 9, other: 'M0 0l1 1', countries: { a: 'M1 1l1 1' }, dots: { b: [5, 5] } }, classOf: (id) => `is-${id}`, label: 'Map', chosen: [['b', 'slot1']] }));
    expect([...el.querySelectorAll('path')].map((p) => p.getAttribute('class'))).toEqual(['none', 'is-a', 'dot is-b', 'dot slot1']);
  });
});

describe('views', () => {
  it('makes the page with the map, the key and all countries', () => {
    const el = dom(compareView(start(), rows, data, links));
    expect(el.querySelectorAll('.world path[data-id]')).toHaveLength(Object.keys(data.world.countries).length + Object.keys(data.world.dots).length);
    expect(el.querySelector('#by').value).toBe('fertility');
    expect(el.querySelectorAll('#by option')).toHaveLength(Object.keys(METRICS).length);
    expect(el.querySelectorAll('#rows tbody tr')).toHaveLength(COUNTRY_LIST.length);
    expect(el.querySelector('#rows th[aria-sort]').textContent).toBe('Children per woman');
    expect(el.querySelector('#side').textContent).toContain('For example: Japan and South Korea;');
    for (const a of el.querySelectorAll('#rows tbody a')) expect(a.getAttribute('href')).toMatch(/^\.\/country\/[a-z-]+$/);
  });
  it('sorts the table by its state, in one region, and stops at four countries', () => {
    const el = dom(tableView({ by: 'age', region: 'Europe', up: true, slots: ['poland', 'spain', 'france', 'italy'] }, rows, now, links));
    const shown = [...el.querySelectorAll('tbody tr')];
    expect(shown).toHaveLength(COUNTRY_LIST.filter((c) => c.region === 'Europe').length);
    const ages = shown.map((r) => Number(r.querySelector('.by').textContent)).filter(Number.isFinite);
    expect(ages).toEqual([...ages].sort((a, b) => a - b));
    expect(el.querySelectorAll('input:checked')).toHaveLength(4);
    expect(el.querySelectorAll('input:not(:checked):not(:disabled)')).toHaveLength(0);
  });
  it('puts countries side by side: lines, numbers, and the words of their pages when they are there', () => {
    const el = dom(`<div>${sideView({ slots: [null, 'poland', null, 'vatican-city'] }, rows, data, { poland: read('pages/poland.json') }, links)}</div>`);
    expect([...el.querySelectorAll('.picked a')].map((a) => a.textContent)).toEqual(['Poland', 'Vatican City']);
    // The colour belongs to the place; Vatican City has no projection, so no line.
    expect(el.querySelector('.picked li').getAttribute('style')).toContain('--series-2');
    expect(el.querySelectorAll('.lines figure')).toHaveLength(2);
    expect(el.querySelector('.lines svg').getAttribute('aria-label')).toMatch(/^Population, 2025 = 100: Poland \d+ in 1950, 100 in 2025, \d+ in 2100$/);
    const row = (name) => [...el.querySelectorAll('.side tbody tr')].find((r) => r.firstChild.textContent === name);
    expect(row('Population').children).toHaveLength(4);
    expect(row('System').children[1].textContent).toBe('Parliamentary republic');
    expect(row('System').children[2].textContent).toBe('…');
  });
  it('says the number, the place and the source', () => {
    expect(dom(`<p>${tipView(rows, 'fertility', 'chad')}</p>`).textContent).toMatch(/^Chad \d\.\d\d+ of \d+$/);
    expect(dom(`<p>${tipView(rows, 'fertility', 'vatican-city')}</p>`).textContent).toBe('Vatican City no number');
    for (const by of Object.keys(METRICS)) {
      const text = dom(`<p>${captionView(by, rows, data)}</p>`).textContent;
      expect(text, by).not.toMatch(/undefined|null|NaN/);
      if (by !== 'vote') expect(text, by).toContain('Data: ');
    }
  });
});

describe('charts', () => {
  it('gives the pointer the text of each year', () => {
    const el = dom(lineChart({ title: 'T', note: 'n', years: [1950, 2025, 2100], now: 2026, series: [{ name: 'A <b>', values: [1, 2, 4], slot: 0 }, { name: 'B', values: [4, 3, 1], slot: 1 }], format: (v) => String(v) }));
    const chart = JSON.parse(el.querySelector('svg').dataset.chart);
    expect(chart.series.map((s) => s.text)).toEqual([['1', '2', '4'], ['4', '3', '1']]);
    expect(chart.series[0]).toMatchObject({ name: 'A <b>', y: [97.5, 65, 0] });
    expect(el.querySelectorAll('.pointer circle')).toHaveLength(2);
    expect(el.querySelector('b')).toBeNull();
  });
});
