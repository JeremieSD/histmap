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

  async function read(url, inner, offset, length, signal, etag) {
    const key = `${url}|${offset}|${length}`;
    const hit = ranges.get(key);
    if (hit) {
      ranges.delete(key); // most recently used goes last
      ranges.set(key, hit);
      return copy(hit);
    }
    let load = loads.get(key);
    if (!load) {
      // why: no abort signal: the fetch is shared by every reader of the range, and a cancelled tile still fills the cache
      load = inner.getBytes(offset, length, undefined, etag).then((r) => {
        const value = { data: r.data, etag: r.etag };
        keep(key, value);
        return value;
      }).finally(() => loads.delete(key));
      loads.set(key, load);
    }
    const value = await load;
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
    /** The bytes kept now. */
    get bytes() {
      return bytes;
    },
  };
}
