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
  const index = Y.map((year) => ({
    year, lines: `${year}.lines.json`, areas: `${year}.areas.json`,
    linesTiles: `tiles/${year}.lines.pmtiles`, areasTiles: `tiles/${year}.areas.pmtiles`,
  }));
  function setup(openArchive = vi.fn(async () => ({}))) {
    const fetchJson = vi.fn(async () => index);
    return { fetchJson, openArchive, store: createBorderStore(fetchJson, 'http://x/data/', openArchive) };
  }

  it('lists the years from the index', async () => {
    const { store, fetchJson } = setup();
    expect(await store.years()).toEqual(Y);
    expect(fetchJson).toHaveBeenCalledWith('http://x/data/borders/index.json');
  });

  it('gives the pmtiles URL of the lines and the areas archive after it opens', async () => {
    const { store, openArchive } = setup();
    expect(await store.archive(1650, 'areas')).toBe('pmtiles://http://x/data/borders/tiles/1650.areas.pmtiles');
    expect(await store.archive(1650, 'lines')).toBe('pmtiles://http://x/data/borders/tiles/1650.lines.pmtiles');
    expect(openArchive.mock.calls).toEqual([
      ['http://x/data/borders/tiles/1650.areas.pmtiles'],
      ['http://x/data/borders/tiles/1650.lines.pmtiles'],
    ]);
  });

  it('gives the URL of an archive without opening it (for the prefetch)', async () => {
    const { store, openArchive } = setup();
    expect(await store.url(1650, 'areas')).toBe('http://x/data/borders/tiles/1650.areas.pmtiles');
    expect(await store.url(1650, 'lines')).toBe('http://x/data/borders/tiles/1650.lines.pmtiles');
    await expect(store.url(1651, 'lines')).rejects.toThrow(/1651/);
    expect(openArchive).not.toHaveBeenCalled();
  });

  it('shares one open for repeated and concurrent calls of the same archive', async () => {
    const { store, openArchive } = setup();
    const [a, b] = await Promise.all([store.archive(1650, 'lines'), store.archive(1650, 'lines')]);
    await store.archive(1650, 'lines');
    expect(a).toBe(b);
    expect(openArchive).toHaveBeenCalledTimes(1);
  });

  it('waits for the open: the URL is not given before the archive opens', async () => {
    let open;
    const { store } = setup(vi.fn(() => new Promise((r) => { open = r; })));
    let url = null;
    const p = store.archive(1500, 'lines').then((u) => { url = u; });
    await new Promise((r) => setTimeout(r, 0));
    expect(url).toBeNull();
    open({});
    await p;
    expect(url).toBe('pmtiles://http://x/data/borders/tiles/1500.lines.pmtiles');
  });

  it('rejects an unknown part and an unknown year', async () => {
    const { store } = setup();
    await expect(store.archive(1650, 'fills')).rejects.toThrow(/part/);
    await expect(store.archive(1651, 'lines')).rejects.toThrow(/1651/);
  });

  it('opens again an archive past the cache size (least recently used first)', async () => {
    const fetchJson = vi.fn(async () => Array.from({ length: 7 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` })));
    const openArchive = vi.fn(async () => ({}));
    const store = createBorderStore(fetchJson, '', openArchive, 6);
    for (let i = 0; i < 7; i++) await store.archive(i, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(7);
    await store.archive(0, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(8);
    await store.archive(6, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(8);
  });

  it('keeps 32 open archives by default (an era cycle uses about 17)', async () => {
    const fetchJson = vi.fn(async () => Array.from({ length: 33 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` })));
    const openArchive = vi.fn(async () => ({}));
    const store = createBorderStore(fetchJson, '', openArchive);
    for (let i = 0; i < 32; i++) await store.archive(i, 'lines');
    await store.archive(0, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(32);
    await store.archive(32, 'lines'); // the 33rd: 1 is now the least recently used and goes
    await store.archive(0, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(33);
    await store.archive(1, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(34);
  });

  it('tells onEvict the URL of each archive that leaves the cache (after its open)', async () => {
    const fetchJson = vi.fn(async () => Array.from({ length: 4 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` })));
    const onEvict = vi.fn();
    const store = createBorderStore(fetchJson, '', async () => ({}), 2, { onEvict });
    for (let i = 0; i < 3; i++) await store.archive(i, 'lines');
    await new Promise((r) => setTimeout(r, 0));
    expect(onEvict.mock.calls).toEqual([['borders/tiles/0.lines.pmtiles']]);
    await store.archive(1, 'lines'); // 2 is now the least recently used
    await store.archive(3, 'lines');
    await new Promise((r) => setTimeout(r, 0));
    expect(onEvict.mock.calls).toEqual([['borders/tiles/0.lines.pmtiles'], ['borders/tiles/2.lines.pmtiles']]);
  });

  it('does not evict an archive that is in use (the shown or parked borders): the next one goes', async () => {
    const fetchJson = vi.fn(async () => Array.from({ length: 4 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` })));
    const onEvict = vi.fn();
    const shown = new Set(['borders/tiles/0.lines.pmtiles']);
    const openArchive = vi.fn(async () => ({}));
    const store = createBorderStore(fetchJson, '', openArchive, 2, { onEvict, inUse: (url) => shown.has(url) });
    for (let i = 0; i < 3; i++) await store.archive(i, 'lines');
    await new Promise((r) => setTimeout(r, 0));
    expect(onEvict.mock.calls).toEqual([['borders/tiles/1.lines.pmtiles']]);
    await store.archive(0, 'lines');
    expect(openArchive).toHaveBeenCalledTimes(3); // 0 stayed open
    shown.clear(); // 0 shows no more: it goes at the next open past the size
    shown.add('borders/tiles/2.lines.pmtiles');
    await store.archive(3, 'lines');
    await new Promise((r) => setTimeout(r, 0));
    expect(onEvict.mock.calls.slice(1)).toEqual([['borders/tiles/0.lines.pmtiles']]);
  });

  it('does not evict an archive that opens again before its first open ends', async () => {
    const fetchJson = vi.fn(async () => Array.from({ length: 2 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` })));
    const onEvict = vi.fn();
    const ends = [];
    const openArchive = vi.fn(() => new Promise((r) => ends.push(r)));
    const store = createBorderStore(fetchJson, '', openArchive, 1, { onEvict });
    const a = store.archive(0, 'lines');
    await new Promise((r) => setTimeout(r, 0));
    const b = store.archive(1, 'lines'); // 0 leaves the cache while it opens
    await new Promise((r) => setTimeout(r, 0));
    const c = store.archive(0, 'lines'); // and comes back (1 leaves)
    await new Promise((r) => setTimeout(r, 0));
    for (const end of ends) end({});
    await Promise.all([a, b, c]);
    await new Promise((r) => setTimeout(r, 0));
    expect(onEvict.mock.calls).toEqual([['borders/tiles/1.lines.pmtiles']]);
  });

  it('does not keep a failed open: the next call tries again', async () => {
    let fail = true;
    const openArchive = vi.fn(async () => {
      if (fail) throw new Error('boom');
      return {};
    });
    const { store } = setup(openArchive);
    await expect(store.archive(1650, 'lines')).rejects.toThrow('boom');
    fail = false;
    expect(await store.archive(1650, 'lines')).toBe('pmtiles://http://x/data/borders/tiles/1650.lines.pmtiles');
    expect(openArchive).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed index load', async () => {
    let fail = true;
    const fetchJson = vi.fn(async () => {
      if (fail) throw new Error('down');
      return index;
    });
    const store = createBorderStore(fetchJson, '', async () => ({}));
    await expect(store.years()).rejects.toThrow('down');
    fail = false;
    expect(await store.years()).toEqual(Y);
  });

  it('has no GeoJSON load any more', () => {
    expect(setup().store.load).toBeUndefined();
  });
});
