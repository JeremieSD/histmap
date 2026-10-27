// The province labels of the today map, the marker items without a label, the hover texts of the map names, and the English city names.
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { cityEnglish } from '../../scripts/cities/names.mjs';
import { buildEraStyle } from '../../src/era-styles/build.js';
import { localEnglish, nameHoverText } from '../../src/era-styles/countries.js';
import { ERA_DEFS } from '../../src/era-styles/index.js';
import { PROVINCE_LINES_FILE, PROVINCE_LINES_FROM, PROVINCE_NAMES_FROM } from '../../src/era-styles/today.js';
import { citiesFor } from '../../src/cities.js';
import { PROVINCE_FONT, noLabelQids, parseProvinces, provincesFor, qidNumbers } from '../../src/provinces.js';

const CTX = { glyphs: 'http://x/fonts/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' };

const BAYERN = { id: 'Q980', lon: 11.65, lat: 48.71, area: 69804, en: 'Bavaria', names: [{ from: 2000, to: null, name: 'Bayern' }] };
const EQUATORIA = {
  id: 'Q488519', lon: 33.28, lat: 4.84, area: 68023, en: 'Eastern Equatoria',
  names: [{ from: 2000, to: 2010, name: 'Sharq al-Istiwaiya' }, { from: 2011, to: null, name: 'Eastern Equatoria' }],
};
const LATE = { id: 'Q1', lon: 1, lat: 2, area: 10, en: 'Late', names: [{ from: 2014, to: null, name: 'Late' }] };

describe('provincesFor', () => {
  const names = (year) => provincesFor([BAYERN, EQUATORIA, LATE], year).features.map((f) => f.properties.name);

  it('picks the name of the range that contains the year (ends included)', () => {
    expect(names(2000)).toEqual(['Bayern', 'Sharq al-Istiwaiya']);
    expect(names(2010)).toEqual(['Bayern', 'Sharq al-Istiwaiya']);
    expect(names(2011)).toEqual(['Bayern', 'Eastern Equatoria']);
    expect(names(2024)).toEqual(['Bayern', 'Eastern Equatoria', 'Late']);
  });

  it('gives no provinces before 2000', () => {
    expect(provincesFor([BAYERN], 1999).features).toEqual([]);
  });

  it('gives point features with the name, the English name and the area', () => {
    expect(provincesFor([BAYERN], 2020).features[0]).toEqual({
      type: 'Feature',
      properties: { name: 'Bayern', en: 'Bavaria', area: 69804 },
      geometry: { type: 'Point', coordinates: [11.65, 48.71] },
    });
  });
});

describe('parseProvinces', () => {
  it('keeps the provinces with a names list; anything else gives none', () => {
    expect(parseProvinces([BAYERN, { id: 'Q2' }, null])).toEqual([BAYERN]);
    expect(parseProvinces({ provinces: [] })).toEqual([]);
    expect(parseProvinces(null)).toEqual([]);
  });
});

describe('qidNumbers', () => {
  it('gives the province QIDs as numbers, each once, for the list of items without a label', () => {
    expect(qidNumbers([{ id: 'Q980' }, { id: 'Q219' }, { id: 'Q980' }, { id: 'X1' }, {}, null])).toEqual([980, 219]);
  });
});

describe('noLabelQids', () => {
  // The lists overlap (a state that is also a province; a state that is also a historical province): a QID in the
  // marker label expression must be there once, as the branch labels of a `match` are unique.
  const lists = { states: [16, 17, 219], provinces: [219, 980], historical: [17, 10971] };
  const sorted = (qids) => [...qids].sort((a, b) => a - b);

  it('today: the states and the provinces, each once', () => {
    expect(sorted(noLabelQids('today', true, lists))).toEqual([16, 17, 219, 980]);
  });

  it('an older era: the states and the historical provinces, each once', () => {
    for (const era of ['ptolemaic', 'mappa', 'pictorial', 'blaeu', 'imperial']) {
      expect(sorted(noLabelQids(era, true, lists)), era).toEqual([16, 17, 219, 10971]);
    }
  });

  it('gives none when the look is not quiet, or when there is no era style', () => {
    expect(noLabelQids('today', false, lists)).toEqual([]);
    expect(noLabelQids('ptolemaic', false, lists)).toEqual([]);
    expect(noLabelQids(null, false, lists)).toEqual([]);
    expect(noLabelQids(null, true, lists)).toEqual([]);
  });

  it('gives a new list, also when only the states have items', () => {
    const states = [16, 17];
    const out = noLabelQids('ptolemaic', true, { states, provinces: [], historical: [] });
    expect(out).toEqual([16, 17]);
    expect(out).not.toBe(states);
  });
});

describe('hover texts of the map names', () => {
  it('gives "Local (English)", or one name when both are the same', () => {
    expect(localEnglish('Al-Quds', 'Jerusalem')).toBe('Al-Quds (Jerusalem)');
    expect(localEnglish('Istanbul', 'Istanbul')).toBe('Istanbul');
    expect(localEnglish('Bayern', null)).toBe('Bayern');
    expect(localEnglish('', 'X')).toBeNull();
  });

  it('reads the country, province and city name layers', () => {
    expect(nameHoverText('country-names', { name: 'Kingdom of Spain' })).toBe('Espana (Spain)');
    expect(nameHoverText('province-names', { name: 'Bayern', en: 'Bavaria' })).toBe('Bayern (Bavaria)');
    expect(nameHoverText('city-labels', { name: 'Roma', en: 'Rome' })).toBe('Roma (Rome)');
    expect(nameHoverText('items-circles', { name: 'X' })).toBeNull();
  });
});

describe('English city names', () => {
  it('takes the English label in plain letters without generic words', () => {
    expect(cityEnglish({ en: 'Kraków' })).toBe('Krakow');
    expect(cityEnglish({ en: 'Municipality of Ljubljana' })).toBe('Ljubljana');
    expect(cityEnglish({ en: 'City of Brussels' })).toBe('Brussels');
    // A phrase that the local name holds too stays: one name in the hover text.
    expect(cityEnglish({ en: 'City of London' }, ['City of London'])).toBe('City of London');
    expect(cityEnglish({ en: 'Kocaeli Province' }, ['Kocaeli'])).toBe('Kocaeli');
    expect(cityEnglish({ en: 'Kemi Municipality' })).toBe('Kemi');
    expect(cityEnglish({ en: 'Konya Province' })).toBe('Konya');
    expect(cityEnglish({ en: 'Canton of Basel-Stadt' })).toBe('Basel-Stadt');
    expect(cityEnglish({ en: 'Paris (France)' })).toBe('Paris');
    expect(cityEnglish({ en: 'Mexico City' })).toBe('Mexico City'); // its English name
    expect(cityEnglish({ mul: 'Tokyo' })).toBe('Tokyo');
    expect(cityEnglish({})).toBeNull();
  });

  it('puts the English name on the city labels', () => {
    const city = { id: 'Q220', lon: 12.48, lat: 41.89, rank: 1, en: 'Rome', names: [{ from: null, to: null, name: 'Roma' }] };
    expect(citiesFor([city], 2000).features[0].properties).toEqual({ name: 'Roma', rank: 1, en: 'Rome' });
  });
});

describe('province layers of the today style', () => {
  const s = buildEraStyle(ERA_DEFS.today, CTX);
  const ids = s.layers.map((l) => l.id);
  const at = (id) => ids.indexOf(id);
  const layer = (id) => s.layers.find((l) => l.id === id);

  it('has the province sources, both empty: main.js fills the labels and gives the lines the file URL from zoom 3', () => {
    expect(s.sources.provinces).toEqual({ type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    expect(s.sources['province-lines']).toEqual({ type: 'geojson', data: { type: 'FeatureCollection', features: [] }, maxzoom: 8 });
    expect(PROVINCE_LINES_FILE).toBe('provinces-lines.json');
    expect(PROVINCE_LINES_FROM).toBe(3);
    expect(s.layers.find((l) => l.id === 'province-names').minzoom).toBe(PROVINCE_NAMES_FROM);
    expect(PROVINCE_NAMES_FROM).toBe(4);
    expect(validateStyleMin(s)).toEqual([]);
  });

  it('draws thin faint province lines above the fills and below the country borders, from zoom 3', () => {
    const l = layer('province-lines');
    expect(l).toMatchObject({ type: 'line', source: 'province-lines', minzoom: 3 });
    expect(at('province-lines')).toBeGreaterThan(at('hillshade'));
    expect(at('province-lines')).toBeLessThan(at('borders-start'));
    const op = l.paint['line-opacity'];
    expect(Math.max(...op.slice(3).filter((_, i) => i % 2 === 1))).toBeLessThanOrEqual(0.5);
  });

  it('writes the province names in an italic serif, placed after the country names and before the city names', () => {
    const n = layer('province-names');
    expect(n).toMatchObject({ type: 'symbol', source: 'provinces' });
    expect(n.layout['text-font']).toEqual([PROVINCE_FONT]);
    expect(PROVINCE_FONT).toMatch(/Italic/);
    expect(at('province-names')).toBeGreaterThan(at('sea-shallows'));
    // Higher layers are placed first: country names, then provinces, then cities.
    expect(at('province-names')).toBeGreaterThan(at('city-labels'));
    expect(at('province-names')).toBeLessThan(at('country-names'));
  });

  it('sizes the province names by area between the city size (10 px) and the country size at zoom 5', () => {
    const size = layer('province-names').layout['text-size'];
    expect(size.slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']]);
    const byArea = size[size.indexOf(5) + 1];
    const sizes = byArea.slice(3).filter((_, i) => i % 2 === 1);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...sizes)).toBeLessThan(16); // a large country name is 16-28 px at zoom 5
  });

  it('shows large provinces from zoom 4 and all from zoom 5', () => {
    const f = layer('province-names').filter;
    expect(f.slice(0, 2)).toEqual(['step', ['zoom']]);
    expect(f).toContain(4);
    expect(f).toContain(5);
    expect(layer('province-names').minzoom).toBe(4);
  });

  it('only the today era has provinces', () => {
    for (const [id, def] of Object.entries(ERA_DEFS)) {
      if (id === 'today') continue;
      const style = buildEraStyle(def, CTX);
      expect(style.sources.provinces, id).toBeUndefined();
      expect(style.layers.some((l) => l.id.startsWith('province')), id).toBe(false);
    }
  });
});
