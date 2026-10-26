// Tiles each year's border GeoJSON into PMTiles archives (lines and areas), so the app
// reads ready-made vector tiles instead of cutting GeoJSON in the browser.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, renameSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { GeoJSONVT } from '@maplibre/geojson-vt'
import { fromGeojsonVt } from '@maplibre/vt-pbf'
import { writePmtiles } from './pmtiles-writer.mjs'
import { identityColourOf, paletteHash } from '../../src/era-styles/identity.js'

// why: the tolerance equals MapLibre's own GeoJSON tiling (0.375 px at 8192/512), so the lines do not change. The buffer
// is 32 px, not MapLibre's 128 px: fills are cut at the tile edge and a label comes from the tile of its point, so only
// lines need it; the widest line on a border source reaches 7.5 px and stays whole also on a tile two zooms deeper, which
// MapLibre shows at 1/4 scale while it zooms out (it shows loaded tiles up to three zooms deeper; test 'tile buffer').
// The smaller buffer cuts the vertices of a tile by about 44 %
export const OPTIONS = { maxZoom: 8, indexMaxZoom: 8, indexMaxPoints: 0, buffer: 512, tolerance: 6, extent: 8192 }
const MAX_TOTAL_BYTES = 1.5e9

// Returns every non-empty tile of a FeatureCollection as { z, x, y, data } (gzipped MVT).
export function tileCollection(collection, layer) {
  const index = new GeoJSONVT(collection, OPTIONS)
  const tiles = []
  for (const { z, x, y } of index.tileIndex.tileCoords) {
    const tile = index.getTile(z, x, y)
    if (!tile || !tile.features.length) continue
    const mvt = fromGeojsonVt({ [layer]: tile }, { version: 2, extent: OPTIONS.extent }) // why: spec v2, as MapLibre (it warns on v1)
    tiles.push({ z, x, y, data: gzipSync(mvt, { level: 9 }) })
  }
  return tiles
}

// why: the app paints areas by identity colour, so the colour is stored in each tile (no key when there is none)
function withIdentity(collection) {
  const features = collection.features.map((f) => {
    const ic = identityColourOf(f.properties)
    return ic ? { ...f, properties: { ...f.properties, ic } } : f
  })
  return { ...collection, features }
}

function archive(collection, layer) {
  const tiles = tileCollection(layer === 'areas' ? withIdentity(collection) : collection, layer)
  const zooms = tiles.map((t) => t.z)
  const meta = {
    minZoom: zooms.length ? Math.min(...zooms) : 0,
    maxZoom: zooms.length ? Math.max(...zooms) : 0,
    bounds: [-180, -85.0511, 180, 85.0511],
    metadata: { name: layer, format: 'pbf', ...(layer === 'areas' ? { palette: paletteHash() } : {}), vector_layers: [{ id: layer, fields: {} }] },
  }
  return writePmtiles(tiles, meta)
}

// The features of one part of an entry. The lines part of an entry with a `provinces` key (the historical provinces
// build) also holds the province features, so the lines archive carries them in its `lines` layer.
function collectionOf(bordersDir, entry, layer) {
  const collection = JSON.parse(readFileSync(join(bordersDir, entry[layer]), 'utf8'))
  if (layer !== 'lines' || !entry.provinces) return collection
  const provinces = JSON.parse(readFileSync(join(bordersDir, entry.provinces), 'utf8'))
  return { ...collection, features: [...collection.features, ...provinces.features] }
}

// The size of an archive (path relative to the borders folder), 0 when there is none (a folder that was never tiled).
function sizeOf(bordersDir, relative) {
  if (!relative) return 0
  try {
    return statSync(join(bordersDir, relative)).size
  } catch {
    return 0
  }
}

// Tiles the snapshots of a borders folder into its tiles/ folder and adds the keys linesTiles and areasTiles to its
// index.json. The border build calls it on its new set, before that set goes live. An entry with a `provinces` key
// has those features in its lines archive too. With `years` only those entries are tiled and the other archives
// stay as they are (the historical provinces build tiles the years it changes). `maxBytes` is the size limit of
// all archives, the kept ones included.
export function tileBorders(bordersDir, { years, maxBytes = MAX_TOTAL_BYTES } = {}) {
  const indexPath = join(bordersDir, 'index.json')
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  const only = years === undefined ? null : new Set(years)
  if (only !== null) {
    for (const year of only) if (!index.some((entry) => entry.year === year)) throw new Error(`tileBorders: year ${year} is not in ${indexPath}`)
    if (only.size === 0) return
  }
  const fresh = join(bordersDir, 'tiles.new')
  rmSync(fresh, { recursive: true, force: true })
  mkdirSync(fresh, { recursive: true })
  // the archives that stay count against the size limit too
  let total = 0
  for (const entry of index) {
    if (only !== null && !only.has(entry.year)) total += sizeOf(bordersDir, entry.linesTiles) + sizeOf(bordersDir, entry.areasTiles)
  }
  let tiled = 0
  for (const entry of index) {
    if (only !== null && !only.has(entry.year)) continue
    for (const layer of ['lines', 'areas']) {
      const bytes = archive(collectionOf(bordersDir, entry, layer), layer)
      const name = `${entry.year}.${layer}.pmtiles`
      writeFileSync(join(fresh, name), bytes)
      entry[`${layer}Tiles`] = `tiles/${name}`
      total += bytes.length
      tiled++
      if (total > maxBytes) throw new Error(`Archives are over ${maxBytes === MAX_TOTAL_BYTES ? '1.5 GB' : `${maxBytes} bytes`} (${total} bytes so far)`)
    }
    console.log(`${entry.year}: ${(total / 1e6).toFixed(1)} MB so far`)
  }
  const live = join(bordersDir, 'tiles')
  if (only === null) {
    // why: swap only when every year is done, so a failed run leaves the old tiles intact
    rmSync(live, { recursive: true, force: true })
    renameSync(fresh, live)
  } else {
    // why: every new archive is written before the first one replaces an old one (a failed run leaves the old tiles
    // intact); renaming a file over its old one is one step, so a reader sees the old or the new archive, never a half
    mkdirSync(live, { recursive: true })
    for (const name of readdirSync(fresh)) renameSync(join(fresh, name), join(live, name))
    rmSync(fresh, { recursive: true, force: true })
  }
  writeFileSync(indexPath, `${JSON.stringify(index)}\n`)
  console.log(`Wrote ${tiled} archives, ${(total / 1e6).toFixed(1)} MB${only === null ? '' : ' with the kept ones'}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const at = process.argv.indexOf('--out')
  if (at < 0 || !process.argv[at + 1]) throw new Error('Usage: node scripts/borders/tiles.mjs --out <dir>')
  tileBorders(join(process.argv[at + 1], 'borders'))
}
