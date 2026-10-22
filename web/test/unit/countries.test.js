import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { plainLetters } from '../../scripts/cities/names.mjs';
import {
  COUNTRIES,
  DEFAULT_COLOUR,
  DISPUTED_COLOUR,
  MIN_NEIGHBOUR_DELTA_E,
  countryColourExpr,
  countryHoverText,
  countryNameExpr,
  countryOf,
  deltaE2000,
  plainName,
} from '../../src/era-styles/countries.js';

const fixture = (f) => JSON.parse(readFileSync(new URL(`../fixtures/countries/${f}`, import.meta.url), 'utf8'));
const NAMES = fixture('names-2000.json').names;
const PAIRS = fixture('neighbours-2000.json').pairs;
/** The entry a name resolves to (its parent's, when it has one). */
const stateOf = (name) => (COUNTRIES[name]?.parent ? stateOf(COUNTRIES[name].parent) : name);
const isDisputed = (name) => Boolean(COUNTRIES[name]?.disputed);

describe('country table', () => {
  it('has an entry for every name of the 2000+ snapshots over 1,000 km²', () => {
    const missing = NAMES.filter((n) => n.areaKm2 > 1000 && !COUNTRIES[n.name]).map((n) => n.name);
    expect(missing).toEqual([]);
  });

  it('has parents that exist and colours only on states', () => {
    for (const [name, c] of Object.entries(COUNTRIES)) {
      if (c.disputed) {
        expect(Object.keys(c), name).toEqual(['disputed']);
      } else if (c.parent) {
        expect(COUNTRIES[c.parent], name).toBeTruthy();
        expect(c.colour, name).toBeUndefined();
      } else {
        expect(c.colour, name).toMatch(/^#[0-9a-f]{6}$/);
        expect(c.local, name).toBeTruthy();
        expect(c.en, name).toBeTruthy();
      }
    }
  });

  it(`gives states that touch in any 2000+ snapshot colours at least ΔE00 ${MIN_NEIGHBOUR_DELTA_E} apart`, () => {
    const close = [];
    for (const [a, b, years] of PAIRS) {
      const [sa, sb] = [stateOf(a), stateOf(b)];
      // Disputed areas have no state colour of their own and are left out.
      if (sa === sb || isDisputed(sa) || isDisputed(sb)) continue;
      if (!COUNTRIES[sa] || !COUNTRIES[sb]) {
        close.push(`${a} / ${b}: no table entry`);
        continue;
      }
      const d = deltaE2000(countryOf(a).colour, countryOf(b).colour);
      if (d < MIN_NEIGHBOUR_DELTA_E) close.push(`${a} / ${b} (${years.join(', ')}): ${d.toFixed(1)}`);
    }
    expect(close).toEqual([]);
  });

  it('writes local and English names in plain letters', () => {
    for (const [name, c] of Object.entries(COUNTRIES)) {
      for (const v of [c.local, c.en].filter((x) => x !== undefined)) expect(plainLetters(v), name).toBe(v);
    }
  });

  it('resolves names, parents and unknown names', () => {
    expect(countryOf('Federated Republic of Germany')).toMatchObject({ local: 'Deutschland', en: 'Germany' });
    expect(countryOf('Mali Federation')).toMatchObject({ local: 'Mali', en: 'Mali' });
    expect(countryOf('Estado Novo')).toEqual(countryOf("People's Republic of Angola"));
    expect(countryOf('French Guiana').colour).toBe(countryOf('France').colour);
    expect(countryOf('Third Hellenic Republic')).toMatchObject({ local: 'Ellada', en: 'Greece' });
    expect(countryOf('Éire')).toMatchObject({ local: 'Eire', en: 'Ireland' });
    expect(countryOf('Taliban')).toEqual(countryOf('Afghanistan'));
    expect(countryOf('Afghanistan')).toMatchObject({ local: 'Afghanistan', en: 'Afghanistan' });
    expect(countryOf('constructor')).toEqual({ local: 'constructor', en: 'constructor', colour: DEFAULT_COLOUR });
    expect(countryOf('Serbia-Montenegro')).toMatchObject({ local: 'Jugoslavija', en: 'Yugoslavia' });
    expect(countryOf('Netherlands Antilles')).toEqual(countryOf('Netherlands'));
    expect(countryOf('Atlantis Núa')).toEqual({ local: 'Atlantis Nua', en: 'Atlantis Núa', colour: DEFAULT_COLOUR });
  });

  it('gives the hover text "Local (English)", or one name when both are the same', () => {
    expect(countryHoverText('Federated Republic of Germany')).toBe('Deutschland (Germany)');
    expect(countryHoverText('Netherlands')).toBe('Nederland (Netherlands)');
    expect(countryHoverText('Mali Federation')).toBe('Mali');
    expect(countryHoverText('Atlantis Núa')).toBe('Atlantis Nua (Atlantis Núa)');
  });

  it('gives no hover text for a missing name or one with no plain letters', () => {
    for (const name of [undefined, null, '', 'Ἀτλαντίς', 'アトランティス']) expect(countryHoverText(name), String(name)).toBeNull();
  });

  it('shows no map name for names not in the table', () => {
    expect(countryNameExpr().at(-1)).toBe('');
  });

  it('gives overseas parts no map name but the colour of their state; other names of a state keep the name', () => {
    const expr = countryNameExpr();
    const colours = countryColourExpr();
    const at = (e, name) => e[e.indexOf(name) + 1];
    for (const name of ['Netherlands Antilles', 'British Overseas Territories', 'Estado Novo', 'Saint Kitts']) {
      expect(COUNTRIES[name].parent, name).toBeTruthy();
      expect(at(expr, name), name).toBe('');
      expect(at(colours, name), name).toBe(countryOf(COUNTRIES[name].parent).colour);
    }
    expect(at(expr, 'Taliban')).toBe('Afghanistan');
    expect(at(expr, 'Iraq')).toBe(countryOf('Republic of Iraq').local);
    expect(at(expr, 'Puerto Rico')).toBe('Puerto Rico'); // a part with its own name keeps it
    for (const [name, c] of Object.entries(COUNTRIES)) if (c.part) expect(c.parent, name).toBeTruthy();
  });

  it('gives disputed areas no name, no hover text and the disputed colour', () => {
    for (const name of ['Russian-occupied territories', 'Mujahideen']) {
      expect(countryOf(name)).toEqual({ local: null, en: null, colour: DISPUTED_COLOUR });
      expect(countryHoverText(name)).toBeNull();
      const expr = countryNameExpr();
      expect(expr[expr.indexOf(name) + 1]).toBe('');
    }
    expect(countryColourExpr()[countryColourExpr().indexOf('Mujahideen') + 1]).toBe(DISPUTED_COLOUR);
  });

  it('strips accents in app code as the city pipeline does', () => {
    const sample = ['Éire', "Côte d'Ivoire", 'São Tomé and Príncipe', 'Österreich', 'España', 'Moçambique',
      'Türkiye', 'Česko', 'Magyarország', 'Ísland', 'Shqipëria', 'Lëtzebuerg', 'Hrvatska', 'Slovenská republika',
      'Azərbaycan', "O‘zbekiston", 'Việt Nam', 'Guinée-Bissau', 'Al-Imārāt', 'Rapa Nui', 'Føroyar', 'Ísafjörður', 'Łódź', 'Đà Nẵng', 'Straße', 'Ağrı', 'Ærø', 'Hawaiʻi'];
    for (const s of sample) expect(plainName(s), s).toBe(plainLetters(s));
  });

  it('has a colour difference that is zero for one colour and large for red and green', () => {
    expect(deltaE2000('#0055a4', '#0055a4')).toBe(0);
    expect(deltaE2000('#cc0000', '#00aa00')).toBeGreaterThan(40);
    // A worked pair from Sharma, Wu & Dalal (2005), table 1, row 1: ΔE00 = 2.0425.
    expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
  });

  it('builds valid MapLibre expressions', () => {
    const style = {
      version: 8,
      glyphs: 'http://x/{fontstack}/{range}.pbf',
      sources: { a: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
      layers: [
        { id: 'fill', type: 'fill', source: 'a', paint: { 'fill-color': countryColourExpr() } },
        { id: 'name', type: 'symbol', source: 'a', layout: { 'text-field': countryNameExpr(), 'text-font': ['Cinzel Regular'] } },
      ],
    };
    expect(validateStyleMin(style)).toEqual([]);
    expect(countryColourExpr()[0]).toBe('match');
    expect(countryNameExpr()[0]).toBe('match');
  });
});
