import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MIN_NEIGHBOUR_DELTA_E, countryOf, deltaE2000 } from '../../src/era-styles/countries.js';
import {
  ACCEPTED_CLOSE,
  COMPUTED,
  LINEAGES,
  NAME_LINEAGE,
  RULER_LINEAGE,
  computedColour,
  fnv1a,
  identityOf,
  identitySourceOf,
  isPeople,
  isPeopleArea,
} from '../../src/era-styles/identity.js';
import { NOT_PEOPLES, PEOPLES, PEOPLE_PATTERN } from '../../src/era-styles/peoples.js';
import { touchingByKey } from '../../scripts/colours/repair.mjs';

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
    expect(identityOf({ name: 'Kingdom of France', ruler: 'Kingdom of Spain' })).toEqual({ colour: countryOf('Kingdom of Spain').colour, lineage: null });
    expect(identityOf({ name: 'Malawi', ruler: 'United Kingdom' })).toEqual({ colour: countryOf('United Kingdom').colour, lineage: null });
    expect(identityOf({ name: 'Gabon', ruler: 'Gabon' }).colour).toBe(countryOf('Gabon').colour);
    expect(identityOf({ name: 'Gabon', ruler: 'Mujahideen' }).colour).toBe(countryOf('Gabon').colour); // disputed ruler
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
    expect(identityOf({ name: 'Slavs', ruler: 'Eastern Roman Empire' }).colour).toBe(computedColour('Eastern Roman Empire'));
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
