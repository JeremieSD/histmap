import { afterEach, describe, expect, it, vi } from 'vitest';
import { RANGE_CACHE_BYTES, createRangeCache } from '../../src/archive-cache.js';

/** A fetch stub that answers each range request with `length` bytes of the value `offset % 256`. */
function stubFetch() {
  const fetch = vi.fn(async (url, init) => {
    const [, a, b] = init.headers.get('range').match(/bytes=(\d+)-(\d+)/);
    const length = Number(b) - Number(a) + 1;
    return new Response(new Uint8Array(length).fill(Number(a) % 256), { status: 206, headers: { 'Content-Length': String(length) } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('range cache', () => {
  it('keeps at most 64 MB by default', () => {
    expect(RANGE_CACHE_BYTES).toBe(64 * 1024 * 1024);
  });

  it('a second getBytes for the same range does not call fetch', async () => {
    const fetch = stubFetch();
    const cache = createRangeCache();
    const source = cache.source('http://x/a.pmtiles');
    expect(source.getKey()).toBe('http://x/a.pmtiles');
    const first = await source.getBytes(100, 10);
    const second = await source.getBytes(100, 10);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(Array.from(new Uint8Array(second.data))).toEqual(Array.from(new Uint8Array(first.data)));
    // Another range, or the same range of another archive, is fetched.
    await source.getBytes(100, 11);
    await cache.source('http://x/b.pmtiles').getBytes(100, 10);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('shares one fetch between readers of a range that loads now', async () => {
    const fetch = stubFetch();
    const source = createRangeCache().source('http://x/a.pmtiles');
    await Promise.all([source.getBytes(0, 16384), source.getBytes(0, 16384)]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gives a copy: a reader that detaches its buffer does not empty the cache', async () => {
    stubFetch();
    const source = createRangeCache().source('http://x/a.pmtiles');
    const first = await source.getBytes(7, 4);
    structuredClone(first.data, { transfer: [first.data] }); // detaches it
    expect(Array.from(new Uint8Array((await source.getBytes(7, 4)).data))).toEqual([7, 7, 7, 7]);
  });

  it('drops the least recently used ranges over the byte limit', async () => {
    const fetch = stubFetch();
    const cache = createRangeCache(100);
    const source = cache.source('http://x/a.pmtiles');
    await source.getBytes(0, 40); // a
    await source.getBytes(40, 40); // b
    await source.getBytes(0, 40); // a again: b is now the least recently used
    await source.getBytes(80, 40); // c: 120 bytes, b goes
    expect(cache.bytes).toBe(80);
    expect(fetch).toHaveBeenCalledTimes(3);
    await source.getBytes(0, 40);
    await source.getBytes(80, 40);
    expect(fetch).toHaveBeenCalledTimes(3);
    await source.getBytes(40, 40);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('does not keep a failed fetch', async () => {
    let fail = true;
    const inner = { getBytes: vi.fn(async () => { if (fail) throw new Error('down'); return { data: new ArrayBuffer(4) }; }) };
    const source = createRangeCache().source('http://x/a.pmtiles', inner);
    await expect(source.getBytes(0, 4)).rejects.toThrow('down');
    fail = false;
    expect((await source.getBytes(0, 4)).data.byteLength).toBe(4);
    expect(inner.getBytes).toHaveBeenCalledTimes(2);
  });

  it('an aborted reader gets an abort error; the range is still kept', async () => {
    const fetch = stubFetch();
    const source = createRangeCache().source('http://x/a.pmtiles');
    const abort = new AbortController();
    const p = source.getBytes(0, 8, abort.signal);
    abort.abort();
    await expect(p).rejects.toThrow();
    await source.getBytes(0, 8);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
