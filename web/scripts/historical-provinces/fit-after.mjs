// Measures the room of the province names at each zoom where they show (design spec 2026-10-26, section 6.7, and
// proofs/Histmap/ProvinceFit.lean). The build tests each name only up to the first zoom with room. This script tests
// the zooms after it too. It reads the built data, and it writes to the standard output only.
//
//   node scripts/historical-provinces/fit-after.mjs [--data public/data] [--skip-tiles] [--skip-collisions]
import { existsSync, openSync, readFileSync, readSync, readdirSync, closeSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { PMTiles } from 'pmtiles'
import { eraFor } from '../../src/eras.js'
import { PROVINCE_FIT_ZOOMS, PROVINCE_LETTERINGS } from '../../src/provinces.js'
import { makeGrid, rasterisePolygons } from './grid.mjs'
import { FIT_SHARE, NO_FIT, nameBox, nameSize } from './names.mjs'
import { activeProvinces, splitAreas } from './table.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const option = (name, fallback) => {
  const at = process.argv.indexOf(name)
  return at < 0 ? fallback : process.argv[at + 1]
}
const dataDir = resolve(option('--data', 'public/data'))
const bordersDir = join(dataDir, 'borders')
const table = JSON.parse(readFileSync(join(here, 'states', 'rome.json'), 'utf8'))
const ZOOMS = PROVINCE_FIT_ZOOMS
const LARGE = 40000 // PROVINCE_LARGE of src/provinces.js
const TILE_PX = 512
const PADDING = 4 // text-padding of the names layer

// The share of a box on land at nx x ny sample points. With 40 x 10 this is shareOnLand of names.mjs.
function shareOn(grid, land, lon, lat, { hx, hy }, nx = 40, ny = 10) {
  let on = 0
  for (let a = 0; a < nx; a++) {
    const x = grid.xOf(lon - hx + ((a + 0.5) / nx) * 2 * hx)
    for (let c = 0; c < ny; c++) {
      const y = grid.yOf(lat + hy - ((c + 0.5) / ny) * 2 * hy)
      if (x >= 0 && x < grid.W && y >= 0 && y < grid.H && land[y * grid.W + x] === 1) on++
    }
  }
  return on / (nx * ny)
}

// The degrees of longitude of an em when the map zoom is `zoom`, as MapLibre draws it (not the box of the test).
const emDrawn = (zoom, area) => nameSize(zoom, area) * (360 / (TILE_PX * 2 ** zoom))
const emTested = (zoom, area) => nameSize(zoom + 1, area) * (360 / (TILE_PX * 2 ** zoom))

// The land mask of one snapshot, made as fitZooms of names.mjs makes it.
function maskOf(polygons, other, names) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const polygon of polygons) {
    for (const [lon, lat] of polygon[0]) {
      box[0] = Math.min(box[0], lon)
      box[1] = Math.min(box[1], lat)
      box[2] = Math.max(box[2], lon)
      box[3] = Math.max(box[3], lat)
    }
  }
  for (const n of names) {
    for (const lettering of Object.values(PROVINCE_LETTERINGS)) {
      const { hx, hy } = nameBox(n.name, n.area, n.lat, ZOOMS[0], lettering)
      box[0] = Math.min(box[0], n.lon - hx)
      box[1] = Math.min(box[1], n.lat - hy)
      box[2] = Math.max(box[2], n.lon + hx)
      box[3] = Math.max(box[3], n.lat + hy)
    }
  }
  const [west, south, east, north] = [Math.floor(box[0]), Math.floor(box[1]), Math.ceil(box[2]), Math.ceil(box[3])]
  const grid = makeGrid([west, south, east, north], 0.01)
  const near = other.filter((polygon) => {
    const ring = polygon[0]
    const lons = ring.map((p) => p[0])
    const lats = ring.map((p) => p[1])
    return Math.max(...lons) >= west && Math.min(...lons) <= east && Math.max(...lats) >= south && Math.min(...lats) <= north
  })
  const land = new Uint8Array(grid.size)
  rasterisePolygons(grid, near, land, 1)
  rasterisePolygons(grid, polygons, land, 0)
  return { grid, land }
}

const mercatorY = (lat, zoom) => {
  const s = Math.sin((lat * Math.PI) / 180)
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE_PX * 2 ** zoom
}
const mercatorX = (lon, zoom) => ((lon + 180) / 360) * TILE_PX * 2 ** zoom

const entries = readdirSync(bordersDir).filter((f) => f.endsWith('.provinces.json')).map((f) => Number(f.split('.')[0])).sort((a, b) => a - b)
const inks = Object.entries(PROVINCE_LETTERINGS)
const blank = () => ({
  names: 0, never: 0, stale: 0, smallFirst4: 0, // the names, those with zoom 99, those whose stored zoom is not the first fit, small names with zoom 4
  brokenTested: 0, // shown at a tested zoom with more than 5 % on land (test box)
  brokenFirstShown: 0, // of these: small names with zoom 4, at zoom 5, the first zoom where they show
  brokenByStep: {}, // the later zoom of the test box -> the number of name, lettering, year sets
  worst: [],
  brokenDrawn: 0, // shown at some map zoom with more than 5 % of the box as drawn
  brokenDrawnFirst: 0, // of these: within the first tile zoom where the name shows
  increase: 0, // the steps z -> z + 1, both shown, where the share goes up
  steps: 0,
  drawnList: [], fineList: [], lostList: [], maxShare: 0,
  fineFalse: 0, // the first shown zoom passes at 40 x 10 samples, but has more than 5 % at 160 x 40
  stableDelay: {}, // the number of zooms that the stable rule shows a name later than the rule today
  collisionLost: 0, shownPairs: 0, // collision model: names placed at a tile zoom, not placed at the next
  distinct: new Set(),
  distinctDrawn: new Set(),
})
// why: a snapshot before 500 shows only in the Ptolemaic style, and one from 500 on only in the Mappa style (eraFor and
// snapshotFor), so a key "x:map" counts only the names that the map can show in that lettering
const sum = Object.fromEntries(inks.flatMap(([key]) => [[key, blank()], [`${key}:map`, blank()]]))
const collisions = !process.argv.includes('--skip-collisions')
const emWidths = new Map()

for (const year of entries) {
  const provinces = JSON.parse(readFileSync(join(bordersDir, `${year}.provinces.json`), 'utf8'))
  const areas = JSON.parse(readFileSync(join(bordersDir, `${year}.areas.json`), 'utf8'))
  const active = activeProvinces(table, year)
  const { domain, other } = splitAreas(areas.features, table.rulers, active.flatMap((p) => p.seeds ?? []))
  const names = provinces.features.filter((f) => f.properties.k === 'plabel').map((f) => ({
    name: f.properties.name, area: f.properties.area, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], props: f.properties,
  }))
  if (names.length === 0) continue
  const { grid, land } = maskOf(domain, other, names)
  for (const [key, lettering] of inks) for (const s of eraFor(year) === key ? [sum[key], sum[`${key}:map`]] : [sum[key]]) {
    const placedBefore = new Set()
    const shownAt = new Map()
    for (const n of names) {
      s.names++
      const boxes = ZOOMS.map((z) => nameBox(n.name, n.area, n.lat, z, lettering))
      const shares = boxes.map((b) => shareOn(grid, land, n.lon, n.lat, b))
      const firstFit = shares.findIndex((v) => v <= FIT_SHARE)
      const stored = n.props[lettering.fit]
      if (stored !== (firstFit < 0 ? NO_FIT : ZOOMS[firstFit])) s.stale++
      if (stored === NO_FIT) {
        s.never++
        continue
      }
      const small = n.area < LARGE
      if (small && stored === 4) s.smallFirst4++
      const from = small ? Math.max(stored, 5) : stored
      shownAt.set(n, from)
      let broken = false
      for (const z of ZOOMS) {
        if (z < from) continue
        const i = z - ZOOMS[0]
        if (z > from) {
          s.steps++
          if (shares[i] > shares[i - 1]) s.increase++
        }
        if (shares[i] > FIT_SHARE) {
          broken = true
          s.brokenByStep[z] = (s.brokenByStep[z] ?? 0) + 1
          s.worst.push({ year, name: n.name, area: n.area, fz: stored, from, z, share: shares[i] })
          if (z === from) s.brokenFirstShown++
        }
      }
      if (broken) {
        s.brokenTested++
        s.distinct.add(n.name)
      }
      // the stable rule: the first zoom after the last zoom without room
      let last = -1
      shares.forEach((v, i) => {
        if (v > FIT_SHARE) last = i
      })
      const stable = last + 1 >= ZOOMS.length ? NO_FIT : ZOOMS[last + 1]
      const delay = stable === NO_FIT ? 'never' : String(Math.max(stable, from) - from)
      s.stableDelay[delay] = (s.stableDelay[delay] ?? 0) + 1
      // the box as MapLibre draws it, at map zooms from the first shown tile zoom to 12
      const base = boxes[0]
      const em4 = emTested(ZOOMS[0], n.area)
      let drawn = false
      let drawnFirst = false
      for (let zoom = from; zoom <= 12; zoom += 0.25) {
        const k = emDrawn(zoom, n.area) / em4
        if (shareOn(grid, land, n.lon, n.lat, { hx: base.hx * k, hy: base.hy * k }) > FIT_SHARE) {
          drawn = true
          if (zoom < from + 1) drawnFirst = true
        }
      }
      if (drawn) {
        s.brokenDrawn++
        s.drawnList.push(`${year} ${n.name}`)
        s.distinctDrawn.add(n.name)
      }
      if (drawnFirst) s.brokenDrawnFirst++
      // the test at the first shown zoom with more samples
      const fi = from - ZOOMS[0]
      if (shares[fi] <= FIT_SHARE) {
        const fine = shareOn(grid, land, n.lon, n.lat, boxes[fi], 160, 40)
        if (fine > FIT_SHARE) {
          s.fineFalse++
          s.fineList.push(`${year} ${n.name} ${(fine * 100).toFixed(2)} % at ${from}`)
        }
      }
      // the largest share at a tested zoom where the name shows
      for (const z of ZOOMS) if (z >= from) s.maxShare = Math.max(s.maxShare, shares[z - ZOOMS[0]])
      const em = emTested(ZOOMS[0], n.area)
      emWidths.set(`${key}|${n.name}|${n.area}|${n.lat}`, { w: (2 * base.hx) / em, h: (2 * base.hy) / (em * Math.cos((n.lat * Math.PI) / 180)) })
    }
    if (!collisions) continue
    // why: a model only. All names of the layer in one order by area, with the padding of the layer; no tiles, no other
    // layers. MapLibre places tile by tile and also places the country names in some styles.
    for (const z of ZOOMS) {
      const placed = []
      const now = new Set()
      const list = names.filter((n) => shownAt.has(n) && shownAt.get(n) <= z).sort((a, b) => b.area - a.area)
      for (const n of list) {
        const e = emWidths.get(`${key}|${n.name}|${n.area}|${n.lat}`)
        const px = nameSize(z, n.area)
        const hw = (e.w * px) / 2 + PADDING
        const hh = (e.h * px) / 2 + PADDING
        const x = mercatorX(n.lon, z)
        const y = mercatorY(n.lat, z)
        if (placed.every((b) => Math.abs(b.x - x) >= b.hw + hw || Math.abs(b.y - y) >= b.hh + hh)) {
          placed.push({ x, y, hw, hh })
          now.add(n)
        }
      }
      for (const n of placedBefore) {
        s.shownPairs++
        if (!now.has(n)) {
          s.collisionLost++
          s.lostList.push(`${year} ${n.name} (${n.area} km2) at ${z}`)
        }
      }
      placedBefore.clear()
      for (const n of now) placedBefore.add(n)
    }
  }
  console.error(`${year}: ${names.length} names`)
}

for (const [key, s] of Object.entries(sum)) {
  s.worst.sort((a, b) => b.share - a.share)
  const firstLater = s.worst.filter((w) => w.z === w.from + 1).length
  console.log(JSON.stringify({
    lettering: key, maxShare: s.maxShare, drawnList: s.drawnList, fineList: s.fineList, lostList: s.lostList, names: s.names, never: s.never, stale: s.stale, smallFirst4: s.smallFirst4,
    brokenTested: s.brokenTested, distinctNames: s.distinct.size, brokenFirstShown: s.brokenFirstShown, brokenByStep: s.brokenByStep, nextZoomBreaks: firstLater,
    brokenDrawn: s.brokenDrawn, distinctDrawn: s.distinctDrawn.size, brokenDrawnFirst: s.brokenDrawnFirst,
    steps: s.steps, increase: s.increase, fineFalse: s.fineFalse, stableDelay: s.stableDelay,
    collisionLost: s.collisionLost, shownPairs: s.shownPairs,
    worst: s.worst.slice(0, 12).map((w) => `${w.year} ${w.name} (${w.area} km2) fz ${w.fz} shows ${w.from}: ${(w.share * 100).toFixed(2)} % at ${w.z}`),
    names_list: [...s.distinct].sort().slice(0, 60),
  }, null, 1))
}

// The archives: at each tile zoom the tile that holds the point of a name must hold the name with its zooms.
if (!process.argv.includes('--skip-tiles')) {
  class FileSource {
    constructor(path) {
      this.path = path
    }

    getKey() {
      return this.path
    }

    async getBytes(offset, length) {
      const fd = openSync(this.path, 'r')
      const buffer = Buffer.alloc(length)
      const read = readSync(fd, buffer, 0, length, offset)
      closeSync(fd)
      return { data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + read) }
    }
  }
  const index = JSON.parse(readFileSync(join(bordersDir, 'index.json'), 'utf8'))
  const result = { years: 0, checks: 0, missing: 0, wrongValue: 0, wrongTile: 0, noEntry: 0, plabelsMissingFit: 0, extraYears: 0 }
  for (const entry of index) {
    if (entry.provinces && !entries.includes(entry.year)) result.extraYears++
    if (!entries.includes(entry.year)) continue
    if (entry.provinces !== `${entry.year}.provinces.json` || !entry.linesTiles || !existsSync(join(bordersDir, entry.linesTiles))) {
      result.noEntry++
      continue
    }
    result.years++
    const archive = new PMTiles(new FileSource(join(bordersDir, entry.linesTiles)), undefined, async (buffer, compression) => {
      if (compression !== 2) return buffer
      const out = gunzipSync(Buffer.from(buffer))
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.length)
    })
    const provinces = JSON.parse(readFileSync(join(bordersDir, `${entry.year}.provinces.json`), 'utf8'))
    const names = provinces.features.filter((f) => f.properties.k === 'plabel')
    const cache = new Map()
    for (const f of names) {
      const [lon, lat] = f.geometry.coordinates
      for (let z = 0; z <= 8; z++) {
        const n = 2 ** z
        const x = Math.floor(((lon + 180) / 360) * n)
        const y = Math.floor((mercatorY(lat, 0) / TILE_PX) * n)
        const key = `${z}/${x}/${y}`
        if (!cache.has(key)) {
          const tile = await archive.getZxy(z, x, y)
          let layer = null
          if (tile) {
            const bytes = new Uint8Array(tile.data)
            const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes
            layer = new VectorTile(new PbfReader(raw)).layers.lines ?? null
          }
          const labels = []
          for (let i = 0; layer && i < layer.length; i++) {
            const feature = layer.feature(i)
            if (feature.properties.k === 'plabel') labels.push({ properties: feature.properties, at: feature.loadGeometry()[0][0], extent: feature.extent })
          }
          cache.set(key, labels)
        }
        result.checks++
        const same = cache.get(key).filter((l) => l.properties.name === f.properties.name)
        if (same.length === 0) {
          result.missing++
          continue
        }
        const match = same.find((l) => l.properties.fz_ptolemaic === f.properties.fz_ptolemaic && l.properties.fz_mappa === f.properties.fz_mappa && l.properties.area === f.properties.area)
        if (!match) result.wrongValue++
        else if (!(match.at.x >= 0 && match.at.x < match.extent && match.at.y >= 0 && match.at.y < match.extent)) result.wrongTile++
      }
      if (typeof f.properties.fz_ptolemaic !== 'number' || typeof f.properties.fz_mappa !== 'number') result.plabelsMissingFit++
    }
  }
  console.log(JSON.stringify({ archives: result }))
}
