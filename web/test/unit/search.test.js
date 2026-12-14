import { describe, expect, it } from 'vitest';
import { normalizeQuery, parseSearchIndex, rangeForItem, searchPlaces } from '../../src/search.js';

const CITIES = [
  { id: 'Q220', lat: 41.9, lon: 12.5, rank: 1, en: 'Rome', names: [{ from: null, to: 500, name: 'Roma' }, { from: 501, to: null, name: 'Rome' }] },
  { id: 'Q490', lat: 45.46, lon: 9.19, rank: 2, en: 'Milan', names: [{ from: null, to: 500, name: 'Mediolanum' }, { from: 501, to: null, name: 'Milano' }] },
  { id: 'Q1490', lat: 35.68, lon: 139.76, rank: 1, en: 'Tokyo', names: [{ from: null, to: 1868, name: 'Edo' }, { from: 1869, to: null, name: 'Tōkyō' }] },
];

const PROVINCES = [
  { id: 'Q1210', lat: 45.6, lon: 9.9, area: 23800, en: 'Lombardy', names: [{ from: null, to: null, name: 'Lombardia' }] },
];

const FEATURES = [
  { geometry: { coordinates: [-11.2, -43.3] }, properties: { qid: 1, label: 'Tycho', title: 'Tycho (lunar crater)', imp: 80 }, _groupName: 'Space Features' },
];

describe('normalizeQuery', () => {
  it('strips diacritics and lowercases', () => {
    expect(normalizeQuery('  Tōkyō  ')).toBe('tokyo');
    expect(normalizeQuery('Ōsaka')).toBe('osaka');
  });
});

describe('searchPlaces', () => {
  it('finds cities by historical or modern names, accent-insensitively', () => {
    const edo = searchPlaces('Edo', { cities: CITIES, year: 2020 });
    expect(edo[0].name).toContain('Tōkyō');
    expect(edo[0].name).toContain('Edo');
    expect(edo[0].subtitle).toBe('City');

    const tokyo = searchPlaces('tokyo', { cities: CITIES, year: 2020 });
    expect(tokyo[0].lat).toBe(35.68);
  });

  it('searches provinces and loaded planetary features', () => {
    const prov = searchPlaces('lombard', { cities: CITIES, provinces: PROVINCES, year: 2020 });
    expect(prov[0]).toMatchObject({ name: 'Lombardy', subtitle: 'Region' });

    const crater = searchPlaces('tych', { features: FEATURES });
    expect(crater[0]).toMatchObject({ name: 'Tycho', subtitle: 'Space Features', lat: -43.3, lon: -11.2 });
    expect(crater[0].feature).toBe(FEATURES[0]);
  });

  it('requires at least 2 characters', () => {
    expect(searchPlaces('R', { cities: CITIES })).toEqual([]);
  });

  it('parses and searches compact global search index entries with dates', () => {
    const index = parseSearchIndex([
      [131969, 'Battle of Thermopylae', null, 38.7966, 22.5367, -479, -479, 1, 95],
      [43473, 'Angkor Wat', 'Angkor Wat', 13.4125, 103.867, 1113, null, 2, 120],
    ]);
    expect(index).toHaveLength(2);
    const hits = searchPlaces('thermopyl', { index, groupNameOf: (g) => (g === 1 ? 'Battles & Military' : 'Other') });
    expect(hits[0]).toMatchObject({
      name: 'Battle of Thermopylae',
      subtitle: 'Battles & Military · 480 BCE',
      qid: 131969,
      s: -479,
      e: -479,
      g: 1,
    });
  });
});

describe('rangeForItem', () => {
  it('returns null when item is undated or already overlaps the current window', () => {
    expect(rangeForItem({ s: null, e: null }, 1500, 1800, -2999, 2026)).toBeNull();
    expect(rangeForItem({ s: -479, e: -479 }, -1000, 0, -2999, 2026)).toBeNull();
    expect(rangeForItem({ s: 1113, e: null }, 1500, 1800, -2999, 2026)).toBeNull();
  });

  it('returns an adjusted window when a dated item lies outside the current range', () => {
    expect(rangeForItem({ s: -479, e: -479 }, 1500, 1800, -2999, 2026)).toEqual({ from: -529, to: -429 });
    expect(rangeForItem({ s: 1815, e: 1815 }, -2999, 499, -2999, 2026)).toEqual({ from: 1765, to: 1865 });
  });
});
