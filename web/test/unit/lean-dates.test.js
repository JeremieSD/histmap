// Runs the real year labels, time filter and slider on the values of the Lean model in proofs/Histmap/Dates.lean.
// The proofs are about the model; the first part of this file ties the model to this code.
// The tests with the name "BUG" are known faults that stay open (`it.fails`). Each one shows a false statement on the real
// code, with the counterexample of the named Lean theorem. After a repair, vitest reports the test: remove `.fails` then.
import { readFileSync } from 'node:fs';
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it, vi } from 'vitest';
import { timeFilter } from '../../src/filters.js';
import { SLIDER_MAX, eraPresets, eraTicks, normalizeRange, posOf, presetFor, yearAt } from '../../src/timescale.js';
import { formatYear } from '../../src/years.js';

const v = JSON.parse(readFileSync(new URL('../../../proofs/vectors/dates.json', import.meta.url), 'utf8'));
const NOW = v.current;

function compiled(filter) {
  const f = featureFilter(filter, 'layers[0].filter');
  return (properties) => f.filter({ zoom: 3 }, { type: 1, properties, geometry: [] });
}

/** A reader of a label that does not use `formatYear`: gives the astronomical year. */
function readLabel(text) {
  const bce = /^(\d+) BCE$/.exec(text);
  if (bce) return 1 - Number(bce[1]);
  const ce = /^(\d+)( CE)?$/.exec(text);
  return Number(ce[1]);
}

describe('Lean model agreement', () => {
  it('yearAt gives the year of the model at each position', () => {
    expect(v.yearAt.length).toBe(SLIDER_MAX + 1);
    v.yearAt.forEach((y, p) => expect(yearAt(p, NOW)).toBe(y));
  });

  it('posOf gives the position of the model for each year', () => {
    v.posOf.forEach((p, i) => expect(posOf(v.posOfFrom + i, NOW)).toBe(p));
  });

  it('formatYear gives the label of the model, and a reader gets the same year', () => {
    v.labels.forEach((label, i) => {
      const y = v.labelsFrom + i;
      expect(formatYear(y)).toBe(label);
      expect(readLabel(label)).toBe(y);
    });
  });

  it('timeFilter with real MapLibre gives the result of the evaluator, and no runtime error', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const opt = [undefined, ...v.itemYears];
    let at = 0;
    for (const from of v.winYears) {
      for (const to of v.winYears) {
        for (const undated of [false, true]) {
          const pass = compiled(timeFilter({ from, to, undated }));
          for (const s of opt) {
            for (const e of opt) {
              for (const u of [undefined, 1]) {
                const properties = {};
                if (s !== undefined) properties.s = s;
                if (e !== undefined) properties.e = e;
                if (u !== undefined) properties.u = u;
                expect(pass(properties) ? '1' : '0').toBe(v.filterBits[at]);
                at++;
              }
            }
          }
        }
      }
    }
    expect(at).toBe(v.filterBits.length);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('an unguarded comparison is a runtime error in real MapLibre, as in the model', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(compiled(['all', ['has', 's'], ['>=', ['get', 'e'], 1500]])({ s: 1200 })).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('holds the round trips that the proofs state, on all positions', () => {
    const failed = [];
    for (let p = 0; p <= SLIDER_MAX; p++) {
      const q = posOf(yearAt(p, NOW), NOW);
      expect(Math.abs(q - p)).toBeLessThanOrEqual(1);
      expect(yearAt(q, NOW)).toBe(yearAt(p, NOW));
      if (q !== p) failed.push(p);
    }
    expect(failed).toEqual([853, 859, 866, 872, 878, 884, 891, 897, 903, 909, 916, 922, 928, 934, 941, 947, 953, 959, 966,
      972, 978, 984, 991, 997]);
    for (let y = -2999; y <= NOW; y++) expect(Math.abs(yearAt(posOf(y, NOW), NOW) - y)).toBeLessThanOrEqual(8);
  });

  it('crossed handles give the same window, from all position pairs of a sample', () => {
    for (let a = 0; a <= SLIDER_MAX; a += 37) {
      for (let b = 0; b <= SLIDER_MAX; b += 41) {
        const [lo, hi] = normalizeRange(yearAt(a, NOW), yearAt(b, NOW));
        expect(lo).toBeLessThanOrEqual(hi);
        expect(normalizeRange(yearAt(b, NOW), yearAt(a, NOW))).toEqual([lo, hi]);
      }
    }
  });
});

describe('BUG: false statements on the real code', () => {
  const all = { from: -2999, to: NOW, undated: true };

  it.fails('BUG no_lower_limit_is_false: the button All shows an item of the year -1000001', () => {
    expect(compiled(timeFilter(all))({ s: -1000001, e: -1000001 })).toBe(true);
  });

  it.fails('BUG century21_hidden: the button All shows an item of the 21st century (s = 2050 from the builder)', () => {
    expect(compiled(timeFilter(all))({ s: 2050 })).toBe(true);
  });

  it.fails('BUG tick_500_bce_is_wrong: the tick "500 BCE" has that year', () => {
    const tick = eraTicks(NOW)[0];
    expect(tick.label).toBe('500 BCE');
    expect(formatYear(yearAt(tick.pos, NOW))).toBe(tick.label);
  });

  it.fails('BUG presets_not_reachable: the slider reaches each limit of each button', () => {
    const lost = [];
    for (const { from, to } of eraPresets(NOW)) {
      for (const y of [from, to]) if (yearAt(posOf(y, NOW), NOW) !== y) lost.push(y);
    }
    expect(lost).toEqual([]);
  });
});
