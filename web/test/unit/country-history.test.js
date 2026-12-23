// "How it got here" of the Countries tab: the rules of the texts, the small maps, the view, and all files in
// public/briefings/history/.
// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTRY_LIST } from '../../scripts/briefings/countries.mjs';
import { checkAgainstSources, checkHistory, yearsOf } from '../../scripts/briefings/history/check.mjs';
import { labelOf } from '../../scripts/briefings/history/names.mjs';
import { boxOf, contains, mainPart, outlineOf, smallMap, smallView } from '../../scripts/briefings/history/small-map.mjs';
import { withHistory, yearName } from '../../src/countries/model.js';
import { linksFrom } from '../../src/countries/links.js';
import * as views from '../../src/countries/view.js';
import { dom } from './helpers/dom.js';

const countryView = (data) => dom(views.countryView({ links: linksFrom('../'), ...data }, '2026-12-22'));
const dir = resolve('public/briefings');
const read = (path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const words = (n) => `${'word '.repeat(n - 1)}word.`;
const point = (when, map, more = {}) => ({ when, title: 'A state begins', text: words(30), refs: [1], map, ...more });
const history = (points) => ({ asOf: '2026-12-22', lead: words(30), points });
const good = () => history([point('c. 900', 947), point('1772–1795', 1799), point('1918', null), point('1939–1945', 1945), point('1989', null)]);

/** A square of `size` degrees with its south-west corner at lon, lat. */
const square = (name, lon, lat, size, ruler = name) => {
  const rings = [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]];
  return { name, ruler, year: 1900, rings, box: boxOf(rings[0]) };
};

describe('the time of a point', () => {
  it('reads years, periods, decades and centuries; 0 is 1 BCE', () => {
    const years = {
      1795: [1795, 1795], '1772–1795': [1772, 1795], '1939–45': [1939, 1945], 'c. 900': [900, 900], '221 BCE': [-220, -220], '509–27 BCE': [-508, -26], 'c. 850 BCE–136 CE': [-849, 136],
      '1950s': [1950, 1959], '1800s': [1800, 1899], '16th century': [1501, 1600], '5th–8th centuries': [401, 800], '3rd century BCE': [-299, -200], 'late 19th century': [1867, 1900], '10,000 BCE': [-9999, -9999],
    };
    for (const [when, wanted] of Object.entries(years)) expect(yearsOf(when), when).toEqual(wanted);
    expect(yearsOf('2014–today')[0]).toBe(2014);
    for (const when of ['long ago', '1795–1772', '45th century', '3000', '']) expect(yearsOf(when), when).toBeNull();
    expect([-62, 0, 1, 1918].map(yearName)).toEqual(['63 BCE', '1 BCE', '1', '1918']);
  });
});

describe('the rules of a history', () => {
  it('accepts a good one and finds what is wrong', () => {
    expect(checkHistory(good(), 1, [947, 1799, 1945])).toEqual([]);
    const problems = (points) => checkHistory(history(points), 1, [800, 947, 1799, 1945]).join('\n');
    const rest = good().points;
    expect(problems(rest.slice(0, 3))).toContain('points: 3');
    expect(problems([point('1950', null), ...rest])).toContain('not in the order of time');
    expect(problems([point('c. 900', 800), ...rest.slice(1)])).toContain('before the event');
    expect(problems([point('c. 900', 1799), ...rest.slice(1)])).toContain('too long after the event');
    expect(problems([point('c. 900', 950), ...rest.slice(1)])).toContain('not a year of the border data');
    expect(problems([point('c. 900', null, { refs: [2] }), ...rest.slice(1)])).toContain('refs [2]');
    expect(problems([point('c. 900', null, { text: `The map shows ${words(30)}` }), ...rest.slice(1)])).toContain('speaks about our sources');
  });

  it('finds years, numbers, names and quotes that are not in the sources', () => {
    const source = 'In 1795 Austria, Prussia and Russia took the rest of Poland. About 48,985 soldiers of General Tadeusz Kościuszko had fought.';
    const draft = (text, quote = 'took the rest of Poland') => ({ lead: '', points: [{ when: '1795', title: 'The state ends', text, refs: [1], proof: [{ ref: 1, quote }] }] });
    expect(checkAgainstSources(draft('In 1795 Prussia and Austria took it. The army of Tadeusz Kosciuszko had 49,000 men.'), [source], 'Poland')).toEqual([]);
    const bad = checkAgainstSources(draft('In 1794 it fell. The army of General Suvorov had 73 guns.', 'took all of Poland'), [source], 'Poland').join('\n');
    for (const part of ['1794 is not', '"Suvorov" is not', '73 is not', 'this quote is not in source 1']) expect(bad).toContain(part);
  });
});

describe('the names of the states', () => {
  it('gives the name of that time, and who ruled when that was another one', () => {
    const label = (name, ruler, year, at = [0, 0]) => labelOf({ name, ruler, year, box: [...at, ...at] });
    expect(label('Libya (IT)', 'Italy', 1936)).toBe('Libya (Italy)');
    expect(label('Cuba', 'Cuba (Spain)', 1800)).toBe('Cuba (Spain)');
    expect(label('Zambia', 'Zambia', 1938)).toBe('Northern Rhodesia (United Kingdom)');
    expect(label('Zambia', 'Zambia', 1970)).toBe('Zambia');
    expect(label('Lombardy', '3', 1799)).toBe('Lombardy');
    expect(label('?', null, 1500)).toBeNull();
  });
  it('corrects the mistakes that only the place shows', () => {
    const at = (name, year, lon, lat) => labelOf({ name, ruler: name, year, box: [lon, lat, lon, lat] });
    expect(at('Kingdom of England', 1650, -4, 57)).toBe('England and Scotland');
    expect(at('Kingdom of England', 1650, -8, 53)).toBe('Kingdom of England');
    expect(at('French Indochina', 1880, 56, -21)).toBe('Réunion (France)');
    expect(at('Malaysia', 1920, 102, 4)).toBe('British Malaya');
    expect(at('Malaysia', 1970, 102, 4)).toBe('Malaysia');
  });
});

describe('the small map', () => {
  it('shows the part with the main place, what is near it, and a large part that is farther away', () => {
    const [home, isle, far, large] = [square('A', 10, 50, 4), square('A', 15, 50, 0.5), square('A', -50, 65, 20), square('A', 18, 50, 3)];
    expect(mainPart([far, home, isle], [52, 12]).polygons).toEqual([home, isle]);
    expect(mainPart([home, large], [52, 12]).polygons).toEqual([home, large]);
    expect(mainPart([], [52, 12]).polygons).toEqual([]);
  });

  it('draws each state in its place, and not the other side of the Earth', () => {
    const country = square('France', 10, 50, 4);
    const world = [country, square('Spain', 0, 50, 10), square('New Zealand', -170, -56, 6)];
    const view = smallView([country], [52, 12], world);
    const { states } = smallMap(view, world);
    expect(states.map((s) => s.label)).toEqual(['France', 'Spain']);
    const start = (d) => Number(/^M(-?\d+)/.exec(d)[1]);
    expect(start(states[1].d)).toBeLessThan(start(states[0].d));
    for (const { d, colour } of states) { expect(d).toMatch(/^(M-?\d+ -?\d+l[-\d ]+z)+$/); expect(colour).toMatch(/^#/); }
    // The country is in the middle, with no ring.
    expect(outlineOf(view).match(/M/g)).toHaveLength(1);
  });

  it('puts a ring round a very small country, and keeps its dot', () => {
    const country = square('Malta', 14, 35.8, 0.02);
    const world = [country, square('Italy', 12, 37, 3)];
    const view = smallView([country], [35.81, 14.01], world);
    expect(outlineOf(view)).toMatch(/a18 18 0 1 0 36 0a18 18 0 1 0 -36 0z$/);
    expect(smallMap(view, world).states.map((s) => s.label)).toContain('Italy');
  });

  it('knows the inside of a polygon and its holes', () => {
    const p = square('A', 0, 0, 10);
    p.rings.push([[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]);
    expect([[1, 1], [5, 5], [11, 5]].map(([x, y]) => contains(p, x, y))).toEqual([true, false, false]);
  });
});

describe('the view', () => {
  const page = { ...read('pages/poland.json'), sources: [{ title: 'Poland', url: 'https://example.org/a', date: '2026-12-01' }] };
  const own = {
    lead: 'Its neighbours divided it.', outline: 'M0 0l1 1z',
    points: [
      { when: '1795', title: 'The state ends', text: '<b>Three</b> neighbours took the land.', refs: [1, 2], map: { year: 1799, before: 1783, on: [['Prussia', '#112233']], land: '', states: [['Prussia', '#112233', 'M0 0l5 5z']] } },
      { when: 'late 19th century', title: 'Factories', text: 'Cities grew.', refs: [2], map: null, years: [1867, 1900] },
    ],
    sources: [{ title: 'History of Poland', url: 'https://example.org/h', date: '2026-12-02' }, { title: 'Poland', url: 'https://example.org/a', date: '2026-12-01' }],
  };

  it('puts the sources of the history after those of the page, each one once', () => {
    const { sources, refsOf } = withHistory(page, own);
    expect(sources.map((s) => s.title)).toEqual(['Poland', 'History of Poland']);
    expect(refsOf([1, 2])).toEqual([1, 2]);
    expect(refsOf([2])).toEqual([1]);
    expect(page.sources).toHaveLength(1);
    expect(withHistory(page, null).sources).toEqual(page.sources);
  });

  it('shows the points with a map, or with a link to the map', () => {
    const el = countryView({ page, history: own, at: [52, 20, 5] });
    const part = el.querySelector('[aria-labelledby=history]');
    expect(el.querySelector('.parts a[href="#history"]').textContent).toBe('How it got here');
    expect([...part.querySelectorAll('.when')].map((x) => x.textContent)).toEqual(['1795', 'Late 19th century']);
    expect([...part.querySelectorAll('.then a, .see a')].map((a) => a.getAttribute('href'))).toEqual(['1783,1799', '1867,1900'].map((y) => `../#globe=earth&lat=52&lon=20&z=5&y=${y}&u=0`));
    expect(part.querySelector('svg[role=img]').getAttribute('aria-label')).toBe('The land of Poland in 1799: Prussia');
    expect(part.querySelector('figcaption').textContent).toBe('Borders of 1799Prussia');
    expect(part.querySelector('b')).toBeNull();
    expect([...part.querySelectorAll('.refs a')].map((a) => a.getAttribute('href'))).toEqual(['#source-1', '#source-2', '#source-1']);
  });

  it('has no such part when the file did not load', () => {
    const el = countryView({ page, history: null });
    expect(el.querySelector('#history')).toBeNull();
    expect(el.querySelector('.parts a[href="#history"]')).toBeNull();
  });
});

describe('files in public/briefings/history', () => {
  const have = readdirSync(join(dir, 'history')).map((f) => f.replace('.json', ''));
  it('there is one for each country, and no other', () => {
    expect(have.sort()).toEqual(COUNTRY_LIST.map((c) => c.id).sort());
  });
  it.each(have)('%s follows the rules', (id) => {
    const h = read(`history/${id}.json`);
    expect(h.id).toBe(id);
    expect(checkHistory(h)).toEqual([]);
    expect(new Set(h.points.flatMap((p) => p.refs)).size).toBe(h.sources.length);
    expect(h.points.some((p) => p.proof)).toBe(false);
    expect(h.outline).toMatch(/^M/);
    for (const p of h.points) {
      if (!p.map) { expect(p.years?.[0] ?? 0, p.when).toBeLessThanOrEqual(p.years?.[1] ?? 0); continue; }
      const { before, year, on, states } = p.map;
      expect(before === null || before < year, p.when).toBe(true);
      expect(on.length, p.when).toBeGreaterThan(0);
      for (const [label, colour] of on) expect(states.some((s) => s[0] === label && s[1] === colour), `${p.when}: ${label}`).toBe(true);
    }
  });
});
