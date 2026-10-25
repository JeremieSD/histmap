// Tiles each year's border GeoJSON into PMTiles archives (lines and areas), so the app
// reads ready-made vector tiles instead of cutting GeoJSON in the browser.
import { readFileSync, writeFileSync, mkdirSync, rmSync, renameSync } from 'node:fs'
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

// Tiles every snapshot of a borders folder into its tiles/ folder and adds the keys linesTiles and
// areasTiles to its index.json. The border build calls it on its new set, before that set goes live.
export function tileBorders(bordersDir) {
  const indexPath = join(bordersDir, 'index.json')
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  const fresh = join(bordersDir, 'tiles.new')
  rmSync(fresh, { recursive: true, force: true })
  mkdirSync(fresh, { recursive: true })
  let total = 0
  for (const entry of index) {
    for (const layer of ['lines', 'areas']) {
      const collection = JSON.parse(readFileSync(join(bordersDir, entry[layer]), 'utf8'))
      const bytes = archive(collection, layer)
      const name = `${entry.year}.${layer}.pmtiles`
      writeFileSync(join(fresh, name), bytes)
      entry[`${layer}Tiles`] = `tiles/${name}`
      total += bytes.length
      if (total > MAX_TOTAL_BYTES) throw new Error(`Archives are over 1.5 GB (${total} bytes so far)`)
    }
    console.log(`${entry.year}: ${(total / 1e6).toFixed(1)} MB so far`)
  }
  // why: swap only when every year is done, so a failed run leaves the old tiles intact
  const live = join(bordersDir, 'tiles')
  rmSync(live, { recursive: true, force: true })
  renameSync(fresh, live)
  writeFileSync(indexPath, `${JSON.stringify(index)}\n`)
  console.log(`Wrote ${index.length * 2} archives, ${(total / 1e6).toFixed(1)} MB`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const at = process.argv.indexOf('--out')
  if (at < 0 || !process.argv[at + 1]) throw new Error('Usage: node scripts/borders/tiles.mjs --out <dir>')
  tileBorders(join(process.argv[at + 1], 'borders'))
}
