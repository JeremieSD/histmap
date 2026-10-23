import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { PMTiles, zxyToTileId } from 'pmtiles'
import { GeoJSONVT } from '@maplibre/geojson-vt'
import { fromGeojsonVt } from '@maplibre/vt-pbf'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { writePmtiles } from '../../scripts/borders/pmtiles-writer.mjs'
import { tileCollection, OPTIONS } from '../../scripts/borders/tiles.mjs'

function memorySource(bytes) {
  return {
    getKey: () => 'mem',
    getBytes: async (offset, length) => ({
      data: bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length),
    }),
  }
}

// why: the reader gunzips tile bytes, so the archive must hold gzipped tiles
const bytesOf = (...n) => gzipSync(new Uint8Array(n))
const plain = (gz) => Array.from(gunzipSync(gz))

describe('writePmtiles', () => {
  it('round-trips through the pmtiles reader', async () => {
    const a = bytesOf(1, 2, 3)
    const b = bytesOf(4, 5, 6, 7)
    const tiles = [
      { z: 0, x: 0, y: 0, data: a },
      { z: 1, x: 0, y: 0, data: b },
      { z: 2, x: 1, y: 1, data: bytesOf(4, 5, 6, 7) },
    ]
    const meta = { minZoom: 0, maxZoom: 2, bounds: [-180, -85, 180, 85], metadata: { name: 'test', vector_layers: [{ id: 'lines' }] } }
    const bytes = writePmtiles(tiles, meta)
    const reader = new PMTiles(memorySource(bytes))
    for (const t of tiles) {
      const got = await reader.getZxy(t.z, t.x, t.y)
      expect(Array.from(new Uint8Array(got.data))).toEqual(plain(t.data))
    }
    expect(await reader.getZxy(2, 0, 0)).toBeUndefined()
    const h = await reader.getHeader()
    expect(h.tileType).toBe(1)
    expect(h.minZoom).toBe(0)
    expect(h.maxZoom).toBe(2)
    expect(h.numTileContents).toBe(2)
    expect(await reader.getMetadata()).toEqual(meta.metadata)
  })

  it('uses leaf directories for many tiles', async () => {
    // why: random tile bytes of varied size keep the directory from compressing into the root budget
    const tiles = []
    for (let i = 0; i < 20000; i++) {
      tiles.push({ z: 8, x: i % 256, y: Math.floor(i / 256), data: gzipSync(randomBytes(1 + (i % 97) + Math.floor(Math.random() * 200))) })
    }
    const meta = { minZoom: 8, maxZoom: 8, bounds: [-180, -85, 180, 85], metadata: {} }
    const bytes = writePmtiles(tiles, meta)
    const reader = new PMTiles(memorySource(bytes))
    const h = await reader.getHeader()
    expect(h.rootDirectoryLength).toBeLessThanOrEqual(16384)
    expect(h.numAddressedTiles).toBe(20000)
    expect(h.leafDirectoryLength).toBeGreaterThan(0)
    for (let k = 0; k < 50; k++) {
      const t = tiles[Math.floor(Math.random() * tiles.length)]
      const got = await reader.getZxy(t.z, t.x, t.y)
      expect(Array.from(new Uint8Array(got.data))).toEqual(plain(t.data))
    }
    expect(zxyToTileId(8, 0, 0)).toBeGreaterThan(0)
  })
})

describe('tileCollection', () => {
  it("matches MapLibre's GeoJSON tiling", () => {
    const collection = JSON.parse(readFileSync(new URL('../../public/sample/borders/1500.lines.json', import.meta.url), 'utf8'))
    const tiles = tileCollection(collection, 'lines')
    const mine = tiles.find((t) => t.z === 3 && t.x === 4 && t.y === 2)
    expect(mine).toBeTruthy()
    const layer = new VectorTile(new PbfReader(gunzipSync(mine.data))).layers.lines
    const ref = new GeoJSONVT(collection, OPTIONS).getTile(3, 4, 2)
    expect(layer.length).toBe(ref.features.length)
    const reDecoded = new VectorTile(new PbfReader(fromGeojsonVt({ lines: ref }, { extent: 8192 }))).layers.lines
    expect(layer.feature(0).loadGeometry()).toEqual(reDecoded.feature(0).loadGeometry())
  })
})
