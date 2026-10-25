// An in-memory cache of files that MapLibre loads again at each era change (Plan K task 8): the glyph PBFs of the
// page (public/fonts) and the GeoJSON files of the era styles (the old water). The styles keep their URLs; the
// map's transformRequest sends these requests through the cache protocol, which loads each file once a page and
// gives later requests the kept bytes. The prefetch of the other eras (main.js) fills it in idle time.

export const CACHE_PROTOCOL = 'histmap-cache';
const PREFIX = `${CACHE_PROTOCOL}://`;

/** `glyphBase`: the URL of the self-hosted glyphs folder; `glyphRanges`: its range files (null: any); `fetchFn` is
 *  for the tests. */
export function createRequestCache({ glyphBase, glyphRanges = null, fetchFn = (url) => fetch(url) } = {}) {
  const loads = new Map(); // URL -> the promise of its bytes (an ArrayBuffer)
  const sources = new Set(); // the GeoJSON file URLs that go through the cache

  /** The bytes of `url`, loaded once; a failed load is not kept, so the next request tries again. */
  function load(url) {
    if (!loads.has(url)) {
      const p = fetchFn(url).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
        return res.arrayBuffer();
      });
      p.catch(() => loads.delete(url));
      loads.set(url, p);
    }
    return loads.get(url);
  }

  return {
    /** Whether `url` is in the cache or loads now. */
    has: (url) => loads.has(url),
    /** Loads `url` into the cache; resolves with its size in bytes. */
    prefetch: async (url) => (await load(url)).byteLength,
    /** The GeoJSON file URLs `urls` go through the cache from now on. */
    keepSources(urls) {
      for (const url of urls) sources.add(url);
    },
    /** For the map's transformRequest: the cache protocol URL for a glyph PBF of the page or a kept GeoJSON file;
     *  undefined for every other request (MapLibre then uses it as it is). */
    transform(url, type) {
      const own = (type === 'Glyphs' && url.startsWith(glyphBase)) || (type === 'Source' && sources.has(url));
      return own ? { url: PREFIX + url } : undefined;
    },
    /** The protocol for maplibregl.addProtocol: a JSON request gets the parsed data, another a copy of the bytes. */
    async protocol(params) {
      const url = params.url.slice(PREFIX.length);
      // why: a range without a file (Cherokee letters in a name) fails on the server too; MapLibre then draws
      // those letters itself, so no request is needed to learn it
      const range = url.startsWith(glyphBase) ? url.match(/(\d+-\d+)\.pbf$/)?.[1] : null;
      if (range && glyphRanges && !glyphRanges.includes(range)) throw new Error(`no glyph file ${url}`);
      const bytes = await load(url);
      // why: a copy for each request, as MapLibre may transfer the buffer to a worker
      if (params.type === 'json') return { data: JSON.parse(new TextDecoder().decode(bytes)) };
      return { data: bytes.slice(0) };
    },
  };
}
