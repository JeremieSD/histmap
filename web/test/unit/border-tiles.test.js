import { describe, it, expect } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { PMTiles, zxyToTileId } from 'pmtiles'
import { GeoJSONVT } from '@maplibre/geojson-vt'
import { fromGeojsonVt } from '@maplibre/vt-pbf'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { ROOT_MAX_ZOOM, writePmtiles } from '../../scripts/borders/pmtiles-writer.mjs'
import { tileBorders, tileCollection, OPTIONS } from '../../scripts/borders/tiles.mjs'
import { identityColourOf, isPeopleArea, paletteHash } from '../../src/era-styles/identity.js'
import { ERA_DEFS } from '../../src/era-styles/index.js'
import { BORDER_LAYERS, buildEraStyle } from '../../src/era-styles/build.js'

function memorySource(bytes, calls = []) {
  return {
    getKey: () => 'mem',
    getBytes: async (offset, length) => {
      calls.push([offset, length])
      return { data: bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length) }
    },
  }
}

/** Reads every tile of zooms 0..maxZoom; gives the tiles found and the getBytes calls made. */
async function readLowZooms(bytes, maxZoom) {
  const calls = []
  const reader = new PMTiles(memorySource(bytes, calls))
  let found = 0
  for (let z = 0; z <= maxZoom; z++) {
    for (let x = 0; x < 2 ** z; x++) {
      for (let y = 0; y < 2 ** z; y++) if (await reader.getZxy(z, x, y)) found++
    }
  }
  return { found, calls }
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

  it('keeps the tiles of the low zooms in the root: no leaf request for them', async () => {
    expect(ROOT_MAX_ZOOM).toBeGreaterThanOrEqual(4)
    // why: random bytes of varied size, so the directory needs leaves
    const tiles = []
    for (let z = 0; z <= 4; z++) {
      for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) tiles.push({ z, x, y, data: gzipSync(randomBytes(1 + ((x * 31 + y * 7 + z) % 150))) })
    }
    for (let i = 0; i < 20000; i++) {
      tiles.push({ z: 8, x: i % 256, y: Math.floor(i / 256), data: gzipSync(randomBytes(1 + (i % 97) + Math.floor(Math.random() * 200))) })
    }
    const bytes = writePmtiles(tiles, { minZoom: 0, maxZoom: 8, bounds: [-180, -85, 180, 85], metadata: {} })
    const h = await new PMTiles(memorySource(bytes)).getHeader()
    expect(h.leafDirectoryLength).toBeGreaterThan(0)
    expect(127 + h.rootDirectoryLength + h.jsonMetadataLength).toBeLessThanOrEqual(16384)
    const { found, calls } = await readLowZooms(bytes, 4)
    expect(found).toBe(341)
    expect(calls[0]).toEqual([0, 16384])
    expect(calls.length).toBe(1 + found) // the header, then one call per tile
    expect(calls.slice(1).every(([offset]) => offset >= h.tileDataOffset)).toBe(true)
    // A high zoom tile still reads through its leaf directory.
    const t = tiles[tiles.length - 1]
    expect(Array.from(new Uint8Array((await new PMTiles(memorySource(bytes)).getZxy(t.z, t.x, t.y)).data))).toEqual(plain(t.data))
  })
})

describe('tileCollection', () => {
  it('equals geojson-vt (the tiler of MapLibre) with OPTIONS', () => {
    const collection = JSON.parse(readFileSync(new URL('../../public/sample/borders/1500.lines.json', import.meta.url), 'utf8'))
    const tiles = tileCollection(collection, 'lines')
    const mine = tiles.find((t) => t.z === 3 && t.x === 4 && t.y === 2)
    expect(mine).toBeTruthy()
    const layer = new VectorTile(new PbfReader(gunzipSync(mine.data))).layers.lines
    const ref = new GeoJSONVT(collection, OPTIONS).getTile(3, 4, 2)
    expect(layer.length).toBe(ref.features.length)
    // why: MapLibre writes its own GeoJSON tiles as spec v2 and warns on v1 tiles
    expect(layer.version).toBe(2)
    const reDecoded = new VectorTile(new PbfReader(fromGeojsonVt({ lines: ref }, { version: 2, extent: 8192 }))).layers.lines
    expect(layer.feature(0).loadGeometry()).toEqual(reDecoded.feature(0).loadGeometry())
  })
})

describe('tileBorders', () => {
  it('tiles each snapshot of a borders folder in place and adds the archive keys to its index', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'histmap-tiles-'))
    try {
      const line = { type: 'Feature', properties: { k: 'line' }, geometry: { type: 'LineString', coordinates: [[0, 0], [10, 10]] } }
      const area = { type: 'Feature', properties: { k: 'area', name: 'Test' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } }
      const collection = (f) => JSON.stringify({ type: 'FeatureCollection', features: [f] })
      writeFileSync(join(dir, '-500.lines.json'), collection(line))
      writeFileSync(join(dir, '-500.areas.json'), collection(area))
      writeFileSync(join(dir, 'index.json'), JSON.stringify([{ year: -500, lines: '-500.lines.json', areas: '-500.areas.json' }]))
      tileBorders(dir)
      expect(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))).toEqual([
        { year: -500, lines: '-500.lines.json', areas: '-500.areas.json', linesTiles: 'tiles/-500.lines.pmtiles', areasTiles: 'tiles/-500.areas.pmtiles' },
      ])
      const lines = new Uint8Array(readFileSync(join(dir, 'tiles', '-500.lines.pmtiles')))
      expect(await new PMTiles(memorySource(lines)).getZxy(0, 0, 0)).toBeTruthy()
      expect(existsSync(join(dir, 'tiles', '-500.areas.pmtiles'))).toBe(true)
      expect(existsSync(join(dir, 'tiles.new'))).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// A borders folder for the partial tiling and province tests: years with a border line and an area each.
const featureOf = (properties, geometry) => ({ type: 'Feature', properties, geometry })
const collectionOf = (...features) => JSON.stringify({ type: 'FeatureCollection', features })
const lineOf = featureOf({ k: 'line', p: 3 }, { type: 'LineString', coordinates: [[0, 0], [10, 10]] })
const areaOf = featureOf({ k: 'area', name: 'Test' }, { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] })
const plabelOf = featureOf({ k: 'plabel', name: 'Asia', area: 120000 }, { type: 'Point', coordinates: [27.34, 37.94] })
const plineOf = (approx) => featureOf(approx ? { k: 'pline', a: 1 } : { k: 'pline' }, { type: 'LineString', coordinates: [[20, 30], [25, 35]] })

function writeBorders(dir, years) {
  for (const year of years) {
    writeFileSync(join(dir, `${year}.lines.json`), collectionOf(lineOf))
    writeFileSync(join(dir, `${year}.areas.json`), collectionOf(areaOf))
  }
  writeFileSync(join(dir, 'index.json'), JSON.stringify(years.map((year) => ({ year, lines: `${year}.lines.json`, areas: `${year}.areas.json` }))))
}

const readIndex = (dir) => JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))

/** The properties of the features in the 0/0/0 tile of an archive file ([] when the archive has no such tile). */
async function tileProperties(path, layer) {
  const tile = await new PMTiles(memorySource(new Uint8Array(readFileSync(path)))).getZxy(0, 0, 0)
  if (!tile) return []
  const vt = new VectorTile(new PbfReader(new Uint8Array(tile.data))).layers[layer]
  return Array.from({ length: vt.length }, (_, i) => vt.feature(i).properties)
}

function withTempDir(run) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'histmap-tiles-'))
    try {
      await run(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

describe('tileBorders with provinces', () => {
  it('tileBorders merges the provinces of an entry', withTempDir(async (dir) => {
    // the lines file has no feature: the one feature of the lines archive comes from the provinces file
    writeFileSync(join(dir, '117.lines.json'), collectionOf())
    writeFileSync(join(dir, '117.areas.json'), collectionOf(areaOf))
    writeFileSync(join(dir, '117.provinces.json'), collectionOf(plabelOf))
    writeFileSync(join(dir, 'index.json'), JSON.stringify([{ year: 117, lines: '117.lines.json', areas: '117.areas.json', provinces: '117.provinces.json' }]))
    tileBorders(dir)
    expect(await tileProperties(join(dir, 'tiles', '117.lines.pmtiles'), 'lines')).toEqual([{ k: 'plabel', name: 'Asia', area: 120000 }])
    // the key of the entry stays
    expect(readIndex(dir)[0]).toEqual({
      year: 117, lines: '117.lines.json', areas: '117.areas.json', provinces: '117.provinces.json',
      linesTiles: 'tiles/117.lines.pmtiles', areasTiles: 'tiles/117.areas.pmtiles',
    })
  }))

  it('puts the province features next to the border features of the lines archive, and only there', withTempDir(async (dir) => {
    writeBorders(dir, [-500, 117])
    writeFileSync(join(dir, '117.provinces.json'), collectionOf(plineOf(false), plineOf(true), plabelOf))
    const index = readIndex(dir)
    index[1].provinces = '117.provinces.json'
    writeFileSync(join(dir, 'index.json'), JSON.stringify(index))
    tileBorders(dir)
    const kinds = (props) => props.map((p) => p.k).sort()
    const lines = await tileProperties(join(dir, 'tiles', '117.lines.pmtiles'), 'lines')
    expect(kinds(lines)).toEqual(['line', 'plabel', 'pline', 'pline'])
    // the flag of an approximate line is kept, a sourced line has none
    expect(lines.filter((p) => p.k === 'pline').map((p) => p.a).sort()).toEqual([1, undefined])
    // the areas archive and the archives of an entry without provinces are as before
    expect(kinds(await tileProperties(join(dir, 'tiles', '117.areas.pmtiles'), 'areas'))).toEqual(['area'])
    expect(kinds(await tileProperties(join(dir, 'tiles', '-500.lines.pmtiles'), 'lines'))).toEqual(['line'])
  }))
})

describe('tileBorders with years', () => {
  it('tileBorders with years tiles only those', withTempDir(async (dir) => {
    writeBorders(dir, [-500, 100])
    tileBorders(dir)
    const kept = ['-500.lines.pmtiles', '-500.areas.pmtiles'].map((name) => join(dir, 'tiles', name))
    const before = kept.map((path) => readFileSync(path))
    // why: an old modification time shows at once if an archive that should stay is written again
    const old = new Date('2001-01-01T00:00:00Z')
    for (const path of kept) utimesSync(path, old, old)
    // year 100 gets its provinces; the entry of -500 has a key of its own that must stay
    writeFileSync(join(dir, '100.provinces.json'), collectionOf(plabelOf))
    const index = readIndex(dir)
    index[0].note = 'kept'
    index[1].provinces = '100.provinces.json'
    writeFileSync(join(dir, 'index.json'), JSON.stringify(index))

    tileBorders(dir, { years: [100] })

    kept.forEach((path, i) => {
      expect(readFileSync(path).equals(before[i])).toBe(true)
      expect(statSync(path).mtimeMs).toBe(old.getTime())
    })
    expect((await tileProperties(join(dir, 'tiles', '100.lines.pmtiles'), 'lines')).map((p) => p.k).sort()).toEqual(['line', 'plabel'])
    expect(existsSync(join(dir, 'tiles.new'))).toBe(false)
    expect(readdirSync(join(dir, 'tiles')).sort()).toEqual(['-500.areas.pmtiles', '-500.lines.pmtiles', '100.areas.pmtiles', '100.lines.pmtiles'])
    expect(readIndex(dir)).toEqual([
      { year: -500, lines: '-500.lines.json', areas: '-500.areas.json', linesTiles: 'tiles/-500.lines.pmtiles', areasTiles: 'tiles/-500.areas.pmtiles', note: 'kept' },
      { year: 100, lines: '100.lines.json', areas: '100.areas.json', provinces: '100.provinces.json', linesTiles: 'tiles/100.lines.pmtiles', areasTiles: 'tiles/100.areas.pmtiles' },
    ])
  }))

  it('tiles the year again after it loses its provinces', withTempDir(async (dir) => {
    writeBorders(dir, [100])
    writeFileSync(join(dir, '100.provinces.json'), collectionOf(plabelOf))
    writeFileSync(join(dir, 'index.json'), JSON.stringify([{ year: 100, lines: '100.lines.json', areas: '100.areas.json', provinces: '100.provinces.json' }]))
    tileBorders(dir)
    expect((await tileProperties(join(dir, 'tiles', '100.lines.pmtiles'), 'lines')).map((p) => p.k).sort()).toEqual(['line', 'plabel'])
    const index = readIndex(dir)
    delete index[0].provinces
    writeFileSync(join(dir, 'index.json'), JSON.stringify(index))
    tileBorders(dir, { years: [100] })
    expect((await tileProperties(join(dir, 'tiles', '100.lines.pmtiles'), 'lines')).map((p) => p.k)).toEqual(['line'])
  }))

  it('stops on a year that is not in the index, and tiles nothing for an empty list', withTempDir(async (dir) => {
    writeBorders(dir, [100])
    tileBorders(dir)
    const archive = join(dir, 'tiles', '100.lines.pmtiles')
    const index = join(dir, 'index.json')
    const old = new Date('2001-01-01T00:00:00Z')
    utimesSync(archive, old, old)
    utimesSync(index, old, old)
    expect(() => tileBorders(dir, { years: [101] })).toThrow(/101/)
    tileBorders(dir, { years: [] })
    // nothing is written: not an archive, not the index
    expect(statSync(archive).mtimeMs).toBe(old.getTime())
    expect(statSync(index).mtimeMs).toBe(old.getTime())
    expect(existsSync(join(dir, 'tiles.new'))).toBe(false)
  }))

  it('with parts makes only those archives of the years: the areas archive keeps its bytes and time', withTempDir(async (dir) => {
    writeBorders(dir, [-500, 100])
    tileBorders(dir)
    const areas = join(dir, 'tiles', '100.areas.pmtiles')
    const lines = join(dir, 'tiles', '100.lines.pmtiles')
    const bytes = readFileSync(areas)
    const old = new Date('2001-01-01T00:00:00Z')
    for (const path of [areas, lines]) utimesSync(path, old, old)
    writeFileSync(join(dir, '100.provinces.json'), collectionOf(plabelOf))
    const index = readIndex(dir)
    index[1].provinces = '100.provinces.json'
    writeFileSync(join(dir, 'index.json'), JSON.stringify(index))

    tileBorders(dir, { years: [100], parts: ['lines'] })

    expect(readFileSync(areas).equals(bytes)).toBe(true)
    expect(statSync(areas).mtimeMs).toBe(old.getTime())
    // the lines archive is new and has the province features
    expect(statSync(lines).mtimeMs).toBeGreaterThan(old.getTime())
    expect((await tileProperties(lines, 'lines')).map((p) => p.k).sort()).toEqual(['line', 'plabel'])
    expect(readIndex(dir)[1]).toEqual({
      year: 100, lines: '100.lines.json', areas: '100.areas.json', provinces: '100.provinces.json',
      linesTiles: 'tiles/100.lines.pmtiles', areasTiles: 'tiles/100.areas.pmtiles',
    })
    expect(existsSync(join(dir, 'tiles.new'))).toBe(false)
  }))

  it('counts the archive that parts leaves out against the size limit', withTempDir(async (dir) => {
    writeBorders(dir, [-500, 100])
    tileBorders(dir)
    const size = (name) => statSync(join(dir, 'tiles', name)).size
    const all = ['-500.lines', '-500.areas', '100.lines', '100.areas'].reduce((sum, name) => sum + size(`${name}.pmtiles`), 0)
    // the new lines archive of 100 and the three kept ones (its areas archive too) are all the bytes
    expect(() => tileBorders(dir, { years: [100], parts: ['lines'], maxBytes: all - 1 })).toThrow(/over/)
    expect(() => tileBorders(dir, { years: [100], parts: ['lines'], maxBytes: all })).not.toThrow()
  }))

  it('refuses parts without years (a full run makes all archives) and a part it does not know', withTempDir(async (dir) => {
    writeBorders(dir, [100])
    tileBorders(dir)
    expect(() => tileBorders(dir, { parts: ['lines'] })).toThrow(/years/)
    expect(() => tileBorders(dir, { years: [100], parts: ['roads'] })).toThrow(/roads/)
    expect(() => tileBorders(dir, { years: [100], parts: [] })).toThrow(/parts/)
  }))

  it('writes index.json through index.json.part, so a write that fails leaves the old index whole', withTempDir(async (dir) => {
    writeBorders(dir, [100])
    tileBorders(dir)
    const indexPath = join(dir, 'index.json')
    const before = readFileSync(indexPath, 'utf8')
    // a folder in the place of the .part file makes the write of the new index fail
    mkdirSync(join(dir, 'index.json.part'))
    expect(() => tileBorders(dir, { years: [100] })).toThrow()
    expect(readFileSync(indexPath, 'utf8')).toBe(before)
    // without it the next run writes the index and leaves no .part file
    rmSync(join(dir, 'index.json.part'), { recursive: true })
    tileBorders(dir)
    expect(readFileSync(indexPath, 'utf8')).toBe(before)
    expect(existsSync(join(dir, 'index.json.part'))).toBe(false)
  }))

  it('counts the archives it keeps against the size limit', withTempDir(async (dir) => {
    writeBorders(dir, [-500, 100])
    tileBorders(dir)
    const size = (name) => statSync(join(dir, 'tiles', name)).size
    const fresh = size('100.lines.pmtiles') + size('100.areas.pmtiles')
    const all = fresh + size('-500.lines.pmtiles') + size('-500.areas.pmtiles')
    const live = readFileSync(join(dir, 'tiles', '100.lines.pmtiles'))
    // the new archives alone fit, together with the kept ones they do not
    expect(() => tileBorders(dir, { years: [100], maxBytes: all - 1 })).toThrow(/over/)
    expect(readFileSync(join(dir, 'tiles', '100.lines.pmtiles')).equals(live)).toBe(true)
    expect(() => tileBorders(dir, { years: [100], maxBytes: all })).not.toThrow()
  }))
})

const sampleArchive = (year) => {
  const bytes = readFileSync(new URL(`../../public/sample/borders/tiles/${year}.areas.pmtiles`, import.meta.url))
  return new PMTiles(memorySource(new Uint8Array(bytes)))
}

describe('sample archives', () => {
  it('sample areas archives carry ic', async () => {
    const reader = sampleArchive(1783)
    const h = await reader.getHeader()
    let withIc = 0
    for (let z = h.minZoom; z <= Math.min(h.maxZoom, 3); z++) {
      for (let x = 0; x < 2 ** z; x++) {
        for (let y = 0; y < 2 ** z; y++) {
          const tile = await reader.getZxy(z, x, y)
          if (!tile) continue
          const layer = new VectorTile(new PbfReader(new Uint8Array(tile.data))).layers.areas
          expect(layer.version).toBe(2)
          for (let i = 0; i < layer.length; i++) {
            const props = layer.feature(i).properties
            if (isPeopleArea(props)) expect(props.ic).toBeUndefined()
            if (props.ic !== undefined) {
              expect(props.ic).toBe(identityColourOf(props))
              withIc++
            }
          }
        }
      }
    }
    expect(withIc).toBeGreaterThan(0)
  })

  it('a sample areas archive gives every tile up to ROOT_MAX_ZOOM with no leaf request', async () => {
    const bytes = new Uint8Array(readFileSync(new URL('../../public/sample/borders/tiles/1783.areas.pmtiles', import.meta.url)))
    const { found, calls } = await readLowZooms(bytes, ROOT_MAX_ZOOM)
    expect(found).toBeGreaterThan(0)
    expect(calls[0]).toEqual([0, 16384])
    expect(calls.length).toBe(1 + found)
  })

  it('sample archives match the palette', async () => {
    for (const year of [117, 1500, 1783, 1900]) {
      const meta = await sampleArchive(year).getMetadata()
      expect(meta.palette, 're-tile: npm run borders:tiles -- --out public/sample (and public/data)').toBe(paletteHash())
    }
  })

  it('sample tiles are cut with the buffer of OPTIONS: no vertex lies further outside its tile', async () => {
    for (const part of ['lines', 'areas']) {
      const bytes = readFileSync(new URL(`../../public/sample/borders/tiles/1783.${part}.pmtiles`, import.meta.url))
      const reader = new PMTiles(memorySource(new Uint8Array(bytes)))
      let outside = 0
      for (let z = 0; z <= 3; z++) {
        for (let x = 0; x < 2 ** z; x++) {
          for (let y = 0; y < 2 ** z; y++) {
            const tile = await reader.getZxy(z, x, y)
            if (!tile) continue
            const layer = new VectorTile(new PbfReader(new Uint8Array(tile.data))).layers[part]
            for (let i = 0; i < layer.length; i++) {
              for (const ring of layer.feature(i).loadGeometry()) {
                for (const p of ring) outside = Math.max(outside, -p.x, -p.y, p.x - layer.extent, p.y - layer.extent)
              }
            }
          }
        }
      }
      expect(outside, `${part}: re-tile the sample (npm run borders:tiles -- --out public/sample)`).toBe(OPTIONS.buffer)
    }
  })
})

/** Every number an expression of a paint value can give (the outputs of interpolate, step, case and match). */
function outputs(v) {
  if (typeof v === 'number') return [v]
  const [op, ...a] = v
  const odd = (list) => list.filter((_, i) => i % 2 === 1)
  if (op === 'interpolate') return odd(a.slice(2)).flatMap(outputs)
  if (op === 'step') return [a[1], ...odd(a.slice(2))].flatMap(outputs)
  if (op === 'case') return [...odd(a), a.at(-1)].flatMap(outputs)
  if (op === 'match') return [...odd(a.slice(1)), a.at(-1)].flatMap(outputs)
  throw new Error(`outputs: add the expression ${op}`)
}
const most = (v) => (v === undefined ? 0 : Math.max(...outputs(v).map(Math.abs)))

describe('tile buffer', () => {
  const ctx = { glyphs: 'http://host/fonts/{fontstack}/{range}.pbf', dataBase: 'http://host/data/' }
  const styles = Object.entries(ERA_DEFS).map(([era, def]) => [era, buildEraStyle(def, ctx)])
  const onBorders = (l) => l.source in BORDER_LAYERS

  it('covers the widest line drawn from a border source, in every era, also on a tile shown at 1/4 scale', () => {
    let widest = 0
    for (const [, style] of styles) {
      for (const l of style.layers.filter((x) => onBorders(x) && x.type === 'line')) {
        const p = l.paint ?? {}
        const width = p['line-width'] === undefined ? 1 : most(p['line-width'])
        const gap = most(p['line-gap-width'])
        widest = Math.max(widest, most(p['line-offset']) + most(p['line-blur']) + (gap ? gap / 2 + width : width / 2))
      }
    }
    expect(widest).toBeGreaterThan(0)
    // why: a line runs on past the tile edge by the buffer, so its joins and blur inside the tile are whole; while
    // MapLibre zooms out it shows loaded tiles up to three zooms deeper, and up to two zooms deeper (1/4 scale) the
    // line stays whole (the border sources have MapLibre's tile size of 512 px)
    expect((OPTIONS.buffer * (512 / OPTIONS.extent)) / 4).toBeGreaterThanOrEqual(widest)
  })

  it('a label on a border source sits at a point (a label along a line needs the line past the tile edge)', () => {
    for (const [era, style] of styles) {
      const along = style.layers.filter((l) => onBorders(l) && l.type === 'symbol' && (l.layout?.['symbol-placement'] ?? 'point') !== 'point')
      expect(along.map((l) => l.id), era).toEqual([])
    }
  })
})
