// Byte ranges of PMTiles archives kept in memory (Plan K): a revisit of a snapshot reads its directories and
// tiles from here, not from the network. why: browsers do not reuse 206 range responses (pmtiles also asks
// Chrome on Windows for no-store), so without this each era change downloads its tiles again.
import { FetchSource } from 'pmtiles';

export const RANGE_CACHE_BYTES = 64 * 1024 * 1024;

/**
 * An LRU of fetched byte ranges, keyed by archive URL + offset + length, of at most `maxBytes` in all.
 * `source(url)` gives a pmtiles source that reads through the cache; `inner` is the source that fetches.
 */
export function createRangeCache(maxBytes = RANGE_CACHE_BYTES) {
  const ranges = new Map(); // key -> { data, etag }, least recently used first
  const loads = new Map(); // key -> promise of a fetch that runs now
  let bytes = 0;

  function keep(key, value) {
    if (value.data.byteLength > maxBytes) return;
    ranges.set(key, value);
    bytes += value.data.byteLength;
    for (const [k, v] of ranges) {
      if (bytes <= maxBytes) break;
      ranges.delete(k);
      bytes -= v.data.byteLength;
    }
  }

  // why: a copy, so that a reader that transfers or detaches its buffer does not empty the cache
  const copy = (value) => ({ data: value.data.slice(0), etag: value.etag });

  /** The range from the cache, or the fetch of it (shared with a fetch of it that runs now). */
  function load(key, inner, offset, length, etag) {
    const hit = ranges.get(key);
    if (hit) {
      ranges.delete(key); // most recently used goes last
      ranges.set(key, hit);
      return hit;
    }
    let p = loads.get(key);
    if (!p) {
      // why: no abort signal: the fetch is shared by every reader of the range, and a cancelled tile still fills the cache
      p = inner.getBytes(offset, length, undefined, etag).then((r) => {
        const value = { data: r.data, etag: r.etag };
        keep(key, value);
        return value;
      }).finally(() => loads.delete(key));
      loads.set(key, p);
    }
    return p;
  }

  async function read(url, inner, offset, length, signal, etag) {
    // why: no ETag in the key: the data changes only on a redeploy, and a reload clears the cache
    const value = await load(`${url}|${offset}|${length}`, inner, offset, length, etag);
    signal?.throwIfAborted();
    return copy(value);
  }

  return {
    /** A pmtiles source for the archive at `url` that keeps its byte ranges in this cache. */
    source(url, inner = new FetchSource(url)) {
      return {
        getKey: () => url,
        getBytes: (offset, length, signal, etag) => read(url, inner, offset, length, signal, etag),
      };
    },
    /** Whether the range is kept, or loads now. */
    has(url, offset, length) {
      const key = `${url}|${offset}|${length}`;
      return ranges.has(key) || loads.has(key);
    },
    /** Loads the range into the cache, raw (nothing is decompressed or copied); resolves when it is in. */
    async prefetch(url, offset, length, inner = new FetchSource(url)) {
      await load(`${url}|${offset}|${length}`, inner, offset, length);
    },
    /** The bytes kept now. */
    get bytes() {
      return bytes;
    },
  };
}
