// Prefetch of border archives (Plan K): raw byte ranges go into the range cache (archive-cache.js) in idle
// time, so a click on an era button finds its archive headers and the tiles of the view there.
import { FetchSource, findTile, zxyToTileId } from 'pmtiles';

/** At most this many prefetch requests run at once. why: the browser opens about 6 connections per host,
 *  so the tiles that MapLibre asks for still get some. */
export const PREFETCH_IN_FLIGHT = 3;
/** At most this many bytes are prefetched for one shown era. */
export const PREFETCH_MAX_BYTES = 8 * 1024 * 1024;
/** The first bytes of an archive: the header, the root directory and the metadata (as pmtiles reads them). */
export const ENTRY_BYTES = 16384;

const MAX_LAT = 85.0511287798066; // the edge of the Web Mercator tile grid

/** The zoom of the tiles that MapLibre asks for at map zoom `zoom` (as its covering zoom level), capped at the
 *  archive zooms. */
export function viewTileZoom(zoom, maxZoom, tileSize = 512, minZoom = 0) {
  const z = Math.floor(zoom + Math.log2(512 / tileSize));
  return Math.max(minZoom, Math.min(maxZoom, z));
}

const tileX = (lng, n) => Math.min(n - 1, Math.max(0, Math.floor(((lng + 180) / 360) * n)));
function tileY(lat, n) {
  const r = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return Math.min(n - 1, Math.max(0, Math.floor(y)));
}

/** The tiles [z, x, y] of zoom `z` that cover `bounds` ([west, south, east, north] in degrees; east < west
 *  crosses the antimeridian), each once, column by column from the west. */
export function viewTiles([west, south, east, north], z) {
  const n = 2 ** z;
  let columns;
  if (east - west >= 360) columns = [...Array(n).keys()];
  else {
    const wrap = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;
    const w = tileX(wrap(west), n);
    let e = tileX(wrap(east), n);
    if (e < w || (e === w && wrap(east) < wrap(west))) e += n; // why: the view crosses the antimeridian
    columns = [];
    for (let x = w; x <= e && columns.length < n; x++) columns.push(x % n);
  }
  const top = tileY(north, n);
  const bottom = tileY(south, n);
  const out = [];
  for (const x of columns) for (let y = top; y <= bottom; y++) out.push([z, x, y]);
  return out;
}

/**
 * A prefetch chain into the range cache `cache` (and other loads: `task`): at most `limit` requests at once, at
 * most `maxBytes` in all. It stops for good at the byte cap, at a failed request, or when `live()` (awaited before each
 * request) gives false. `inner(url)` gives the source that fetches.
 */
export function createPrefetcher(cache, {
  limit = PREFETCH_IN_FLIGHT, maxBytes = PREFETCH_MAX_BYTES, live = async () => true, inner = (url) => new FetchSource(url),
} = {}) {
  let running = 0;
  const waiting = []; // the requests that wait for a free place, first in first out
  let bytes = 0;
  let stopped = false; // no new range: the byte cap or a failed request; ranges admitted before still load
  let dead = false; // the chain is not live any more: nothing more loads
  const sources = new Map(); // archive URL -> its fetch source

  // why: the places are per chain. After an era change the old chain stops at its next live() check, so for a
  // moment its requests in flight (at most 3) and the new chain's run together; they are short range reads.
  async function place() {
    while (running >= limit) await new Promise((r) => waiting.push(r));
    running++;
  }
  function free() {
    running--;
    waiting.shift()?.();
  }

  /** Loads a byte range of the archive at `url` into the cache; false when the range is refused (the chain takes
   *  no new range: the byte cap, a failed request) or the chain is not live. A range that is in the cache, or
   *  loads now (a tile that MapLibre asked for), costs nothing. */
  async function range(url, offset, length) {
    if (stopped || dead) return false;
    if (cache.has(url, offset, length)) return true;
    if (bytes + length > maxBytes) {
      stopped = true; // why: only new ranges are refused; the ones admitted inside the cap still load
      return false;
    }
    bytes += length;
    await place();
    try {
      if (dead || !(await live())) {
        dead = true;
        return false;
      }
      if (!sources.has(url)) sources.set(url, inner(url));
      await cache.prefetch(url, offset, length, sources.get(url));
      return true;
    } catch {
      stopped = true; // why: a prefetch is only a head start; the era change loads (and reports) what it needs
      return false;
    } finally {
      free();
    }
  }

  /** Runs a load outside the range cache (a glyph PBF or a GeoJSON file) in the chain: in a place, after the live check.
   *  `done()` true (it is in its cache or loads now) costs nothing. `run()` resolves with the bytes it loaded, which
   *  count against the cap once it is in. why: their size is known only then. The cap is checked again when the
   *  task gets its place, so only the at most `limit` tasks in flight can take the chain over the cap; queued
   *  tasks after that do not run. False as for `range`. */
  async function task(done, run) {
    if (stopped || dead) return false;
    if (done()) return true;
    if (bytes >= maxBytes) {
      stopped = true;
      return false;
    }
    await place();
    try {
      if (dead || !(await live())) {
        dead = true;
        return false;
      }
      // why: tasks are queued many at once (the glyphs of an era), so each checks the cap again in its place
      if (stopped || bytes >= maxBytes) {
        stopped = true;
        return false;
      }
      bytes += (await run()) || 0;
      return true;
    } catch {
      stopped = true; // why: as for a range, a failed load ends the head start
      return false;
    } finally {
      free();
    }
  }

  /** Loads the raw bytes of the tiles `list` ([z, x, y]) of the open pmtiles `archive` at `url`: each tile is
   *  looked up in the directories (a leaf directory loads through the chain first) and its byte range loads.
   *  Nothing is decompressed but directories. Resolves once every range waits in the chain (after the ones
   *  asked before), with `done`: a promise that resolves when all are in (or the chain stopped). */
  async function tiles(archive, url, list) {
    const h = await archive.getHeader();
    const root = await archive.cache.getDirectory(archive.source, h.rootDirectoryOffset, h.rootDirectoryLength, h);
    const loads = [];
    for (const [z, x, y] of list) {
      if (stopped || dead) break;
      if (z < h.minZoom || z > h.maxZoom) continue;
      const id = zxyToTileId(z, x, y);
      let entry = findTile(root, id);
      if (entry && entry.runLength === 0) {
        const offset = h.leafDirectoryOffset + entry.offset;
        if (!(await range(url, offset, entry.length))) break;
        entry = findTile(await archive.cache.getDirectory(archive.source, offset, entry.length, h), id);
      }
      // why: the same offset and length as pmtiles getZxy reads, so the cache key matches
      if (entry && entry.runLength > 0) loads.push(range(url, h.tileDataOffset + entry.offset, entry.length));
    }
    return { done: Promise.all(loads) };
  }

  return {
    range,
    task,
    tiles,
    /** The bytes this chain has asked for. */
    get bytes() {
      return bytes;
    },
    /** Whether the chain takes no new range (the byte cap, a failed request, or not live). */
    get stopped() {
      return stopped || dead;
    },
  };
}
