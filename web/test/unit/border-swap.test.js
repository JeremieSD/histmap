import { diff } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { canonicalId, isBorderSource, keepBorders, slotsOf } from '../../src/border-swap.js';
import { EMPTY_TILES, borderSource } from '../../src/era-styles/build.js';
import { eraStyleFor } from '../../src/era-styles/index.js';

const CTX = { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' };
const L = (id, source) => ({ id, type: 'line', ...(source ? { source } : {}) });

/** Applies `moves` and removes `retire`, as main.js does at the swap. */
function swap(ids, moves, retire) {
  const order = [...ids];
  for (const [id, before] of moves) {
    order.splice(order.indexOf(id), 1);
    order.splice(before === undefined ? order.length : order.indexOf(before), 0, id);
  }
  return order.filter((id) => !retire.layers.includes(id));
}

describe('border swap', () => {
  it('names', () => {
    expect(canonicalId('country-names~12')).toBe('country-names');
    expect(canonicalId('borders-end')).toBe('borders-end');
    expect(isBorderSource('borders-areas~3')).toBe(true);
    expect(isBorderSource('cities')).toBe(false);
    expect(isBorderSource(undefined)).toBe(false);
  });

  it('slotsOf gives the border sources and their layers of a built style', () => {
    const slots = slotsOf(eraStyleFor(1650, CTX));
    expect(Object.keys(slots)).toEqual(['start', 'end', 'areas']);
    // The province layers are on borders-end too, so that the swap moves them with the borders; the names lie on top of the style.
    expect(slots.end).toEqual({
      sid: 'borders-end', parked: false, url: null,
      layers: ['historical-province-lines', 'historical-province-dots', 'borders-end', 'country-names', 'historical-province-names'],
    });
    expect(slots.areas.layers).toEqual(['fills', 'blaeu-wash']);
    expect(slotsOf(eraStyleFor(1200, CTX)).end.layers).toEqual([
      'historical-province-lines', 'historical-province-dots', 'borders-end', 'mappa-border-rule', 'country-names', 'historical-province-names',
    ]);
  });

  it('keepBorders parks the new borders at the bottom and keeps the shown ones in place', () => {
    const src = (tiles) => borderSource(tiles);
    const prev = {
      sources: { 'borders-end': src('pmtiles://a/{z}/{x}/{y}'), 'borders-areas~4': src('pmtiles://b/{z}/{x}/{y}'), 'borders-start': src(EMPTY_TILES) },
      layers: [L('background'), L('sea', 'sea'), L('fills~4', 'borders-areas~4'), L('rivers'), L('borders-start', 'borders-start'),
        L('borders-end', 'borders-end'), L('sea-cover'), L('country-names', 'borders-end'), L('old-ornament'), L('drawings')],
    };
    const next = {
      sources: { 'borders-start': src(EMPTY_TILES), 'borders-end': src(EMPTY_TILES), 'borders-areas': src(EMPTY_TILES), sea: {} },
      layers: [L('background'), L('sea', 'sea'), L('fills', 'borders-areas'), L('rivers'), L('borders-start', 'borders-start'),
        L('borders-end', 'borders-end'), L('sea-cover'), L('country-names', 'borders-end'), L('drawings')],
    };
    const keep = ['fills~4', 'borders-end', 'country-names'];
    const plan = keepBorders(prev, next, keep, 7);
    const ids = plan.style.layers.map((l) => l.id);
    expect(ids).toEqual(['fills~7', 'borders-start~7', 'borders-end~7', 'country-names~7', 'background', 'sea', 'fills~4', 'rivers',
      'borders-end', 'sea-cover', 'country-names', 'drawings']);
    expect(plan.style.layers.find((l) => l.id === 'country-names~7').source).toBe('borders-end~7');
    // The kept layers are the objects of the style on the map, so the diff keeps them and their tiles.
    expect(plan.style.layers.find((l) => l.id === 'borders-end')).toBe(prev.layers.find((l) => l.id === 'borders-end'));
    expect(Object.keys(plan.style.sources).sort()).toEqual(['borders-areas~4', 'borders-areas~7', 'borders-end', 'borders-end~7', 'borders-start~7', 'sea']);
    expect(plan.style.sources['borders-end']).toBe(prev.sources['borders-end']);
    expect(plan.slots).toEqual({
      start: { sid: 'borders-start~7', layers: ['borders-start~7'], parked: true, url: null },
      end: { sid: 'borders-end~7', layers: ['borders-end~7', 'country-names~7'], parked: true, url: null },
      areas: { sid: 'borders-areas~7', layers: ['fills~7'], parked: true, url: null },
    });
    expect(plan.retire).toEqual({ layers: keep, sources: ['borders-areas~4', 'borders-end'] });
    // The moves put the new layers where `next` has them; the kept ones then go.
    expect(swap(ids, plan.moves, plan.retire)).toEqual(['background', 'sea', 'fills~7', 'rivers', 'borders-start~7', 'borders-end~7', 'sea-cover',
      'country-names~7', 'drawings']);
  });

  it('keepBorders on real era styles: every new border layer ends in its place', () => {
    for (const [from, to] of [[1650, 1850], [1850, 1650], [1650, 1950], [2020, 1200], [1200, 100], [100, 1200], [1950, 2020], [2020, 1950]]) {
      const prev = eraStyleFor(from, CTX);
      const next = eraStyleFor(to, CTX);
      const keep = prev.layers.filter((l) => isBorderSource(l.source)).map((l) => l.id);
      const plan = keepBorders(prev, next, keep, 3);
      const after = swap(plan.style.layers.map((l) => l.id), plan.moves, plan.retire);
      expect(after.map(canonicalId), `${from} -> ${to}`).toEqual(next.layers.map((l) => l.id));
      // The style diff keeps the shown layers and their sources (no remove and add again: that reloads the tiles).
      const ops = diff(prev, plan.style);
      expect(ops.filter((o) => keep.includes(o.args[0]) || keep.includes(o.args[0]?.id)), `${from} -> ${to}`).toEqual([]);
      expect(ops.filter((o) => o.command === 'removeSource' && plan.retire.sources.includes(o.args[0]))).toEqual([]);
      // Before the swap, the kept layers show above the background and the new ones wait below it.
      const ids = plan.style.layers.map((l) => l.id);
      for (const id of keep) expect(ids.indexOf(id)).toBeGreaterThan(ids.indexOf('background'));
      for (const slot of Object.values(plan.slots)) for (const id of slot.layers) expect(ids.indexOf(id)).toBeLessThan(ids.indexOf('background'));
    }
  });
});

describe('border swap, a second era change before the swap', () => {
  it('keeps the same old layers again, with no remove and add', () => {
    for (const [a, b, c] of [[1650, 1950, 1650], [1650, 1950, 1850], [2020, 1200, 100]]) {
      const first = eraStyleFor(a, CTX);
      const keep = first.layers.filter((l) => isBorderSource(l.source)).map((l) => l.id);
      const plan1 = keepBorders(first, eraStyleFor(b, CTX), keep, 1);
      const plan2 = keepBorders(plan1.style, eraStyleFor(c, CTX), plan1.retire.layers, 2);
      const ops = diff(plan1.style, plan2.style);
      expect(ops.filter((o) => keep.includes(o.args[0]) || keep.includes(o.args[0]?.id)), `${a} -> ${b} -> ${c}`).toEqual([]);
      // The parked layers of the first plan go; those of the second wait below the background.
      const ids = plan2.style.layers.map((l) => l.id);
      expect(ids.filter((id) => id.endsWith('~1'))).toEqual([]);
      expect(ids.indexOf('background')).toBe(Object.values(plan2.slots).reduce((n, s) => n + s.layers.length, 0));
    }
  });
});
