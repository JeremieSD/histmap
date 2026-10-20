import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { citiesFor, parseCities, withoutCityLabels } from '../../src/cities.js';

const ISTANBUL = {
  id: 'Q406', lon: 28.9603, lat: 41.01, rank: 1,
  names: [
    { from: -1199, to: -667, name: null },
    { from: -666, to: 329, name: 'Byzantion' },
    { from: 330, to: 1452, name: 'Constantinople' },
    { from: 1453, to: 1929, name: 'Kostantiniyye' },
    { from: 1930, to: null, name: 'Istanbul' },
  ],
};
const OPEN = { id: 'Q1', lon: 1, lat: 2, rank: 3, names: [{ from: null, to: 99, name: 'Old' }, { from: 100, to: null, name: 'New' }] };
const CITIES = [ISTANBUL, OPEN];

const names = (year) => citiesFor(CITIES, year).features.map((f) => f.properties.name);

describe('citiesFor', () => {
  it('picks the name of the range that contains the year (ends included)', () => {
    expect(names(-600)).toEqual(['Byzantion', 'Old']);
    expect(names(329)).toEqual(['Byzantion', 'New']);
    expect(names(330)).toEqual(['Constantinople', 'New']);
    expect(names(1452)).toEqual(['Constantinople', 'New']);
    expect(names(1453)).toEqual(['Kostantiniyye', 'New']);
    expect(names(1930)).toEqual(['Istanbul', 'New']);
  });

  it('reads a null `from` or `to` as an open end', () => {
    expect(names(-5000)).toEqual(['Old']);
    expect(names(99)).toEqual(['Byzantion', 'Old']);
    expect(names(3000)).toEqual(['Istanbul', 'New']);
  });

  it('leaves out null names and cities that do not exist in the year', () => {
    expect(names(-700)).toEqual(['Old']); // Istanbul has a null name
    expect(citiesFor([ISTANBUL], -2000).features).toEqual([]); // before its first range
  });

  it('gives point features with the name and rank', () => {
    expect(citiesFor(CITIES, 1600).features[0]).toEqual({
      type: 'Feature',
      properties: { name: 'Kostantiniyye', rank: 1 },
      geometry: { type: 'Point', coordinates: [28.9603, 41.01] },
    });
    expect(citiesFor([], 1600)).toEqual({ type: 'FeatureCollection', features: [] });
  });
});

describe('parseCities', () => {
  it('keeps the cities with a names list and drops the rest', () => {
    expect(parseCities(CITIES)).toEqual(CITIES);
    expect(parseCities([ISTANBUL, { id: 'Q2', lon: 0, lat: 0, rank: 1 }, null, { ...OPEN, names: 'x' }])).toEqual([ISTANBUL]);
  });

  it('gives no cities for a file that is not a list', () => {
    expect(parseCities({ cities: CITIES })).toEqual([]);
    expect(parseCities(null)).toEqual([]);
  });
});

describe('withoutCityLabels', () => {
  const ITEMS = ['==', ['get', 'g'], 0];
  const passes = (expr, properties, zoom = 6) => {
    const f = featureFilter(expr, 'layers[0].filter');
    expect(f.needGeometry).toBe(false);
    return f.filter({ zoom }, { type: 1, properties });
  };

  it('hides the marker labels of the cities named in the year and keeps the items filter', () => {
    const f = withoutCityLabels(ITEMS, CITIES, 1600);
    expect(passes(f, { g: 0, qid: 406 })).toBe(false);
    expect(passes(f, { g: 0, qid: 1 })).toBe(false);
    expect(passes(f, { g: 0, qid: 35958 })).toBe(true);
    expect(passes(f, { g: 0 })).toBe(true); // an item without a QID
    expect(passes(f, { g: 1, qid: 35958 })).toBe(false);
  });

  it('keeps the marker label of a city that has no era name in the year', () => {
    const f = withoutCityLabels(ITEMS, CITIES, -700); // Istanbul: null name; Old: named
    expect(passes(f, { g: 0, qid: 406 })).toBe(true);
    expect(passes(f, { g: 0, qid: 1 })).toBe(false);
    const before = withoutCityLabels(ITEMS, [ISTANBUL], -2000); // before Istanbul's first range
    expect(before).toBe(ITEMS);
  });

  it('keeps the marker label of a rank-4 city below zoom 6, where its era label does not show yet', () => {
    const small = { id: 'Q42', lon: 3, lat: 4, rank: 4, names: [{ from: null, to: null, name: 'Small' }] };
    const f = withoutCityLabels(ITEMS, [ISTANBUL, small], 1600);
    expect(f[0]).toBe('step'); // zoom step at the top level
    expect(passes(f, { g: 0, qid: 42 }, 5)).toBe(true);
    expect(passes(f, { g: 0, qid: 42 }, 6)).toBe(false);
    expect(passes(f, { g: 0, qid: 406 }, 5)).toBe(false);
    expect(passes(f, { g: 0, qid: 406 }, 7)).toBe(false);
    // Only rank-4 cities named: no label hidden below zoom 6.
    const only = withoutCityLabels(ITEMS, [small], 1600);
    expect(passes(only, { g: 0, qid: 42 }, 5)).toBe(true);
    expect(passes(only, { g: 0, qid: 42 }, 6)).toBe(false);
  });

  it('is the items filter when there are no cities', () => {
    expect(withoutCityLabels(ITEMS, [], 1600)).toBe(ITEMS);
  });
});
