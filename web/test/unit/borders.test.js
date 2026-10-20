import { describe, expect, it, vi } from 'vitest';
import { bordersFor, createBorderStore, snapshotFor } from '../../src/borders.js';

const Y = [-2999, -499, 1500, 1650, 1783, 2010];

describe('snapshots', () => {
  it('picks the latest snapshot at or before the year', () => {
    expect(snapshotFor(Y, -5000)).toBe(-2999);
    expect(snapshotFor(Y, 1650)).toBe(1650);
    expect(snapshotFor(Y, 1700)).toBe(1650);
    expect(snapshotFor(Y, 2026)).toBe(2010);
  });

  it('gives start and end for a range, start null when equal', () => {
    expect(bordersFor(Y, 1650, 1790)).toEqual({ start: 1650, end: 1783 });
    expect(bordersFor(Y, 1660, 1700)).toEqual({ start: null, end: 1650 });
    expect(bordersFor(Y, -2999, -2500)).toEqual({ start: null, end: -2999 });
  });
});

describe('border store', () => {
  const index = Y.map((year) => ({ year, lines: `b${year}.lines.json`, areas: `b${year}.areas.json` }));
  function setup() {
    const fetchJson = vi.fn(async (path) => (path.endsWith('index.json') ? index : { path }));
    return { fetchJson, store: createBorderStore(fetchJson, 'data/') };
  }
  const fileCalls = (f) => f.mock.calls.filter(([p]) => !p.endsWith('index.json')).length;

  it('lists the years from the index', async () => {
    const { store, fetchJson } = setup();
    expect(await store.years()).toEqual(Y);
    expect(fetchJson).toHaveBeenCalledWith('data/borders/index.json');
  });

  it('shares one fetch for repeated and concurrent loads', async () => {
    const { store, fetchJson } = setup();
    const [a, b] = await Promise.all([store.load(1650, 'lines'), store.load(1650, 'lines')]);
    await store.load(1650, 'lines');
    expect(a).toBe(b);
    expect(a).toEqual({ path: 'data/borders/b1650.lines.json' });
    expect(fileCalls(fetchJson)).toBe(1);
  });

  it('loads the lines file and the areas file of a snapshot as separate files', async () => {
    const { store, fetchJson } = setup();
    expect(await store.load(1650, 'areas')).toEqual({ path: 'data/borders/b1650.areas.json' });
    expect(await store.load(1650, 'lines')).toEqual({ path: 'data/borders/b1650.lines.json' });
    expect(fileCalls(fetchJson)).toBe(2);
  });

  it('rejects an unknown part', async () => {
    const { store } = setup();
    await expect(store.load(1650, 'fills')).rejects.toThrow(/part/);
  });

  it('evicts the least recently used file past the cache size', async () => {
    const fetchJson = vi.fn(async (path) => (path.endsWith('index.json') ? Array.from({ length: 7 }, (_, i) => ({ year: i, lines: `f${i}.lines.json`, areas: `f${i}.areas.json` })) : { path }));
    const store = createBorderStore(fetchJson, '', 6);
    for (let i = 0; i < 7; i++) await store.load(i, 'lines');
    expect(fileCalls(fetchJson)).toBe(7);
    await store.load(0, 'lines');
    expect(fileCalls(fetchJson)).toBe(8);
    await store.load(6, 'lines');
    expect(fileCalls(fetchJson)).toBe(8);
  });

  it('does not cache a rejected fetch', async () => {
    let fail = true;
    const fetchJson = vi.fn(async (path) => {
      if (path.endsWith('index.json')) return index;
      if (fail) throw new Error('boom');
      return { path };
    });
    const store = createBorderStore(fetchJson, '');
    await expect(store.load(1650, 'lines')).rejects.toThrow('boom');
    fail = false;
    expect(await store.load(1650, 'lines')).toEqual({ path: 'borders/b1650.lines.json' });
    expect(fileCalls(fetchJson)).toBe(2);
  });
});
