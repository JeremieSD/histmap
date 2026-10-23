// The in-memory cache of the glyph PBFs and GeoJSON files that MapLibre loads again at each era change (Plan K task 8).
import { describe, expect, it } from 'vitest';
import { CACHE_PROTOCOL, createRequestCache } from '../../src/request-cache.js';

const GLYPHS = 'http://host/fonts/';

/** A fetch that counts its calls per URL; `status` gives the HTTP status of a URL (200 by default). */
function countingFetch(status = () => 200) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    const body = new TextEncoder().encode(JSON.stringify({ url })).buffer;
    return { ok: status(url) === 200, status: status(url), arrayBuffer: async () => body };
  };
  return { calls, fetchFn };
}

describe('request cache', () => {
  it('sends the glyphs of the page and the kept GeoJSON files through its protocol; other requests stay as they are', () => {
    const cache = createRequestCache({ glyphBase: GLYPHS, fetchFn: async () => null });
    cache.keepSources(['http://host/assets/old-water.json']);
    expect(cache.transform(`${GLYPHS}Cinzel Regular/0-255.pbf`, 'Glyphs')).toEqual({ url: `${CACHE_PROTOCOL}://${GLYPHS}Cinzel Regular/0-255.pbf` });
    expect(cache.transform('http://host/assets/old-water.json', 'Source')).toEqual({ url: `${CACHE_PROTOCOL}://http://host/assets/old-water.json` });
    expect(cache.transform('https://tiles.openfreemap.org/fonts/Noto Sans Italic/0-255.pbf', 'Glyphs')).toBeUndefined();
    expect(cache.transform('http://host/data/provinces-lines.json', 'Source')).toBeUndefined();
    expect(cache.transform('pmtiles://http://host/a.pmtiles/1/0/0', 'Tile')).toBeUndefined();
  });

  it('loads a file once: a prefetch and the later MapLibre requests share it', async () => {
    const { calls, fetchFn } = countingFetch();
    const cache = createRequestCache({ glyphBase: GLYPHS, fetchFn });
    const url = `${GLYPHS}Cinzel Regular/0-255.pbf`;
    expect(cache.has(url)).toBe(false);
    expect(await cache.prefetch(url)).toBeGreaterThan(0); // its bytes
    expect(cache.has(url)).toBe(true);
    const { url: own } = cache.transform(url, 'Glyphs');
    const a = await cache.protocol({ url: own, type: 'arrayBuffer' });
    const b = await cache.protocol({ url: own, type: 'arrayBuffer' });
    expect(calls).toEqual([url]);
    expect(a.data).toBeInstanceOf(ArrayBuffer);
    expect(new TextDecoder().decode(a.data)).toBe(JSON.stringify({ url }));
    expect(a.data).not.toBe(b.data); // why: each request gets its own copy, which MapLibre may transfer
  });

  it('gives a JSON request the parsed data', async () => {
    const { calls, fetchFn } = countingFetch();
    const cache = createRequestCache({ glyphBase: GLYPHS, fetchFn });
    const url = 'http://host/assets/old-water.json';
    cache.keepSources([url]);
    const { url: own } = cache.transform(url, 'Source');
    expect((await cache.protocol({ url: own, type: 'json' })).data).toEqual({ url });
    expect((await cache.protocol({ url: own, type: 'json' })).data).toEqual({ url });
    expect(calls).toEqual([url]);
  });

  it('a glyph range that has no file fails at once, with no request (MapLibre then draws those letters itself)', async () => {
    const { calls, fetchFn } = countingFetch();
    const cache = createRequestCache({ glyphBase: GLYPHS, fetchFn, glyphRanges: ['0-255'] });
    const own = (range) => cache.transform(`${GLYPHS}X/${range}.pbf`, 'Glyphs').url;
    await expect(cache.protocol({ url: own('5120-5375'), type: 'arrayBuffer' })).rejects.toThrow('no glyph file');
    await expect(cache.protocol({ url: own('0-255'), type: 'arrayBuffer' })).resolves.toBeTruthy();
    expect(calls).toEqual([`${GLYPHS}X/0-255.pbf`]);
  });

  it('keeps no failed load: the next request tries again', async () => {
    let fail = true;
    const { calls, fetchFn } = countingFetch(() => (fail ? 404 : 200));
    const cache = createRequestCache({ glyphBase: GLYPHS, fetchFn });
    const own = `${CACHE_PROTOCOL}://${GLYPHS}X/0-255.pbf`;
    await expect(cache.protocol({ url: own, type: 'arrayBuffer' })).rejects.toThrow('404');
    expect(cache.has(`${GLYPHS}X/0-255.pbf`)).toBe(false);
    fail = false;
    await expect(cache.protocol({ url: own, type: 'arrayBuffer' })).resolves.toBeTruthy();
    expect(calls.length).toBe(2);
  });
});
