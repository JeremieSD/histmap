import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { groupFilter, itemsFilter, timeFilter } from '../../src/filters.js';

function passes(filter, properties) {
  const f = featureFilter(filter, 'layers[0].filter');
  return f.filter({ zoom: 3 }, { type: 1, properties, geometry: [] });
}

const battle = { qid: 1, g: 1, s: -489, e: -489 };
const castle = { qid: 2, g: 2, s: 1200 }; // open end: no e
const tower = { qid: 3, g: 2, s: 1850, e: 1995 };
const undated = { qid: 4, g: 10, u: 1 };
const ancient = { qid: 5, g: 3, s: -8000, e: -7000 };

describe('timeFilter', () => {
  it('matches the spec expression', () => {
    expect(timeFilter({ from: 1500, to: 1600, undated: true })).toEqual([
      'any',
      ['all', true, ['==', ['get', 'u'], 1]],
      ['all', ['has', 's'], ['<=', ['get', 's'], 1600], ['any', ['!', ['has', 'e']], ['>=', ['get', 'e'], 1500]]],
    ]);
  });

  it('keeps items whose range touches the selected range', () => {
    const f = timeFilter({ from: 1500, to: 1600, undated: false });
    expect(passes(f, castle)).toBe(true); // 1200 – present
    expect(passes(f, battle)).toBe(false);
    expect(passes(f, tower)).toBe(false); // starts 1850
    expect(passes(timeFilter({ from: 1990, to: 2000, undated: false }), tower)).toBe(true);
    expect(passes(timeFilter({ from: -489, to: -489, undated: false }), battle)).toBe(true);
  });

  it('absent properties never break the filter', () => {
    const on = timeFilter({ from: 1500, to: 1600, undated: true });
    const off = timeFilter({ from: 1500, to: 1600, undated: false });
    expect(passes(on, undated)).toBe(true);
    expect(passes(off, undated)).toBe(false);
    expect(passes(off, castle)).toBe(true); // no e
    expect(passes(on, {})).toBe(false); // no s, no u: hidden, but no error
  });

  it('minimum means no lower limit', () => {
    const f = timeFilter({ from: -2999, to: 2026, undated: false });
    expect(passes(f, ancient)).toBe(true);
    expect(passes(timeFilter({ from: -2998, to: 2026, undated: false }), ancient)).toBe(false);
  });
});

describe('groupFilter and itemsFilter', () => {
  it('filters by group index', () => {
    expect(passes(groupFilter([1, 2]), castle)).toBe(true);
    expect(passes(groupFilter([1]), castle)).toBe(false);
    expect(passes(groupFilter([]), castle)).toBe(false);
  });

  it('combines group and time', () => {
    const state = { groups: [2], from: 1500, to: 1600, undated: true };
    expect(passes(itemsFilter(state), castle)).toBe(true);
    expect(passes(itemsFilter(state), battle)).toBe(false);
    expect(passes(itemsFilter(state), undated)).toBe(false); // group 10 not selected
  });
});

describe('the future option', () => {
  const eclipse = { s: 2600 + 0, e: 2600 };
  const window = { from: 1500, to: 1600, undated: false };

  it('is off by default, and then the filter does not change', () => {
    expect(passes(timeFilter(window), eclipse)).toBe(false);
    expect(timeFilter({ ...window, future: false })).toEqual(timeFilter(window));
  });

  it('shows an item after the current year in any window, and no other item', () => {
    const on = timeFilter({ ...window, future: true });
    expect(passes(on, eclipse)).toBe(true);
    expect(passes(on, { s: 1000, e: 1100 })).toBe(false);
    expect(passes(on, { u: 1 })).toBe(false);
  });
});
