import { describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { PMTiles, findTile, zxyToTileId } from 'pmtiles';
import { createRangeCache } from '../../src/archive-cache.js';
import {
  ENTRY_BYTES, PREFETCH_IN_FLIGHT, PREFETCH_MAX_BYTES, createPrefetcher, viewTileZoom, viewTiles,
} from '../../src/border-prefetch.js';
import { writePmtiles } from '../../scripts/borders/pmtiles-writer.mjs';

/** A source on the bytes of an archive; `calls` gets each [offset, length] read. */
function memorySource(bytes, calls = []) {
  return {
    getKey: () => 'mem',
    getBytes: async (offset, length) => {
      calls.push([offset, length]);
      return { data: bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length) };
    },
  };
}

/** A source whose reads wait until `release()`; gives the most reads in flight at once. */
function slowSource() {
  let now = 0;
  const state = { most: 0, calls: 0, waiting: [] };
  state.release = () => state.waiting.splice(0).forEach((r) => r());
  state.source = {
    getKey: () => 'slow',
    getBytes: async (offset, length) => {
      state.calls++;
      state.most = Math.max(state.most, ++now);
      await new Promise((r) => state.waiting.push(r));
      now--;
      return { data: new ArrayBuffer(length) };
    },
  };
  return state;
}

/** Lets pending promise callbacks run. */
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('prefetch values', () => {
  it('keeps the values of the plan', () => {
    expect(PREFETCH_IN_FLIGHT).toBe(3);
    expect(PREFETCH_MAX_BYTES).toBe(8 * 1024 * 1024);
    expect(ENTRY_BYTES).toBe(16384);
  });
});

describe('view tiles', () => {
  it('the tile zoom is the floor of the map zoom for 512 px tiles, capped at the archive max zoom', () => {
    expect(viewTileZoom(1.7, 8)).toBe(1);
    expect(viewTileZoom(4.99, 8)).toBe(4);
    expect(viewTileZoom(11.2, 8)).toBe(8);
    expect(viewTileZoom(-0.5, 8)).toBe(0);
    expect(viewTileZoom(3.2, 8, 256)).toBe(4); // 256 px tiles: one zoom more
  });

  it('gives the tiles that cover the bounds', () => {
    expect(viewTiles([-180, -85, 180, 85], 1)).toEqual([[1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]]);
    expect(viewTiles([-180, -90, 180, 90], 0)).toEqual([[0, 0, 0]]);
    // The north-east quarter of the world at zoom 2.
    expect(viewTiles([1, 1, 179, 84], 2)).toEqual([[2, 2, 0], [2, 2, 1], [2, 3, 0], [2, 3, 1]]);
  });

  it('wraps across the antimeridian and never repeats a tile', () => {
    expect(viewTiles([170, 1, -170, 10], 2)).toEqual([[2, 3, 1], [2, 0, 1]]);
    expect(viewTiles([-540, -10, 540, 10], 1)).toEqual([[1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]]);
  });
});

describe('raw prefetch', () => {
  it('fills the range cache: a later getBytes of the range makes no fetch', async () => {
    const calls = [];
    const inner = memorySource(new Uint8Array(1000).fill(9), calls);
    const cache = createRangeCache();
    await cache.prefetch('http://x/a.pmtiles', 100, 10, inner);
    expect(cache.has('http://x/a.pmtiles', 100, 10)).toBe(true);
    const got = await cache.source('http://x/a.pmtiles', inner).getBytes(100, 10);
    expect(calls).toEqual([[100, 10]]);
    expect(Array.from(new Uint8Array(got.data))).toEqual(new Array(10).fill(9));
  });

  it('a read of a range that the prefetch loads now shares that fetch', async () => {
    const slow = slowSource();
    const cache = createRangeCache();
    const pre = cache.prefetch('http://x/a.pmtiles', 0, 8, slow.source);
    expect(cache.has('http://x/a.pmtiles', 0, 8)).toBe(true); // a loading range counts
    const read = cache.source('http://x/a.pmtiles', slow.source).getBytes(0, 8);
    await flush();
    slow.release();
    await Promise.all([pre, read]);
    expect(slow.calls).toBe(1);
  });

  it('runs at most 3 requests at once', async () => {
    const slow = slowSource();
    const cache = createRangeCache();
    const prefetch = createPrefetcher(cache, { inner: () => slow.source });
    const all = Promise.all(Array.from({ length: 10 }, (_, i) => prefetch.range('http://x/a.pmtiles', i * 100, 100)));
    for (let i = 0; i < 10; i++) {
      await flush();
      slow.release();
    }
    await all;
    expect(slow.calls).toBe(10);
    expect(slow.most).toBe(3);
  });

  it('stops the chain at the byte cap', async () => {
    const calls = [];
    const inner = memorySource(new Uint8Array(10000), calls);
    const prefetch = createPrefetcher(createRangeCache(), { inner: () => inner, maxBytes: 250 });
    expect(await prefetch.range('http://x/a.pmtiles', 0, 100)).toBe(true);
    expect(await prefetch.range('http://x/a.pmtiles', 100, 100)).toBe(true);
    expect(await prefetch.range('http://x/a.pmtiles', 200, 100)).toBe(false); // 300 > 250
    expect(await prefetch.range('http://x/a.pmtiles', 300, 10)).toBe(false); // the chain has stopped
    expect(prefetch.stopped).toBe(true);
    expect(prefetch.bytes).toBe(200);
    expect(calls).toEqual([[0, 100], [100, 100]]);
  });

  it('a range over the cap is refused, but the ranges admitted before it still load', async () => {
    const slow = slowSource();
    const prefetch = createPrefetcher(createRangeCache(), { inner: () => slow.source, limit: 1, maxBytes: 250 });
    const a = prefetch.range('http://x/a.pmtiles', 0, 100);
    const b = prefetch.range('http://x/a.pmtiles', 100, 100); // admitted, waits for a place
    expect(await prefetch.range('http://x/a.pmtiles', 200, 100)).toBe(false); // over the cap
    for (let i = 0; i < 4; i++) {
      await flush();
      slow.release();
    }
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(slow.calls).toBe(2);
    expect(prefetch.stopped).toBe(true);
  });

  it('a range in the cache costs no request and no bytes', async () => {
    const calls = [];
    const inner = memorySource(new Uint8Array(1000), calls);
    const cache = createRangeCache();
    await cache.source('http://x/a.pmtiles', inner).getBytes(0, 100);
    const prefetch = createPrefetcher(cache, { inner: () => inner });
    expect(await prefetch.range('http://x/a.pmtiles', 0, 100)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(prefetch.bytes).toBe(0);
  });

  it('stops when the chain is no longer live', async () => {
    const calls = [];
    const inner = memorySource(new Uint8Array(1000), calls);
    let live = true;
    const prefetch = createPrefetcher(createRangeCache(), { inner: () => inner, live: async () => live });
    expect(await prefetch.range('http://x/a.pmtiles', 0, 10)).toBe(true);
    live = false;
    expect(await prefetch.range('http://x/a.pmtiles', 10, 10)).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('a failed request stops the chain quietly', async () => {
    const inner = { getKey: () => 'x', getBytes: vi.fn(async () => { throw new Error('down'); }) };
    const prefetch = createPrefetcher(createRangeCache(), { inner: () => inner });
    expect(await prefetch.range('http://x/a.pmtiles', 0, 10)).toBe(false);
    expect(await prefetch.range('http://x/a.pmtiles', 10, 10)).toBe(false);
    expect(inner.getBytes).toHaveBeenCalledTimes(1);
  });

  it('loads the raw tiles of the view (through the leaf directories); getZxy then reads only from the cache', async () => {
    // why: random bytes of varied size, so the directory needs leaves for zoom 8
    const tiles = [];
    for (let z = 0; z <= 2; z++) {
      for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) tiles.push({ z, x, y, data: gzipSync(randomBytes(1 + ((x * 31 + y * 7 + z) % 150))) });
    }
    for (let i = 0; i < 20000; i++) {
      tiles.push({ z: 8, x: i % 256, y: Math.floor(i / 256), data: gzipSync(randomBytes(1 + (i % 97) + Math.floor(Math.random() * 200))) });
    }
    const bytes = writePmtiles(tiles, { minZoom: 0, maxZoom: 8, bounds: [-180, -85, 180, 85], metadata: {} });
    const calls = [];
    const inner = memorySource(bytes, calls);
    const url = 'http://x/big.pmtiles';
    const cache = createRangeCache();
    const archive = new PMTiles(cache.source(url, inner));
    const h = await archive.getHeader();
    expect(h.leafDirectoryLength).toBeGreaterThan(0);
    const prefetch = createPrefetcher(cache, { inner: () => inner });
    const view = [...viewTiles([-180, -85, 180, 85], 2), [8, 3, 4], [8, 200, 70], [8, 5, 255]]; // the last is not in the archive
    await (await prefetch.tiles(archive, url, view)).done;
    // The cache keeps the tile ranges raw: still gzip (1f 8b), not decompressed.
    const root = await archive.cache.getDirectory(archive.source, h.rootDirectoryOffset, h.rootDirectoryLength, h);
    for (const [z, x, y] of viewTiles([-180, -85, 180, 85], 2)) {
      const e = findTile(root, zxyToTileId(z, x, y));
      const raw = new Uint8Array((await cache.source(url, inner).getBytes(h.tileDataOffset + e.offset, e.length)).data);
      expect([raw[0], raw[1]]).toEqual([0x1f, 0x8b]);
    }
    const before = calls.length;
    for (const [z, x, y] of view) await archive.getZxy(z, x, y);
    expect(calls.length).toBe(before);
    expect(prefetch.bytes).toBeGreaterThan(0);
  });
});

describe('other loads in the chain (glyphs, GeoJSON files)', () => {
  it('a task runs in a place of the chain and its bytes count against the cap', async () => {
    const calls = [];
    const prefetch = createPrefetcher(createRangeCache(), { maxBytes: 250 });
    expect(await prefetch.task(() => false, async () => { calls.push('a'); return 200; })).toBe(true);
    expect(prefetch.bytes).toBe(200);
    expect(await prefetch.task(() => false, async () => { calls.push('b'); return 100; })).toBe(true); // 200 < 250: admitted
    expect(await prefetch.task(() => false, async () => { calls.push('c'); return 1; })).toBe(false); // 300: the cap
    expect(prefetch.stopped).toBe(true);
    expect(calls).toEqual(['a', 'b']);
  });

  it('tasks queued at once stop at the cap: one in flight past it at most, the rest do not run', async () => {
    const ran = [];
    const prefetch = createPrefetcher(createRangeCache(), { limit: 1, maxBytes: 250 });
    // why: queued in one go, as queueStyleFiles queues the glyphs of an era; each is checked again in its place
    const all = [1, 2, 3, 4, 5].map((n) => prefetch.task(() => false, async () => { ran.push(n); return 100; }));
    expect(await Promise.all(all)).toEqual([true, true, true, false, false]);
    expect(ran).toEqual([1, 2, 3]); // 300 >= 250 after the third
    expect(prefetch.bytes).toBe(300);
    expect(prefetch.stopped).toBe(true);
  });

  it('a task that is done costs nothing; tasks and ranges share the places, first in first out', async () => {
    const slow = slowSource();
    const prefetch = createPrefetcher(createRangeCache(), { inner: () => slow.source, limit: 1 });
    const order = [];
    expect(await prefetch.task(() => true, async () => { order.push('done'); return 5; })).toBe(true);
    const r = prefetch.range('http://x/a.pmtiles', 0, 10).then(() => order.push('range'));
    const t = prefetch.task(() => false, async () => { order.push('task'); return 5; });
    for (let i = 0; i < 4; i++) {
      await flush();
      slow.release();
    }
    await Promise.all([r, t]);
    expect(order).toEqual(['range', 'task']);
    expect(slow.most).toBe(1);
  });

  it('a task does not run when the chain is no longer live; a failed task stops the chain', async () => {
    let live = false;
    const run = vi.fn(async () => 1);
    const prefetch = createPrefetcher(createRangeCache(), { live: async () => live });
    expect(await prefetch.task(() => false, run)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    live = true;
    const other = createPrefetcher(createRangeCache(), { live: async () => live });
    expect(await other.task(() => false, async () => { throw new Error('down'); })).toBe(false);
    expect(await other.task(() => false, run)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
