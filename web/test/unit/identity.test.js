import { readFileSync } from 'node:fs';
import { createPropertyExpression, latest } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, MIN_NEIGHBOUR_DELTA_E, countryOf, deltaE2000 } from '../../src/era-styles/countries.js';
import {
  ACCEPTED_CLOSE,
  COMPUTED,
  LINEAGES,
  LINEAGE_NAMES,
  NAME_LINEAGE,
  RULER_LINEAGE,
  computedColour,
  eraTone,
  fnv1a,
  identityColourOf,
  identityOf,
  identityPalette,
  identityPaint,
  identitySourceOf,
  isPeople,
  isPeopleArea,
  lineageColour,
  markIdentity,
  mixHex,
  paletteHash,
} from '../../src/era-styles/identity.js';
import { ERA_DEFS } from '../../src/era-styles/index.js';
import { NOT_PEOPLES, PEOPLES, PEOPLE_PATTERN } from '../../src/era-styles/peoples.js';
import { touchingByKey } from '../../scripts/colours/repair.mjs';

/** CIE Lab (D65) of a '#rrggbb' colour. */
function lab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const x = (0.4124564 * lin[0] + 0.3575761 * lin[1] + 0.1804375 * lin[2]) / 0.95047;
  const y = 0.2126729 * lin[0] + 0.7151522 * lin[1] + 0.072175 * lin[2];
  const z = (0.0193339 * lin[0] + 0.119192 * lin[1] + 0.9503041 * lin[2]) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const chroma = (hex) => Math.hypot(lab(hex)[1], lab(hex)[2]);
/** Difference of the Lab hue angles of two colours, in degrees (0-180). */
function hueDifference(a, b) {
  const h = (hex) => (Math.atan2(lab(hex)[2], lab(hex)[1]) * 180) / Math.PI;
  const d = Math.abs(h(a) - h(b)) % 360;
  return d > 180 ? 360 - d : d;
}

const fixture = (f) => JSON.parse(readFileSync(new URL(`../fixtures/colours/${f}`, import.meta.url), 'utf8'));
const NAMES = fixture('names-all.json').names;
const PAIRS = fixture('neighbours-all.json').pairs;
const REPAIRS = JSON.parse(readFileSync(new URL('../../src/era-styles/colour-repairs.json', import.meta.url), 'utf8'));
/** Every way two touching areas are coloured in the snapshots (each ruler pair seen while they touch):
 *  [a, b, count, area a, area b]; peoples and pairs with one colour source (same lineage, same state,
 *  same ruler key) left out. */
function* touchingAreas() {
  for (const [a, b, count, rulers] of PAIRS) {
    for (const [ra, rb] of rulers) {
      const fa = { name: a, ruler: ra }, fb = { name: b, ruler: rb };
      if (!identityOf(fa) || !identityOf(fb)) continue;
      if (identitySourceOf(fa) === identitySourceOf(fb)) continue;
      yield [a, b, count, fa, fb];
    }
  }
}

describe('identity colours', () => {
  it('fnv1a is the 32-bit FNV-1a hash', () => {
    expect(fnv1a('')).toBe(2166136261);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });

  it('gives a name without identity the same computed colour every time', () => {
    expect(identityOf({ name: 'Zzz', ruler: null })).toEqual({ colour: computedColour('Zzz'), lineage: null });
    expect(computedColour('Zzz')).toBe(COMPUTED[fnv1a('Zzz') % COMPUTED.length]);
  });

  it('colours by the ruler key, so the areas of one ruler share a computed colour', () => {
    expect(identityOf({ name: 'Zzz', ruler: 'Yyy' }).colour).toBe(computedColour('Yyy'));
  });

  it("gives a colony its ruler's modern colour when its own name has none", () => {
    expect(identityOf({ name: 'Cuba (Spain)', ruler: 'Kingdom of Spain' }).colour).toBe(countryOf('Kingdom of Spain').colour);
  });

  it('takes the ruler first: its modern colour wins over the name lineage and the name entry', () => {
    // A ruler without a lineage and without a modern entry ('Kingdom of Morocco' is not a COUNTRIES key): the
    // name lineage gives the colour.
    expect(identityOf({ name: 'Kingdom of France', ruler: 'Kingdom of Morocco' }).colour).toBe(countryOf('France').colour);
    // A ruler with a modern entry but no lineage: its modern colour.
    expect(identityOf({ name: 'Zzz', ruler: 'Republic of Kenya' })).toEqual({ colour: countryOf('Republic of Kenya').colour, lineage: null });
    expect(identityOf({ name: 'Malawi', ruler: 'Republic of Kenya' })).toEqual({ colour: countryOf('Republic of Kenya').colour, lineage: null });
    // A ruler lineage wins over the name lineage.
    expect(identityOf({ name: 'Kingdom of France', ruler: 'Kingdom of Spain' })).toEqual({ colour: countryOf('Kingdom of Spain').colour, lineage: 'spain' });
    expect(identityOf({ name: 'Malawi', ruler: 'United Kingdom' })).toEqual({ colour: countryOf('United Kingdom').colour, lineage: 'england' });
    expect(identityOf({ name: 'Republic of Kenya', ruler: 'Republic of Kenya' }).colour).toBe(countryOf('Republic of Kenya').colour);
    expect(identityOf({ name: 'Republic of Kenya', ruler: 'Mujahideen' }).colour).toBe(countryOf('Republic of Kenya').colour); // disputed ruler
    expect(identityOf({ name: 'Malawi', ruler: 'Malawi' })).toEqual({ colour: LINEAGES.malawi.colour, lineage: 'malawi' });
  });

  it('takes a modern state colour by its name, through its parent, but not for a disputed area', () => {
    expect(identityOf({ name: 'French Guiana', ruler: null })).toEqual({ colour: countryOf('France').colour, lineage: null });
    expect(identityOf({ name: 'Mujahideen', ruler: null }).colour).toBe(computedColour('Mujahideen'));
    expect(identityOf({ name: 'constructor', ruler: null }).colour).toBe(computedColour('constructor'));
  });

  it('takes a lineage colour, and the modern colour for a `modern` lineage', () => {
    for (const [id, l] of Object.entries(LINEAGES)) {
      expect(Boolean(l.colour) !== Boolean(l.modern), id).toBe(true);
      if (l.colour) expect(l.colour, id).toMatch(/^#[0-9a-f]{6}$/);
      if (l.modern) expect(countryOf(l.modern).colour, id).not.toBe(countryOf('constructor').colour);
    }
    for (const [key, id] of [...Object.entries(NAME_LINEAGE), ...Object.entries(RULER_LINEAGE)]) expect(LINEAGES[id], key).toBeTruthy();
    expect(identityOf({ name: 'Kingdom of France', ruler: null })).toEqual({ colour: countryOf('France').colour, lineage: 'france' });
    // A ruler that is the area itself does not hide the name lineage.
    expect(identityOf({ name: 'Kingdom of France', ruler: 'Kingdom of France' }).lineage).toBe('france');
  });

  it('gives an area with no name and no ruler (unclaimed land) no identity', () => {
    expect(identityOf({ name: null, ruler: null })).toBeNull();
    expect(markIdentity({ type: 'FeatureCollection', features: [area(null)] }).features[0].properties.ic).toBeUndefined();
  });

  it('gives peoples no identity', () => {
    expect(isPeople('Zzz')).toBe(false);
    expect(isPeople('Khoisan')).toBe(true);
  });

  it('puts every name that matches the people pattern in PEOPLES or NOT_PEOPLES', () => {
    const left = NAMES.filter((n) => PEOPLE_PATTERN.test(n.name) && !PEOPLES.has(n.name) && !Object.hasOwn(NOT_PEOPLES, n.name));
    expect(left.map((n) => n.name)).toEqual([]);
  });

  it('lists only names of the snapshots, each once, with a reason for every state', () => {
    const fixtureNames = new Set(NAMES.map((n) => n.name));
    expect([...PEOPLES].filter((n) => !fixtureNames.has(n))).toEqual([]);
    expect(Object.keys(NOT_PEOPLES).filter((n) => !fixtureNames.has(n))).toEqual([]);
    expect(Object.keys(NOT_PEOPLES).filter((n) => PEOPLES.has(n))).toEqual([]);
    for (const [n, why] of Object.entries(NOT_PEOPLES)) expect(why.length, n).toBeGreaterThan(10);
  });

  it('gives peoples no colour', () => {
    expect(identityOf({ name: 'Australian aboriginal hunter-gatherers', ruler: null })).toBeNull();
    expect(identityOf({ name: 'Khoisan', ruler: null })).toBeNull();
    expect(identityOf({ name: 'Khoisan', ruler: 'Khoisan' })).toBeNull();
    expect(identitySourceOf({ name: 'Khoisan', ruler: null })).toBeNull();
  });

  it('colours a people area whose ruler is a state (a colony), but not one whose ruler is a people', () => {
    // A people under a state ruler is that state's land.
    expect(isPeopleArea({ name: 'Slavs', ruler: 'Eastern Roman Empire' })).toBe(false);
    expect(identityOf({ name: 'Slavs', ruler: 'Eastern Roman Empire' }).colour).toBe(lineageColour('rome'));
    expect(identityOf({ name: 'Slavs', ruler: 'Yyy' }).colour).toBe(computedColour('Yyy'));
    expect(identityOf({ name: 'Khoisan', ruler: 'United Kingdom' }).colour).toBe(countryOf('United Kingdom').colour);
    // A people under a people, or with no ruler, has no state.
    expect(isPeopleArea({ name: 'Czechs', ruler: 'Slavic tribes' })).toBe(true);
    expect(identityOf({ name: 'Czechs', ruler: 'Slavic tribes' })).toBeNull();
    expect(identityOf({ name: 'Papuans', ruler: 'Papu' })).toBeNull();
    // An area without a people name under a people ruler is that people's land.
    expect(identityOf({ name: '      ', ruler: 'Cardial Ware culture' })).toBeNull();
    // A state named after its ruler stays coloured.
    expect(isPeopleArea({ name: 'Zzz', ruler: null })).toBe(false);
  });

  it('keeps the famous states out of PEOPLES', () => {
    for (const n of ['Roman Empire', 'Ottoman Empire', 'Mughal Empire', 'Aztec Empire', 'Inca Empire', 'Kingdom of France']) expect(PEOPLES.has(n), n).toBe(false);
    for (const n of ['Iroquois', 'Haudenosaunee', 'Powhatan', 'Zulu', "People's Republic of China"]) expect(PEOPLES.has(n), n).toBe(false);
  });

  it('keeps the lands of the Aztec and Inca realms (1492) and the native states of 1492-1497 out of PEOPLES', () => {
    const states = [
      'Nahua (Mexico)', 'Nahua', 'Hñähñu (Otomí)', 'Totonac', 'Quechua', 'Aymara', 'Kolla', 'Charka', 'Chankas', 'Kañari', 'Diaguita',
      'Ho-de-no-sau-nee-ga (Haudenosaunee)', 'Ñuu Savi (Mixtecapan)', 'Maya Yucateco', 'Achí', 'Uspantec',
    ];
    for (const n of states) {
      expect(NAMES.some((x) => x.name === n), n).toBe(true);
      expect(PEOPLES.has(n), n).toBe(false);
    }
    expect([...PEOPLES].filter((n) => /\(Zapoteco\)|^Yoko T’aan|^Nahua \(/.test(n) && !/Michoacan/.test(n))).toEqual([]);
  });

  it('leaves peoples out of the neighbour test and the repair', () => {
    // A people touching a computed key adds nothing; the same land under a state ruler does.
    expect([...touchingByKey([['Khoisan', 'Zzz', 1, [[null, null]]]]).keys()]).toEqual([]);
    expect([...touchingByKey([['Khoisan', 'Zzz', 1, [['Khoisan', null]]]]).keys()]).toEqual([]);
    expect([...touchingByKey([['Khoisan', 'Zzz', 1, [['Yyy', null]]]]).keys()].sort()).toEqual(['Yyy', 'Zzz']);
  });

  it('keeps the computed palette apart: every pair ΔE00 ≥ 10', () => {
    expect(COMPUTED).toHaveLength(24);
    const close = [];
    for (let i = 0; i < COMPUTED.length; i++) {
      expect(COMPUTED[i]).toMatch(/^#[0-9a-f]{6}$/);
      for (let j = i + 1; j < COMPUTED.length; j++) {
        const d = deltaE2000(COMPUTED[i], COMPUTED[j]);
        if (d < 10) close.push(`${COMPUTED[i]} / ${COMPUTED[j]}: ${d.toFixed(1)}`);
      }
    }
    expect(close).toEqual([]);
  });

  it(`gives areas that touch in any snapshot before 2000 colours at least ΔE00 ${MIN_NEIGHBOUR_DELTA_E} apart`, () => {
    const worst = new Map();
    for (const [a, b, count, fa, fb] of touchingAreas()) {
      const d = deltaE2000(identityOf(fa).colour, identityOf(fb).colour);
      const key = `${a} / ${b}`;
      if (d < MIN_NEIGHBOUR_DELTA_E && !ACCEPTED_CLOSE[key] && !(worst.get(key)?.d <= d)) worst.set(key, { count, d });
    }
    const close = [...worst].map(([key, { count, d }]) => `${key} (${count}): ${d.toFixed(1)}`);
    expect(close).toEqual([]);
  });

  it('accepts close colours only for a few touching identity pairs, each with a reason', () => {
    expect(Object.keys(ACCEPTED_CLOSE).length).toBeLessThanOrEqual(20);
    for (const [key, why] of Object.entries(ACCEPTED_CLOSE)) {
      expect(key).toMatch(/^.+ \/ .+$/);
      expect(why.length, key).toBeGreaterThan(10);
    }
  });

  it('has no stale accepted pair: each still touches in the fixture with close colours', () => {
    const stillClose = new Set();
    for (const [a, b, , fa, fb] of touchingAreas()) {
      if (deltaE2000(identityOf(fa).colour, identityOf(fb).colour) < MIN_NEIGHBOUR_DELTA_E) stillClose.add(`${a} / ${b}`);
    }
    const stale = Object.keys(ACCEPTED_CLOSE).filter((key) => !stillClose.has(key));
    expect(stale).toEqual([]);
  });

  it('repairs only names that need it', () => {
    const fixtureNames = new Set(NAMES.map((n) => n.name));
    // The colours that touch each computed key in the snapshots.
    const touching = new Map();
    const add = (f, other) => {
      if (identitySourceOf(f) !== `computed:${f.ruler || f.name}`) return;
      const key = f.ruler || f.name;
      if (!touching.has(key)) touching.set(key, []);
      touching.get(key).push(identityOf(other).colour);
    };
    for (const [, , , fa, fb] of touchingAreas()) {
      add(fa, fb);
      add(fb, fa);
    }
    for (const [key, index] of Object.entries(REPAIRS)) {
      expect(fixtureNames.has(key), key).toBe(true);
      expect(Number.isInteger(index) && index >= 0 && index < COMPUTED.length, key).toBe(true);
      const slot = COMPUTED[fnv1a(key) % COMPUTED.length];
      expect(index, key).not.toBe(fnv1a(key) % COMPUTED.length);
      const clash = (touching.get(key) ?? []).some((c) => deltaE2000(slot, c) < MIN_NEIGHBOUR_DELTA_E);
      expect(clash, key).toBe(true);
    }
  });
});

/** A border area feature with `name` (and `ruler`). */
const area = (name, ruler = name) => ({ type: 'Feature', properties: { name, ruler }, geometry: null });
/** Two stub era defs with different papers (the real older eras get `tone` in tasks 6 and 7). */
const stub = (id, paper, ink) => ({ id, palette: { land: paper, ink }, tone: eraTone({ paper, ink, mix: 0.25 }), areaOpacity: () => 0.6 });
const STUB_A = stub('stub-a', '#efe2c0', '#3a2a18');
const STUB_B = stub('stub-b', '#dfe6ea', '#1c2430');

describe('identity table', () => {
  it('gives the Habsburg lands cream', () => {
    expect(identityOf({ name: 'Habsburg Monarchy', ruler: 'Habsburg Monarchy' }).colour).toBe('#e6d29a');
  });

  it('keeps one colour per lineage across eras', () => {
    const same = (lin) => new Set(Object.entries({ ...NAME_LINEAGE, ...RULER_LINEAGE }).filter(([, l]) => l === lin).map(([n]) => identityOf({ name: n, ruler: n }).colour));
    expect(same('france').size).toBe(1);
    expect([...same('france')][0]).toBe(countryOf('France').colour);
    for (const id of Object.keys(LINEAGES)) expect([...same(id)], id).toEqual([lineageColour(id)]);
  });

  it('takes modern colours from COUNTRIES, never a copy', () => {
    for (const [id, l] of Object.entries(LINEAGES)) expect(Boolean(l.colour) !== Boolean(l.modern), id).toBe(true);
    const modern = new Set(Object.values(COUNTRIES).map((c) => c.colour).filter(Boolean));
    for (const [id, l] of Object.entries(LINEAGES)) if (l.colour) expect(modern.has(l.colour), id).toBe(false);
  });

  it('has about 200-300 lineages, each used by a border name', () => {
    const used = new Set([...Object.values(NAME_LINEAGE), ...Object.values(RULER_LINEAGE)]);
    expect(Object.keys(LINEAGES).length).toBeGreaterThanOrEqual(200);
    expect(Object.keys(LINEAGES).length).toBeLessThanOrEqual(300);
    expect(Object.keys(LINEAGES).filter((id) => !used.has(id))).toEqual([]);
  });

  it('names only lineages that exist and border names that exist, each name in one lineage', () => {
    const fixtureNames = new Set(NAMES.map((n) => n.name));
    for (const [key, id] of [...Object.entries(NAME_LINEAGE), ...Object.entries(RULER_LINEAGE)]) {
      expect(LINEAGES[id], key).toBeTruthy();
      expect(fixtureNames.has(key), key).toBe(true);
    }
    const all = Object.values(LINEAGE_NAMES).flat();
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
    expect(Object.keys(LINEAGE_NAMES).sort()).toEqual(Object.keys(LINEAGES).sort());
  });

  it('gives no lineage to a people', () => {
    expect(Object.values(LINEAGE_NAMES).flat().filter((n) => isPeopleArea({ name: n, ruler: n }))).toEqual([]);
  });

  it('famous colours win', () => {
    expect(identityOf({ name: 'Ottoman Empire', ruler: 'Ottoman Empire' }).lineage).toBe('ottoman');
    expect(identityOf({ name: 'Cuba (Spain)', ruler: 'Spanish Habsburg' }).colour).toBe(countryOf('Kingdom of Spain').colour);
    expect(identityOf({ name: 'Kingdom of England', ruler: 'Kingdom of England' }).colour).toBe(countryOf('United Kingdom').colour);
    expect(identityOf({ name: 'Tsardom of Muscovy', ruler: 'Tsardom of Muscovy' }).colour).toBe(countryOf('Russian Federation').colour);
    expect(identityOf({ name: 'Byzantine Empire', ruler: 'Byzantine Empire' }).lineage).toBe('rome');
    for (const n of ['English territory', 'English Colonial Empire']) expect(identityOf({ name: n, ruler: n }).lineage, n).toBe('england');
    for (const n of ['First French colonial empire', 'French Louisiana']) expect(identityOf({ name: n, ruler: n }).lineage, n).toBe('france');
  });

  it('has the aliases of the famous states: the American zones, the Republic of China, the USSR of 1991', () => {
    for (const n of ['Germany (USA)', 'Korea (USA)', 'Japan (USA)']) expect(identityOf({ name: n, ruler: 'USA' }).lineage, n).toBe('usa');
    expect(identityOf({ name: 'China', ruler: 'China' }).lineage).toBe('roc');
    const ussr = 'Union of Soviet Socialist Republics';
    expect(identityOf({ name: ussr, ruler: ussr }).lineage).toBe('russia');
  });

  it('keeps the Dannebrog hue for the Danish crown before 1815 (only saturation and lightness change)', () => {
    const hue = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
      const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    expect(identityOf({ name: 'Denmark-Norway', ruler: 'Denmark-Norway' }).lineage).toBe('denmark_norway');
    expect(Math.abs(hue(lineageColour('denmark_norway')) - hue(countryOf('Denmark').colour))).toBeLessThan(1);
  });

  it('joins the Aztec and Inca realms and the Iroquois nations to their lineages', () => {
    expect(identityOf({ name: 'Nahua (Mexico)', ruler: 'Nahua (Mexico)' }).lineage).toBe('aztec');
    expect(identityOf({ name: 'Aztec Empire', ruler: 'Aztec Empire' }).lineage).toBe('aztec');
    expect(identityOf({ name: 'Quechua', ruler: 'Quechua' }).lineage).toBe('inca');
    expect(identityOf({ name: 'Inca Empire', ruler: 'Inca Empire' }).lineage).toBe('inca');
    for (const n of ['Haudenosaunee', 'Iroquois', 'Ho-de-no-sau-nee-ga (Haudenosaunee)', 'Kanienʼkehá꞉ka (Mohawk)']) expect(identityOf({ name: n, ruler: n }).lineage, n).toBe('iroquois');
  });
});

describe('era tone and markIdentity', () => {
  it('mixes two colours channel by channel', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#2a5db0', '#2a5db0', 0.3)).toBe('#2a5db0');
    expect(mixHex('#ff0000', '#0000ff', 0)).toBe('#ff0000');
    expect(mixHex('#ff0000', '#0000ff', 1)).toBe('#0000ff');
  });

  it('tones a colour toward the paper, then toward the ink until it stands off the paper', () => {
    const tone = eraTone({ paper: '#efe2c0', ink: '#3a2a18', mix: 0.25 });
    expect(tone('#2a5db0')).toBe(mixHex('#2a5db0', '#efe2c0', 0.25));
    const cream = tone('#e6d29a');
    expect(deltaE2000(cream, '#efe2c0')).toBeGreaterThanOrEqual(10);
    expect(cream).not.toBe(mixHex('#e6d29a', '#efe2c0', 0.25));
    // At most 6 steps toward the ink, even when the ink is too pale to lift the colour off the paper.
    const faint = eraTone({ paper: '#efe2c0', ink: '#e4d6b2', mix: 0.25 });
    expect(faint('#efe2c0')).toBe([1, 2, 3, 4, 5, 6].reduce((c) => mixHex(c, '#e4d6b2', 0.1), '#efe2c0'));
  });

  it('markIdentity sets ic on states only, is era-independent, and never changes the cached file', () => {
    const file = { type: 'FeatureCollection', features: [area('Habsburg Monarchy'), area('Khoisan')] };
    const before = JSON.stringify(file);
    const a = markIdentity(file);
    expect(JSON.stringify(file)).toBe(before);
    expect(a.features[0].properties).toMatchObject({ name: 'Habsburg Monarchy', ic: '#e6d29a' });
    expect('ic' in a.features[1].properties).toBe(false);
    expect(markIdentity(file)).toBe(a); // cached
  });

  it('keeps every toned lineage colour at least ΔE00 10 from the paper of each older era', () => {
    const older = Object.values(ERA_DEFS).filter((d) => d.id !== 'today');
    expect(older.map((d) => d.id)).toEqual(['ptolemaic', 'mappa', 'blaeu', 'imperial', 'pictorial']);
    for (const def of older) {
      expect(typeof def.tone, def.id).toBe('function');
      const colours = [...Object.keys(LINEAGES).map((id) => [id, lineageColour(id)]), ...COMPUTED.map((c, i) => [`computed ${i}`, c])];
      for (const [id, colour] of colours) {
        const d = deltaE2000(def.tone(colour), def.palette.land);
        expect(d, `${def.id} ${id} ${colour}: ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  /** Least ΔE00 between a fill (at its opacity over the paper) and the sea, per older era: 10 where the sea is
   *  a strong colour (Mappa; Pictorial 11, its inkDeltaE: the blue states also take the full tint, below). The pale hatched seas are near the bare paper (Ptolemaic 10.6, Blaeu
   *  7.1, Imperial 12.1; the hatching and the coast line tell them apart): there a fill must stand off the sea
   *  about as far as the bare land does, and 10 made the ink steps bring neighbours together (era files). */
  const SEA_DELTA_E = { ptolemaic: 8, mappa: 10, blaeu: 7, imperial: 8, pictorial: 11 };
  const ALL_COLOURS = () => [
    ...Object.keys(LINEAGES).map((id) => [id, lineageColour(id)]),
    ...Object.keys(COUNTRIES).filter((k) => countryOf(k).colour).map((k) => [k, countryOf(k).colour]),
    ...COMPUTED.map((c, i) => [`computed ${i}`, c]),
  ];
  /** The colour of a fill as it shows: `fc` at its opacity over the paper of `def`. */
  const shownOn = (def, colour) => {
    const fc = def.tone(colour);
    return mixHex(def.palette.land, fc, def.areaOpacity(fc));
  };

  it('keeps every fill of each older era, at its opacity over the paper, off the sea of that era', () => {
    // A blue state at the common opacity read as sea (France in the Pictorial era, Argentina in the Imperial era).
    for (const def of Object.values(ERA_DEFS).filter((d) => d.id !== 'today')) {
      for (const [id, colour] of ALL_COLOURS()) {
        const d = deltaE2000(shownOn(def, colour), def.palette.sea);
        expect(d, `${def.id} ${id} ${colour} -> ${def.tone(colour)}: ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(SEA_DELTA_E[def.id]);
      }
    }
  });

  it('Pictorial: the blue states read as land, well off the poster sea (ΔE00 ≥ 18 at their opacity)', () => {
    // At 0.85 the French colonial blue (Algeria, Morocco, French West Africa) still read as sea by eye (ΔE 13.5).
    const def = ERA_DEFS.pictorial;
    const blues = [['France', countryOf('France').colour], ['United States', countryOf('United States').colour],
      ...['Algeria (France)', 'Morocco (France)'].map((n) => [n, identityOf({ name: n, ruler: 'France' }).colour])];
    for (const [id, colour] of blues) {
      const d = deltaE2000(shownOn(def, colour), def.palette.sea);
      expect(d, `${id} ${colour} -> ${def.tone(colour)} @ ${def.areaOpacity(def.tone(colour))}: ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(18);
    }
  });

  it('the sea rule changes only the lightness, saturation and opacity, never the hue of a coloured fill', () => {
    for (const def of Object.values(ERA_DEFS).filter((d) => d.id !== 'today')) {
      for (const [id, colour] of ALL_COLOURS()) {
        const before = def.tone.withoutSea(colour);
        const after = def.tone(colour);
        if (after === before || chroma(before) < 15) continue; // hue means little for a grey
        const dh = hueDifference(before, after);
        expect(dh, `${def.id} ${id} ${before} -> ${after}: hue moved ${dh.toFixed(1)}°`).toBeLessThanOrEqual(10);
      }
    }
  });

  /** Touching pairs that the sea rule brings under ΔE00 8, accepted: era and pair -> reason. */
  const SEA_CLOSE = {
    'pictorial French Africa / Gabon': 'they touch in one snapshot only (French Africa beside the new Gabon); both stay blue, Gabon darker',
  };

  it('the sea rule brings no touching pair closer than ΔE00 8 (toned colours), unless it was closer before', () => {
    // The paper tone alone already brings some pairs close; this checks only what the sea rule changes.
    const closer = [];
    for (const def of Object.values(ERA_DEFS).filter((d) => d.id !== 'today')) {
      const seen = new Set();
      for (const [a, b, , fa, fb] of touchingAreas()) {
        const ca = identityOf(fa).colour, cb = identityOf(fb).colour;
        const key = `${a} / ${b}`;
        if (ACCEPTED_CLOSE[key] || SEA_CLOSE[`${def.id} ${key}`] || seen.has(`${ca}${cb}`)) continue;
        seen.add(`${ca}${cb}`);
        const now = deltaE2000(def.tone(ca), def.tone(cb));
        const was = deltaE2000(def.tone.withoutSea(ca), def.tone.withoutSea(cb));
        if (now < 8 && now < was - 0.05) closer.push(`${def.id} ${key}: ${was.toFixed(1)} -> ${now.toFixed(1)}`);
      }
    }
    expect(closer).toEqual([]);
  });
});

/** Evaluates a fill paint expression (the colour, or the opacity as a number) on a feature with `properties`. */
function evaluate(expr, properties, name = 'fill-color') {
  const e = createPropertyExpression(expr, name, latest.paint_fill[name]);
  if (e.result !== 'success') throw new Error(JSON.stringify(e.value));
  const v = e.value.evaluate({ zoom: 5 }, { type: 3, properties });
  // why: a colour value has opaque channels in 0-1
  return name === 'fill-color' ? `#${[v.r, v.g, v.b].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}` : v;
}
const OLDER = ['ptolemaic', 'mappa', 'blaeu', 'imperial', 'pictorial'].map((id) => ERA_DEFS[id]);

describe('identity colours by key (ic)', () => {
  const states = NAMES.map((n) => ({ name: n.name, ruler: n.name })).filter((p) => identityOf(p));

  it('has a sorted, unique, lowercase palette that holds every identity colour of the fixture names', () => {
    const palette = identityPalette();
    expect(palette).toEqual([...new Set(palette)].sort());
    for (const c of palette) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(states.length).toBeGreaterThan(1000);
    for (const p of states) expect(palette, p.name).toContain(identityColourOf(p));
    for (const c of COMPUTED) expect(palette).toContain(c.toLowerCase());
    for (const id of Object.keys(LINEAGES)) expect(palette).toContain(lineageColour(id).toLowerCase());
    for (const k of Object.keys(COUNTRIES)) if (countryOf(k).colour) expect(palette).toContain(countryOf(k).colour.toLowerCase());
  });

  it('hashes the palette to 8 hex digits, the same every time', () => {
    expect(paletteHash()).toMatch(/^[0-9a-f]{8}$/);
    expect(paletteHash()).toBe(paletteHash());
    expect(paletteHash()).toBe(fnv1a(identityPalette().join(',')).toString(16).padStart(8, '0'));
  });

  it('gives identityColourOf a lowercase colour, or null for peoples and unclaimed land', () => {
    expect(identityColourOf({ name: 'Habsburg Monarchy', ruler: 'Habsburg Monarchy' })).toBe('#e6d29a');
    expect(identityColourOf({ name: 'Khoisan', ruler: 'Khoisan' })).toBeNull();
    expect(identityColourOf({ name: null, ruler: null })).toBeNull();
  });

  it('gives the same colours as Plan I paintAreas, in each older era, on 200 fixture areas', () => {
    const sample = states.filter((_, i) => i % 10 === 0).slice(0, 200);
    expect(sample.length).toBeGreaterThanOrEqual(150);
    const marked = markIdentity({ type: 'FeatureCollection', features: sample.map((p) => ({ type: 'Feature', properties: { ...p, k: 'area' }, geometry: null })) });
    for (const def of OLDER) {
      const paint = identityPaint(def);
      for (const f of marked.features) {
        const fc = def.tone(identityOf(f.properties).colour.toLowerCase());
        const where = `${def.id} ${f.properties.name}`;
        expect(evaluate(paint.colour, f.properties), where).toBe(fc);
        expect(evaluate(paint.band, f.properties), where).toBe(mixHex(fc, def.palette.ink, 0.3));
        expect(evaluate(paint.opacity, f.properties, 'fill-opacity'), where).toBe(def.areaOpacity(fc));
      }
    }
  });

  it('keeps the eras apart: Ottoman teal is toned by each era own rule', () => {
    const props = { ic: '#1c7471' };
    const blaeu = evaluate(identityPaint(ERA_DEFS.blaeu).colour, props);
    const imperial = evaluate(identityPaint(ERA_DEFS.imperial).colour, props);
    expect(blaeu).toBe(ERA_DEFS.blaeu.tone('#1c7471'));
    expect(imperial).toBe(ERA_DEFS.imperial.tone('#1c7471'));
    expect(blaeu).not.toBe(imperial);
  });

  it('falls back to the ink and opacity 0 for an unknown key; `has` tests ic; the paint is cached per def', () => {
    const paint = identityPaint(ERA_DEFS.blaeu);
    expect(evaluate(paint.colour, { ic: '#123456' })).toBe(ERA_DEFS.blaeu.palette.ink);
    expect(evaluate(paint.opacity, { ic: '#123456' }, 'fill-opacity')).toBe(0);
    expect(paint.has).toEqual(['has', 'ic']);
    expect(identityPaint(ERA_DEFS.blaeu)).toBe(paint);
  });
});
