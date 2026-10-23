// Writes a PMTiles v3 archive from in-memory MVT tiles (no tippecanoe needed).
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { zxyToTileId } from 'pmtiles'

const HEADER_BYTES = 127
const ROOT_BUDGET = 16384 // why: readers fetch the first 16 KB, so header + root + metadata must fit there
const LEAF_ENTRIES_START = 4096
// why: the root holds the tile entries of zooms 0..ROOT_MAX_ZOOM, so the globe view needs no leaf directory
// request up to zoom 7; 7 is the largest zoom that keeps header + root + metadata of every archive within
// ROOT_BUDGET (full run: at most 15,375 bytes, 2014.areas; 1497.areas 14,896, with zoom 8 too 41,137)
export const ROOT_MAX_ZOOM = 7
const COMPRESSION_GZIP = 2
const TILE_TYPE_MVT = 1

function pushVarint(out, value) {
  // why: tile ids and offsets pass 2^32, so no bitwise operators
  let v = value
  while (v >= 0x80) {
    out.push((v % 0x80) | 0x80)
    v = Math.floor(v / 0x80)
  }
  out.push(v)
}

// One directory: count, delta tile ids, run lengths, lengths, offsets (0 = contiguous).
function serializeDirectory(entries) {
  const out = []
  pushVarint(out, entries.length)
  let last = 0
  for (const e of entries) {
    pushVarint(out, e.tileId - last)
    last = e.tileId
  }
  for (const e of entries) pushVarint(out, e.runLength)
  for (const e of entries) pushVarint(out, e.length)
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]
    const prev = entries[i - 1]
    pushVarint(out, i > 0 && e.offset === prev.offset + prev.length ? 0 : e.offset + 1)
  }
  return gzipSync(Uint8Array.from(out))
}

// Sorts tiles by id, stores equal bytes once, and merges runs of one stored tile.
function layoutTiles(tiles) {
  const sorted = tiles
    .map((t) => ({ id: zxyToTileId(t.z, t.x, t.y), data: t.data }))
    .sort((a, b) => a.id - b.id)
  const seen = new Map()
  const chunks = []
  const entries = []
  let size = 0
  for (const t of sorted) {
    const key = createHash('sha1').update(t.data).digest('hex')
    let offset = seen.get(key)
    if (offset === undefined) {
      offset = size
      seen.set(key, offset)
      chunks.push(t.data)
      size += t.data.length
    }
    const last = entries[entries.length - 1]
    if (last && last.offset === offset && last.length === t.data.length && last.tileId + last.runLength === t.id) {
      last.runLength += 1
    } else {
      entries.push({ tileId: t.id, offset, length: t.data.length, runLength: 1 })
    }
  }
  return { entries, chunks, size, contents: seen.size, addressed: sorted.length }
}

// Splits entries into leaf directories until the root directory is small enough. The tile entries of zooms
// 0..rootMaxZoom stay in the root (their tile ids come before all others), followed by the leaf pointers.
function buildDirectories(entries, rootBudget, rootMaxZoom) {
  const whole = serializeDirectory(entries)
  if (whole.length <= rootBudget) return { root: whole, leaves: [] }
  const firstLeafId = zxyToTileId(rootMaxZoom + 1, 0, 0)
  const low = entries.filter((e) => e.tileId < firstLeafId)
  const high = entries.slice(low.length)
  for (let per = LEAF_ENTRIES_START; ; per *= 2) {
    const leaves = []
    const rootEntries = [...low]
    let leafOffset = 0
    for (let i = 0; i < high.length; i += per) {
      const bytes = serializeDirectory(high.slice(i, i + per))
      rootEntries.push({ tileId: high[i].tileId, offset: leafOffset, length: bytes.length, runLength: 0 })
      leaves.push(bytes)
      leafOffset += bytes.length
    }
    const root = serializeDirectory(rootEntries)
    if (root.length <= rootBudget) return { root, leaves }
    if (per >= high.length) {
      throw new Error(`Root directory is ${root.length} bytes with the tiles of zooms 0-${rootMaxZoom}, over the ${rootBudget} bytes left: lower ROOT_MAX_ZOOM`)
    }
  }
}

function writeHeader(h) {
  const view = new DataView(new ArrayBuffer(HEADER_BYTES))
  new Uint8Array(view.buffer).set(new TextEncoder().encode('PMTiles'))
  view.setUint8(7, 3)
  const u64 = [h.rootOffset, h.rootLength, h.metaOffset, h.metaLength, h.leafOffset, h.leafLength, h.dataOffset, h.dataLength, h.addressed, h.entryCount, h.contents]
  u64.forEach((v, i) => view.setBigUint64(8 + i * 8, BigInt(v), true))
  view.setUint8(96, 1) // clustered
  view.setUint8(97, COMPRESSION_GZIP)
  view.setUint8(98, COMPRESSION_GZIP)
  view.setUint8(99, TILE_TYPE_MVT)
  view.setUint8(100, h.minZoom)
  view.setUint8(101, h.maxZoom)
  const [w, s, e, n] = h.bounds
  const e7 = (d) => Math.round(d * 1e7)
  view.setInt32(102, e7(w), true)
  view.setInt32(106, e7(s), true)
  view.setInt32(110, e7(e), true)
  view.setInt32(114, e7(n), true)
  view.setUint8(118, h.minZoom)
  view.setInt32(119, e7((w + e) / 2), true)
  view.setInt32(123, e7((s + n) / 2), true)
  return new Uint8Array(view.buffer)
}

// tiles: [{ z, x, y, data }] with gzipped MVT bytes. meta: { minZoom, maxZoom, bounds, metadata }.
// rootMaxZoom: the highest zoom whose tile entries stay in the root directory.
export function writePmtiles(tiles, meta, { rootMaxZoom = ROOT_MAX_ZOOM } = {}) {
  const { entries, chunks, size, contents, addressed } = layoutTiles(tiles)
  const metaBytes = gzipSync(Buffer.from(JSON.stringify(meta.metadata)))
  const { root, leaves } = buildDirectories(entries, ROOT_BUDGET - HEADER_BYTES - metaBytes.length, rootMaxZoom)
  const leafLength = leaves.reduce((n, l) => n + l.length, 0)
  const rootOffset = HEADER_BYTES
  const metaOffset = rootOffset + root.length
  const leafOffset = metaOffset + metaBytes.length
  const dataOffset = leafOffset + leafLength
  const out = new Uint8Array(dataOffset + size)
  out.set(writeHeader({
    rootOffset, rootLength: root.length, metaOffset, metaLength: metaBytes.length,
    leafOffset, leafLength, dataOffset, dataLength: size,
    addressed, entryCount: entries.length, contents,
    minZoom: meta.minZoom, maxZoom: meta.maxZoom, bounds: meta.bounds,
  }), 0)
  out.set(root, rootOffset)
  out.set(metaBytes, metaOffset)
  let at = leafOffset
  for (const l of leaves) { out.set(l, at); at += l.length }
  at = dataOffset
  for (const c of chunks) { out.set(c, at); at += c.length }
  return out
}
