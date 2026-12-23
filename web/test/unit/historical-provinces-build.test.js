import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PMTiles } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { featureFilter } from '@maplibre/maplibre-gl-style-spec'
import { buildHistoricalProvinces, namesOffShape, provincesForSnapshot, reportLine } from '../../scripts/historical-provinces/build.mjs'
import { previewSvg } from '../../scripts/historical-provinces/preview.mjs'
import { tileBorders } from '../../scripts/borders/tiles.mjs'
import { buildEraStyle } from '../../src/era-styles/build.js'
import { ERA_DEFS } from '../../src/era-styles/index.js'

// why: the tests make no network request: every download goes through a fake fetch, and the data is a few synthetic
// areas a few degrees wide, so a grid of 0.01 degrees stays small
const dirs = []
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'histmap-hp-'))
  dirs.push(dir)
  return dir
}
let log
beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubEnv('HISTMAP_UA_CONTACT', '')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true })
})

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const ring = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]]
const rect = (w, s, e, n) => [ring(w, s, e, n)] // Polygon coordinates
const area = (name, ruler, ...box) => ({ type: 'Feature', properties: { k: 'area', name, ruler, c: 0 }, geometry: { type: 'Polygon', coordinates: rect(...box) } })
const shape = (...box) => ({ name: 'shape', version: 1, timestamp: '2026-01-01T00:00:00Z', polygons: [rect(...box)] }) // as loadOhm gives
const province = (id, extra) => ({ id, name: id[0].toUpperCase() + id.slice(1), en: id, from: 100, to: 200, ...extra })
const tableOf = (provinces, extra = {}) => ({ state: 'Test', rulers: ['Test'], provinces, ...extra })
const near = (actual, expected, relative = 0.01) => {
  expect(actual).toBeGreaterThan(expected * (1 - relative))
  expect(actual).toBeLessThan(expected * (1 + relative))
}
const plines = (features) => features.filter((f) => f.properties.k === 'pline')
const plabels = (features) => features.filter((f) => f.properties.k === 'plabel')

// The scene of most tests: two own areas 2 x 2 degrees (about 48,300 km2 each) with a gap between them, a client
// area of the state (its ruler is the state, its name is not) and an area of another ruler.
const AREAS = [
  area('Test', 'Test', 10, 10, 12, 12),
  area('Test', 'Test', 13, 10, 15, 12),
  area('Clientia', 'Test', 10, 13, 12, 14),
  area('Other', 'Other', 15, 10, 17, 12),
]
const SHAPES = new Map([
  [101, shape(10, 10, 11, 12)], // the west half of the first area
  [102, shape(11, 10, 12, 12)], // its east half: the two shapes meet along 11 degrees east
  [103, shape(30, 10, 31, 11)], // far from every area
])
const SCENE = tableOf([
  province('alpha', { ohm: [101] }),
  province('beta', { ohm: [102] }),
  province('west', { seeds: [[13.5, 11]] }),
  province('east', { seeds: [[14.5, 11]] }),
  province('far', { seeds: [[20, 11]] }), // 5 degrees east of the second area
  province('miss', { ohm: [103] }),
  province('short', { seeds: [[11, 13.5]], maxKm: 20 }), // in the client area, which it opens
])
const run = (extra = {}) => provincesForSnapshot({ table: SCENE, year: 150, areas: AREAS, ohm: SHAPES, ...extra })
const at = (feature) => feature.geometry.coordinates

describe('provincesForSnapshot', () => {
  it('gives lines with and without the flag, and a name for each province of 2,000 km2 and more', () => {
    const { features } = run()
    const lines = plines(features)
    expect(lines).toHaveLength(2)
    const sourced = lines.filter((f) => f.properties.a === undefined)
    const computed = lines.filter((f) => f.properties.a === 1)
    expect(sourced).toHaveLength(1)
    expect(computed).toHaveLength(1)
    // two exact shapes meet along 11 degrees east; the capitals 13.5 and 14.5 split the second area half way
    for (const [line, lon] of [[sourced[0], 11], [computed[0], 14]]) {
      expect(line.geometry.type).toBe('LineString')
      for (const [x] of at(line)) expect(Math.abs(x - lon)).toBeLessThan(0.03)
      const lats = at(line).map(([, y]) => y)
      expect(Math.min(...lats)).toBeLessThan(10.03)
      expect(Math.max(...lats)).toBeGreaterThan(11.97)
    }
    // one name per province over 2,000 km2, with the table name, in table order; 'short' (about 1,250 km2) has none
    const names = plabels(features)
    expect(names.map((f) => f.properties.name)).toEqual(['Alpha', 'Beta', 'West', 'East'])
    for (const f of names) {
      expect(f.geometry.type).toBe('Point')
      near(f.properties.area, 24166, 0.02) // the line between west and east leaves 101 columns to one and 99 to the other
      expect(Object.keys(f.properties).sort()).toEqual(['area', 'fz_mappa', 'fz_ptolemaic', 'k', 'name'])
    }
    // the first zoom at which each name has room, in each lettering: at zoom 4 the box of EAST in capitals (1.48 degrees
    // wide, at 14.5 degrees east) runs 0.24 degrees over the area 'Other' (from 15 degrees east), at zoom 5 (0.84
    // degrees) it does not; East in the italics is 0.94 degrees wide at zoom 4 and has room there
    expect(names.map((f) => [f.properties.fz_ptolemaic, f.properties.fz_mappa])).toEqual([[4, 4], [4, 4], [4, 4], [5, 4]])
    // each name lies in its province, on the middle line of the 1 x 2 degree region
    const [alpha, beta, west, east] = names.map((f) => at(f))
    for (const [point, lon] of [[alpha, 10.5], [beta, 11.5], [west, 13.5], [east, 14.5]]) {
      expect(Math.abs(point[0] - lon)).toBeLessThan(0.02)
      expect(point[1]).toBeGreaterThan(10.4)
      expect(point[1]).toBeLessThan(11.6)
    }
    // coordinates are rounded to 0.001 degrees: no more than 3 decimals in the file (a cell centre such as 10.505 is
    // 10.505000000000001 in floating point before it is rounded)
    for (const f of features) expect(JSON.stringify(f.geometry.coordinates)).not.toMatch(/\.\d{4,}/)
  })

  it('report lists unplaced and empty provinces', () => {
    const { report } = run()
    expect(report.year).toBe(150)
    expect(report.state).toBe('Test')
    expect(report.unplaced).toEqual(['far']) // its seed is 5 degrees outside the area: no cell within 60 cells
    expect(report.empty).toEqual(['far', 'miss']) // no cell at all: the seed was not placed, and the shape misses the area
    expect(report.capped).toEqual(['short']) // 20 km in an area that goes on
    expect(report.snapped).toEqual([])
    expect(report.seedOutside).toEqual([]) // a province with a shape and no seed, and one with a seed and no shape: nothing to check
    expect(report.active).toBe(7)
    expect(report.placed).toBe(5)
    expect(report.labels).toBe(4)
    expect(report.areas.far).toBe(0)
    expect(report.areas.miss).toBe(0)
    expect(report.areas.short).toBeGreaterThan(500) // a disc of about 20 km
    expect(report.areas.short).toBeLessThan(2000)
    near(report.areas.alpha, 24166)
    near(report.areas.east, 24166, 0.02)
  })

  it('reports the empty share of the area and the length of the lines', () => {
    const { report } = run()
    // the area is the two own areas and the client area, about 120,600 km2; the client area but 'short' is empty
    near(report.domainKm2, 120600, 0.01)
    near(report.emptyShare, 0.188, 0.05)
    // each line is 2 degrees of latitude (221 km) long
    near(report.km.sourced, 221, 0.03)
    near(report.km.approx, 221, 0.03)
  })

  it('opens a client area only through the seed of an active province', () => {
    const without = tableOf(SCENE.provinces.filter((p) => p.id !== 'short'))
    const { report } = run({ table: without })
    // the client area (about 23,900 km2) is out of the area; with it in, the report above has 120,600 km2
    near(report.domainKm2, 96660, 0.01)
    expect(report.active).toBe(6)
  })

  it('gives no features for a year without an active province or without an area of the state', () => {
    const early = run({ year: 50 })
    expect(early.features).toEqual([])
    expect(early.report.active).toBe(0)
    expect(early.report.placed).toBe(0)
    expect(early.report.empty).toEqual([]) // no province is active: none is without a cell
    expect(early.report.areas).toEqual({})
    const ids = SCENE.provinces.map((p) => p.id)
    const elsewhere = run({ areas: [area('Other', 'Other', 10, 10, 12, 12)] })
    expect(elsewhere.features).toEqual([])
    expect(elsewhere.report.active).toBe(7)
    expect(elsewhere.report.placed).toBe(0)
    expect(elsewhere.report.domainKm2).toBe(0)
    // every active province is without a cell, and the report says so (else a snapshot that lost its area, by a ruler
    // that is not in the table, would show in no list)
    expect(elsewhere.report.empty).toEqual(ids)
    expect(Object.keys(elsewhere.report.areas)).toEqual(ids)
    expect(Object.values(elsewhere.report.areas).every((km2) => km2 === 0)).toBe(true)
    expect(elsewhere.report.unplaced).toEqual([])
  })

  it('lists every active province as empty also when the area of the state has no cell', () => {
    // an area of the state that is smaller than one cell: the area exists, no cell centre lies in it
    const tiny = run({ areas: [area('Test', 'Test', 10, 10, 10.001, 10.001)] })
    expect(tiny.features).toEqual([])
    expect(tiny.report.domainKm2).toBe(0)
    expect(tiny.report.placed).toBe(0)
    expect(tiny.report.empty).toEqual(SCENE.provinces.map((p) => p.id))
    expect(Object.values(tiny.report.areas)).toEqual([0, 0, 0, 0, 0, 0, 0])
  })

  it('accepts the areas as a FeatureCollection too', () => {
    const { features } = run({ areas: { type: 'FeatureCollection', features: AREAS } })
    expect(plabels(features)).toHaveLength(4)
  })

  it('a shape spreads at most 50 km, a seed 800 km or its maxKm', () => {
    // a strip 12 x 1 degrees: a seed at the west end, and an exact shape at the east end
    const strip = [area('Test', 'Test', 10, 10, 22, 11)]
    const ohm = new Map([[201, shape(21, 10, 22, 11)]])
    const table = (extra) => tableOf([province('long', { seeds: [[10.5, 10.5]], ...extra }), province('edge', { ohm: [201] })])
    const { report } = provincesForSnapshot({ table: table(), year: 150, areas: strip, ohm })
    // 800 km is about 7.3 degrees: from 10 to 17.8 degrees east, about 93,000 km2 (the corners of the strip are a bit shorter)
    expect(report.areas.long).toBeGreaterThan(88000)
    expect(report.areas.long).toBeLessThan(97000)
    // the shape (12,102 km2) and 50 km (0.45 degrees) west of it
    near(report.areas.edge, 17550, 0.03)
    expect(report.capped).toEqual(['long', 'edge'])
    const short = provincesForSnapshot({ table: table({ maxKm: 300 }), year: 150, areas: strip, ohm })
    expect(short.report.areas.long).toBeGreaterThan(36000)
    expect(short.report.areas.long).toBeLessThan(42000)
    // maxKm does not change the limit of a shape
    const shaped = provincesForSnapshot({ table: tableOf([province('edge', { ohm: [201], maxKm: 5000 })]), year: 150, areas: strip, ohm })
    near(shaped.report.areas.edge, 17550, 0.03)
  })

  it('a group of modern units is a shape whose lines are approximate, also next to its own cells', () => {
    const units = { polygonsOf: (code) => ({ 'XX-1': [rect(10, 10, 11, 12)], 'XX-2': [rect(11, 10, 11.5, 12)], 'XX-3': [rect(11.5, 10, 12, 12)] })[code] }
    const table = tableOf([province('alpha', { units: ['XX-1'] }), province('beta', { units: ['XX-2', 'XX-3'] })])
    const { features, report } = provincesForSnapshot({ table, year: 150, areas: AREAS, ohm: SHAPES, units })
    const [line, ...more] = plines(features)
    expect(more).toEqual([])
    expect(line.properties).toEqual({ k: 'pline', a: 1 })
    for (const [lon] of line.geometry.coordinates) expect(lon).toBeCloseTo(11, 1)
    expect(report.placed).toBe(2)
    expect(report.km.sourced).toBe(0)
    // next to an exact shape the line is sourced
    const mixed = tableOf([province('alpha', { ohm: [101] }), province('beta', { units: ['XX-2', 'XX-3'] })])
    expect(plines(provincesForSnapshot({ table: mixed, year: 150, areas: AREAS, ohm: SHAPES, units }).features).map((f) => f.properties)).toEqual([{ k: 'pline' }])
    expect(() => provincesForSnapshot({ table, year: 150, areas: AREAS, ohm: SHAPES })).toThrow('province "alpha": the modern units are not loaded')
  })

  it('in an "across" table a unit lies on the land of every state, with its outer line', () => {
    // one state 4 x 4 degrees and its neighbour; the unit lies in the first one and in a strip of the second
    const areas = [area('One', 'One', 10, 10, 14, 14), area('Two', 'Two', 14, 10, 18, 14)]
    const ohm = new Map([[201, shape(12, 11, 15, 13)]])
    const table = tableOf([province('circle', { ohm: [201] })], { rulers: ['Nobody'], across: true })
    const { features, report } = provincesForSnapshot({ table, year: 150, areas, ohm })
    expect(report).toMatchObject({ placed: 1, emptyShare: 0 })
    expect(plabels(features).map((f) => f.properties.name)).toEqual(['Circle'])
    const lines = plines(features)
    expect(lines.length).toBeGreaterThan(0)
    // the outer line is that of the shape, and it is sourced
    for (const f of lines) expect(f.properties).toEqual({ k: 'pline' })
    const lons = lines.flatMap((f) => f.geometry.coordinates.map(([lon]) => lon))
    expect(Math.min(...lons)).toBeCloseTo(12, 0)
    expect(Math.max(...lons)).toBeCloseTo(15, 0)
    // without `across` the unit has no land: the table has no state here
    expect(provincesForSnapshot({ table: { ...table, across: false }, year: 150, areas, ohm }).features).toEqual([])
  })

  it('the line along a bridge is approximate', () => {
    const table = tableOf([province('alpha', { ohm: [101] }), province('beta', { ohm: [102] })], { bridges: { 101: [[[11, 9], [11, 13]]] } })
    const { features } = provincesForSnapshot({ table, year: 150, areas: AREAS, ohm: SHAPES })
    expect(plines(features).map((f) => f.properties)).toEqual([{ k: 'pline', a: 1 }])
  })

  it('lets the first province keep a cell that two shapes cover, and keeps every shape inside the area', () => {
    const table = tableOf([province('first', { ohm: [301] }), province('second', { ohm: [302] })])
    const ohm = new Map([
      [301, shape(10, 10, 11.5, 12)],
      [302, shape(11, 8, 13, 14)], // reaches 1 and 2 degrees beyond the area on every side but the west
    ])
    const { features, report } = provincesForSnapshot({ table, year: 150, areas: [AREAS[0]], ohm })
    near(report.areas.first, 36249, 0.01) // 1.5 x 2 degrees
    near(report.areas.second, 12083, 0.01) // 0.5 x 2 degrees: the part of the shape that is in the area and not first's
    // no cell outside the area is named, so the two regions fill the area
    near(report.areas.first + report.areas.second, report.domainKm2, 0.001)
    expect(report.emptyShare).toBeLessThan(0.001)
    for (const f of features) {
      for (const [x, y] of f.geometry.type === 'Point' ? [at(f)] : at(f)) {
        expect(x).toBeGreaterThanOrEqual(9.999)
        expect(x).toBeLessThanOrEqual(12.001)
        expect(y).toBeGreaterThanOrEqual(9.999)
        expect(y).toBeLessThanOrEqual(12.001)
      }
    }
    // the shapes meet along 11.5 degrees east: a sourced line
    expect(plines(features).map((f) => f.properties.a)).toEqual([undefined])
  })

  it('moves a capital on the coast into the area and says how far', () => {
    const table = tableOf([province('coast', { seeds: [[9.95, 11]] })]) // 5 cells (0.05 degrees) west of the area
    const { report, features } = provincesForSnapshot({ table, year: 150, areas: [AREAS[0]], ohm: new Map() })
    expect(report.snapped).toHaveLength(1)
    expect(report.snapped[0].id).toBe('coast')
    expect(report.snapped[0].km).toBeCloseTo(5.5, 5)
    expect(report.unplaced).toEqual([])
    expect(plabels(features)).toHaveLength(1)
  })

  it('gives a seed that falls on the cell of an earlier seed the next free cell', () => {
    const table = tableOf([province('a', { seeds: [[11, 11]] }), province('b', { seeds: [[11, 11]] })])
    const { report } = provincesForSnapshot({ table, year: 150, areas: [AREAS[0]], ohm: new Map() })
    expect(report.empty).toEqual([])
    expect(report.unplaced).toEqual([])
    expect(report.snapped).toEqual([{ id: 'b', km: 1.1 }])
  })

  it('reports a province with a seed that is placed and a seed that is not as unplaced, not as empty', () => {
    // Corsica of the Roman provinces: the capital is in the area, the second seed is far away
    const table = tableOf([province('islands', { seeds: [[11, 11], [20, 11]] })])
    const { report } = provincesForSnapshot({ table, year: 150, areas: [AREAS[0]], ohm: new Map() })
    expect(report.unplaced).toEqual(['islands'])
    expect(report.empty).toEqual([])
    expect(report.placed).toBe(1)
  })

  it('a barrier line holds the border between two provinces, as a sourced line', () => {
    const table = tableOf(
      [province('a', { seeds: [[10.5, 10.5]] }), province('b', { seeds: [[11.5, 10.5]] })],
      { barriers: [{ from: 100, to: 200, set: 'awmc-200' }] },
    )
    const areas = [area('Test', 'Test', 10, 10, 12, 11)]
    const barriers = { 'awmc-200': [[[11.3, 9], [11.3, 12]]], 'awmc-late': [] }
    const held = provincesForSnapshot({ table, year: 150, areas, ohm: new Map(), barriers })
    expect(plines(held.features)).toHaveLength(1)
    expect(held.features[0].properties).toEqual({ k: 'pline' })
    for (const [x] of at(held.features[0])) expect(Math.abs(x - 11.3)).toBeLessThan(0.03)
    // outside the period of the set there is no barrier: the line is half way between the capitals, and computed
    const free = provincesForSnapshot({ table: { ...table, barriers: [{ from: 300, to: 400, set: 'awmc-200' }] }, year: 150, areas, ohm: new Map(), barriers })
    expect(plines(free.features)).toHaveLength(1)
    expect(free.features[0].properties).toEqual({ k: 'pline', a: 1 })
    for (const [x] of at(free.features[0])) expect(Math.abs(x - 11)).toBeLessThan(0.03)
    // a table that names a set the caller did not load is a mistake
    expect(() => provincesForSnapshot({ table, year: 150, areas, ohm: new Map() })).toThrow(/awmc-200/)
  })

  it('moves a seed that lies on a barrier line off the line, so that it does not take land across the line', () => {
    // the line at 11.008 degrees east is drawn on the cells from 11.00 to 11.02; the seed of 'a' lies on it, one cell
    // east of the west face; 'b' has its seed in the east face
    const table = tableOf(
      [province('a', { seeds: [[11.002, 10.5]] }), province('b', { seeds: [[12.5, 10.5]] })],
      { barriers: [{ from: 100, to: 200, set: 'awmc-200' }] },
    )
    const areas = [area('Test', 'Test', 10, 10, 13, 11)]
    const barriers = { 'awmc-200': [[[11.008, 9], [11.008, 12]]], 'awmc-late': [] }
    const { report, features } = provincesForSnapshot({ table, year: 150, areas, ohm: new Map(), barriers })
    // the seed moves one cell west, off the line, and the report says so
    expect(report.snapped).toEqual([{ id: 'a', km: 1.1 }])
    // 'a' keeps the west face (1 x 1 degrees, about 12,100 km2) and the cells of the line; a fill that started on the
    // line would cross into the east face without the penalty and take it up to half way to the seed of 'b'
    near(report.areas.a, 12340, 0.02)
    near(report.areas.b, 23960, 0.02)
    // so the only line between them is the barrier: sourced, at 11.01 degrees east
    expect(plines(features)).toHaveLength(1)
    expect(plines(features)[0].properties).toEqual({ k: 'pline' })
    for (const [x] of at(plines(features)[0])) expect(Math.abs(x - 11.01)).toBeLessThan(0.03)
  })

  it('stops at a shape that was not loaded', () => {
    expect(() => run({ ohm: new Map() })).toThrow(/101/)
  })

  it('reports a province whose seed is outside its own shape', () => {
    // with a shape and seeds, the shape is used and the seeds are only checked against it
    const ohm = new Map([
      [101, shape(10, 10, 11, 12)],
      [102, shape(11, 10, 12, 12)],
      [104, shape(13, 10, 13.5, 12)],
      [106, shape(13.5, 10, 14, 12)],
      [105, { polygons: [[ring(14, 10, 15, 12), ring(14.4, 10.4, 14.6, 10.6)]] }], // a shape with a hole
      [107, shape(10, 13, 12, 14)], // the client area
    ])
    const table = tableOf([
      province('inside', { ohm: [101], seeds: [[10.5, 11]] }),
      province('outside', { ohm: [102], seeds: [[10.5, 11]] }), // the seed is in the shape of 'inside'
      province('parts', { ohm: [104, 106], seeds: [[13.75, 11]] }), // in the second of its two relations: inside
      province('hole', { ohm: [105], seeds: [[14.5, 10.5]] }), // in the hole of its shape: outside
      province('partly', { ohm: [107], seeds: [[11, 13.5], [11, 12.5]] }), // one seed inside and one outside: listed once
    ])
    const { report } = provincesForSnapshot({ table, year: 150, areas: AREAS, ohm })
    expect(report.seedOutside).toEqual(['outside', 'hole', 'partly'])
    // the check changes nothing else: all five provinces have their cells
    expect(report.empty).toEqual([])
    expect(report.unplaced).toEqual([])
    expect(report.placed).toBe(5)
  })

  it('checks the seeds against the shape also in a snapshot where the state has no area', () => {
    const table = tableOf([
      province('inside', { ohm: [101], seeds: [[10.5, 11]] }),
      province('outside', { ohm: [102], seeds: [[10.5, 11]] }),
    ])
    const { features, report } = provincesForSnapshot({ table, year: 150, areas: [area('Other', 'Other', 10, 10, 12, 12)], ohm: SHAPES })
    expect(features).toEqual([])
    expect(report.empty).toEqual(['inside', 'outside'])
    expect(report.seedOutside).toEqual(['outside'])
    // a shape that was not loaded stops the check there too
    expect(() => provincesForSnapshot({ table, year: 150, areas: [area('Other', 'Other', 10, 10, 12, 12)], ohm: new Map() })).toThrow(/101/)
  })

  it('lists a name that lies outside its own exact shape, and not a name inside it', () => {
    // 'strip' has a shape 0.1 degrees wide on the east edge of the first area; 'inside' holds the west half; the land
    // between them is no one's, so 'strip' spreads 50 km west and the middle of its region is outside its shape
    const ohm = new Map([[401, shape(10, 10, 11, 12)], [402, shape(11.9, 10, 12, 12)]])
    const table = tableOf([province('inside', { ohm: [401] }), province('strip', { ohm: [402] }), province('west', { seeds: [[13.5, 11]] })])
    const { features, report } = provincesForSnapshot({ table, year: 150, areas: AREAS, ohm })
    const name = (id) => at(plabels(features).find((f) => f.properties.name === id[0].toUpperCase() + id.slice(1)))
    expect(name('strip')[0]).toBeLessThan(11.9) // the name is drawn in the spread of the shape
    expect(name('inside')[0]).toBeLessThan(11) // in its shape
    expect(report.labelOutside).toEqual([{ id: 'strip', on: null }])
    // the other lists do not change
    expect(report.empty).toEqual([])
    expect(report.labels).toBe(3)
    // a snapshot whose names are in their shapes lists none
    expect(run().report.labelOutside).toEqual([])
    expect(run({ year: 50 }).report.labelOutside).toEqual([])
  })

  it('does not list a name on a cell of its own shape that the shape of a later province covers too', () => {
    // the shapes overlap from 10.5 to 11 degrees east; 'first' comes first in the table, so it keeps those cells, and
    // its name (at 10.5 degrees) lies on the exact shape of 'second' but on its own land
    const ohm = new Map([[401, shape(10, 10, 11, 12)], [402, shape(10.45, 10, 12, 12)]])
    const table = tableOf([province('first', { ohm: [401] }), province('second', { ohm: [402] })])
    const { features, report } = provincesForSnapshot({ table, year: 150, areas: [AREAS[0]], ohm })
    const first = at(plabels(features).find((f) => f.properties.name === 'First'))
    expect(first[0]).toBeGreaterThan(10.45)
    expect(report.labelOutside).toEqual([])
  })

  it('namesOffShape lists a name on a cell that another province holds, with that province', () => {
    const active = [province('own', { ohm: [401] }), province('other', { ohm: [402] }), province('seeded', { seeds: [[11, 11]] })]
    const shapes = new Map([[401, [rect(10, 10, 11, 12)]], [402, [rect(11, 10, 12, 12)]]])
    const shapeOf = (p) => p.ohm.flatMap((id) => shapes.get(id))
    // holder: the index (in active) of the province whose exact shape holds the cell of the point, or -1
    const holder = ([lon]) => (lon < 11 ? 0 : lon < 12 ? 1 : -1)
    const off = (names) => namesOffShape({ active, names, shapeOf, holder })
    // in its own shape, on its own cell: not listed
    expect(off([{ index: 0, point: [10.5, 11] }])).toEqual([])
    // a name on a cell that the shape of another province holds: listed with that province
    expect(off([{ index: 2, point: [11.5, 11] }])).toEqual([{ id: 'seeded', on: 'other' }])
    expect(off([{ index: 0, point: [11.5, 11] }])).toEqual([{ id: 'own', on: 'other' }])
    // outside its own shape on land that no shape holds: listed without a province
    expect(off([{ index: 1, point: [12.5, 11] }])).toEqual([{ id: 'other', on: null }])
    // a seed province on land that no shape holds: not listed
    expect(off([{ index: 2, point: [12.5, 11] }])).toEqual([])
    // the names keep the order they come in
    expect(off([{ index: 1, point: [12.5, 11] }, { index: 2, point: [10.5, 11] }])).toEqual([{ id: 'other', on: null }, { id: 'seeded', on: 'own' }])
  })

  it('the report line names a name on the shape of another province with that province', () => {
    // the build gives `on` null (its fill never enters a fixed cell), so the text of the guard is tested here
    const report = {
      year: 400, state: 'Test', active: 3, placed: 3, labels: 3, km: { sourced: 1000, approx: 234 }, domainKm2: 50000,
      emptyShare: 0.012, snapped: [], unplaced: [], seedOutside: [], empty: [], capped: [],
      labelOutside: [{ id: 'own', on: 'other' }, { id: 'strip', on: null }], noRoom: [],
    }
    expect(reportLine(report, 0.25)).toBe(
      '400 Test: 3 of 3 provinces placed; 3 names; lines 1,234 km (1,000 sourced, 234 approximate); 1.2 % of the area ' +
        'without a province; 0.3 s; names off their shape: own (on the shape of other), strip (outside its shape)',
    )
  })

  it('refuses an area so large that its grid would not fit in memory', () => {
    // 100 x 100 degrees at 0.01 degrees are 100 million cells
    const huge = [area('Test', 'Test', -60, -40, 40, 60)]
    expect(() => run({ areas: huge })).toThrow(/cells/)
  })

  it('works on a coarser grid when asked', () => {
    const { features, report } = run({ res: 0.05 })
    expect(plabels(features)).toHaveLength(4)
    near(report.areas.alpha, 24166, 0.03)
    expect(report.unplaced).toEqual(['far'])
  })
})

// A picture of cells, 0.01 degrees each, one exact shape per letter; the area of the state is the picture.
function picture(...rows) {
  const top = 10 + 0.01 * rows.length
  const letters = [...new Set(rows.join(''))]
  const ohm = new Map()
  const provinces = letters.map((letter, k) => {
    const polygons = []
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === letter) polygons.push(rect(10 + 0.01 * x, top - 0.01 * (y + 1), 10 + 0.01 * (x + 1), top - 0.01 * y))
    })
    ohm.set(100 + k, { polygons })
    return province(letter.toLowerCase(), { ohm: [100 + k] })
  })
  return { table: tableOf(provinces), areas: [area('Test', 'Test', 10, 10, 10 + 0.01 * rows[0].length, top)], ohm }
}
const runPicture = (...rows) => provincesForSnapshot({ year: 150, ...picture(...rows) })
const closed = (coordinates) => coordinates[0][0] === coordinates.at(-1)[0] && coordinates[0][1] === coordinates.at(-1)[1]

describe('provincesForSnapshot lines', () => {
  it('draws a line once when two chains of cells between the same corners come to the same line', () => {
    // C is one cell with a junction at its north-west and at its south-east corner; the way round it by the north-east
    // and the way by the south-west both simplify to the diagonal of the cell
    const { features } = runPicture('YYY', 'ZCY', 'ZZZ')
    const lines = plines(features).map((f) => at(f))
    expect(lines).toHaveLength(3)
    const diagonal = lines.filter((c) => c.length === 2 && c.some(([x]) => x === 10.01) && c.some(([x]) => x === 10.02) && c.some(([, y]) => y === 10.02) && c.some(([, y]) => y === 10.01))
    expect(diagonal).toHaveLength(1)
  })

  it('leaves out the ring around an enclave of a few cells, and keeps the ring around a larger one', () => {
    const small = runPicture('YYY', 'YCY', 'YYY') // a ring of 4.4 km
    expect(plines(small.features)).toEqual([])
    expect(small.report.km).toEqual({ sourced: 0, approx: 0 })
    const rows = Array.from({ length: 15 }, (_, y) => Array.from({ length: 15 }, (_, x) => (x >= 2 && x < 13 && y >= 2 && y < 13 ? 'I' : 'O')).join(''))
    const large = runPicture(...rows) // a ring of 11 x 11 cells, 48 km before the corners are cut
    const lines = plines(large.features).map((f) => at(f))
    expect(lines).toHaveLength(1)
    expect(closed(lines[0])).toBe(true)
    near(large.report.km.sourced, 40, 0.1) // two rounds of corner cutting leave about 85 % of a square
    // the sum of the lengths is of the lines that are drawn
    expect(large.report.km.approx).toBe(0)
  })
})

// The room of the names (design spec section 6.7): a name gets, for each lettering of the era styles, the first zoom
// of 4 to 8 at which at most 5 % of its text box lies on the land of another area of the snapshot; 99 when there is
// none (`fz_ptolemaic`, `fz_mappa`). The box of ALPHA (4.095 em in Cinzel capitals) on a strip of about 36,900 km2
// (11.82 px at zoom 5) is 2.1 degrees wide at zoom 4, 1.21 at zoom 5, 0.67 at zoom 6 and 0.37 at zoom 7; that of Alpha
// in the Mappa italics (2.657 em) is 0.78 degrees wide at zoom 5 and 0.44 at zoom 6.
describe('provincesForSnapshot name room', () => {
  // a strip 0.5 degrees wide (west to east) and 6 degrees long, all one province, its name at 10.245 degrees east
  const strip = area('Test', 'Test', 10, 0, 10.5, 6)
  const table = tableOf([province('alpha', { seeds: [[10.25, 3]] })])
  const nameOf = (areas, t = table) => plabels(provincesForSnapshot({ table: t, year: 150, areas, ohm: new Map() }).features)[0]
  const fitsOf = (areas, t) => {
    const { fz_ptolemaic: ptolemaic, fz_mappa: mappa } = nameOf(areas, t).properties
    return { ptolemaic, mappa }
  }
  // two areas of the same name and ruler, west and east of the strip
  const sides = (name, ruler) => [area(name, ruler, 8, -2, 10, 8), area(name, ruler, 10.5, -2, 12.5, 8)]
  const namesFilter = (era) => featureFilter(
    buildEraStyle(ERA_DEFS[era], { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' }).layers
      .find((l) => l.id === 'historical-province-names').filter,
    'layers[0].filter',
  )

  it('a narrow strip between the land of two states has no name at zoom 5 and a name at zoom 7', () => {
    const name = nameOf([strip, ...sides('West', 'West')])
    // at zoom 6 a quarter of the box in capitals lies on the land on either side, at zoom 7 none; the narrower box in
    // italics has room at zoom 6
    expect(name.properties.fz_ptolemaic).toBe(7)
    expect(name.properties.fz_mappa).toBe(6)
    // the names layer of each era style shows it from the zoom of its own lettering
    const shown = (era) => [5, 6, 7, 8].map((zoom) => namesFilter(era).filter({ zoom }, { type: 1, properties: name.properties }))
    expect(shown('ptolemaic')).toEqual([false, false, true, true])
    expect(shown('mappa')).toEqual([false, true, true, true])
  })

  it('the sea does not count: the same strip between the sea has room from zoom 4', () => {
    expect(fitsOf([strip])).toEqual({ ptolemaic: 4, mappa: 4 })
  })

  it('counts unclaimed land, a people and a client area that no seed opens as the land of another area', () => {
    expect(fitsOf([strip, ...sides(null, null)])).toEqual({ ptolemaic: 7, mappa: 6 })
    expect(fitsOf([strip, ...sides('Sarmatians', null)])).toEqual({ ptolemaic: 7, mappa: 6 })
    // a client area: its ruler is the state, its name is not; no seed of an active province lies in it
    expect(fitsOf([strip, ...sides('Westia', 'Test')])).toEqual({ ptolemaic: 7, mappa: 6 })
  })

  it('takes the land of the state as its own where another area overlaps it', () => {
    // 'Big' covers the strip and 0.2 degrees on each side: the boxes run over its land beside the strip until they lie
    // on the strip, which is the state's
    expect(fitsOf([strip, area('Big', 'Big', 9.8, -2, 10.7, 8)])).toEqual({ ptolemaic: 7, mappa: 6 })
  })

  it('gives each lettering its own zoom: the one line of the italics is wider, the two lines of the capitals higher', () => {
    // SYRIA PRIMA in capitals is two lines, 3.93 x 2.4 em; Syria Prima in the italics one line, 5.39 x 1.2 em
    const t = tableOf([province('syria', { name: 'Syria Prima', seeds: [[10.2, 3]] })])
    // a strip 0.4 degrees wide (name at 10.195 degrees east), the land of 'West' on both sides: at zoom 7 the capitals
    // are 0.35 degrees wide and have room, the italics 0.48 degrees wide and have not; at zoom 8 they are 0.24 wide
    const narrow = area('Test', 'Test', 10, 0, 10.4, 6)
    expect(fitsOf([narrow, area('West', 'West', 8, -2, 10, 8), area('West', 'West', 10.4, -2, 12.4, 8)], t)).toEqual({ ptolemaic: 7, mappa: 8 })
    // a strip 0.08 degrees high (name at 0.045 degrees north), the land of 'West' north and south of it: at zoom 8 the
    // capitals are 0.103 degrees high and never have room, the italics 0.051 degrees high and have it
    const low = area('Test', 'Test', 10, 0, 16, 0.08)
    const lowTable = tableOf([province('syria', { name: 'Syria Prima', seeds: [[13, 0.04]] })])
    expect(fitsOf([low, area('West', 'West', 8, -2, 18, 0), area('West', 'West', 8, 0.08, 18, 2)], lowTable)).toEqual({ ptolemaic: 99, mappa: 8 })
  })

  it('sees the land of another area past the grid of the fill', () => {
    // the area of the state is 1 x 3 degrees, 10 to 11 degrees east: the grid of the fill ends at 12 degrees east. The
    // box of MAURETANIA (8.495 em) at zoom 4 is 4.4 degrees wide, at 10.495 degrees east: it runs 0.4 degrees over the
    // land of 'Other' from 12.3 degrees east; at zoom 5 it is 2.5 degrees wide and has room. Mauretania in the italics
    // (5.373 em) is 2.8 degrees wide at zoom 4 and has room there.
    const own = area('Test', 'Test', 10, 10, 11, 13)
    const t = tableOf([province('mauretania', { seeds: [[10.5, 11.5]] })])
    expect(fitsOf([own, area('Other', 'Other', 12.3, 5, 20, 18)], t)).toEqual({ ptolemaic: 5, mappa: 4 })
    expect(fitsOf([own], t)).toEqual({ ptolemaic: 4, mappa: 4 })
  })

  it('gives a name with no room up to zoom 8 the zoom 99, and the report lists it with its letterings', () => {
    // a strip 0.1 degrees wide: at zoom 8 the box of ALPHA is 0.18 degrees wide, that of Alpha 0.11
    const thin = [area('Test', 'Test', 10, 0, 10.1, 6), area('West', 'West', 8, -2, 10, 8), area('East', 'East', 10.1, -2, 12.1, 8)]
    const t = tableOf([province('alpha', { seeds: [[10.05, 3]] })])
    const { features, report } = provincesForSnapshot({ table: t, year: 150, areas: thin, ohm: new Map() })
    expect(plabels(features)[0].properties).toMatchObject({ fz_ptolemaic: 99, fz_mappa: 99 })
    expect(report.noRoom).toEqual([{ id: 'alpha', letterings: ['ptolemaic', 'mappa'] }])
    expect(reportLine(report, 0.1)).toMatch(/; no room for the name up to zoom 8: alpha \(ptolemaic, mappa\)$/)
    // a name with room is not listed
    expect(provincesForSnapshot({ table, year: 150, areas: [strip], ohm: new Map() }).report.noRoom).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// buildHistoricalProvinces

const BUILD_TABLE = tableOf([
  province('alpha', { qid: 'Q7', ohm: [101], from: 80 }),
  province('west', { qid: 'Q2', seeds: [[13.5, 11]], from: 80 }),
  province('east', { seeds: [[14.5, 11]], from: 80 }),
  province('far', { seeds: [[20, 11]], from: 80 }),
])
const BARRIER_TABLE = {
  ...BUILD_TABLE,
  barriers: [{ from: 0, to: 300, set: 'awmc-200' }, { from: 300, to: 1000, set: 'awmc-late' }],
}
const YEARS = [50, 100, 117, 500]

// two AWMC files of one line each
const AWMC = {
  'awmc-200': Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[14, 9], [14, 13]] } }] })),
  'awmc-late': Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[11, 9], [11, 13]] } }] })),
}
const PINS = { 'awmc-200': sha256(AWMC['awmc-200']), 'awmc-late': sha256(AWMC['awmc-late']) }

/** A fetch that answers the Overpass request of relations (a box each) and the two AWMC downloads; records its calls. */
function fakeFetch(boxes = { 101: [10, 10, 11, 12] }) {
  const calls = []
  const fetch = async (url, init = {}) => {
    calls.push(String(url))
    if (String(url).includes('raw.githubusercontent.com')) return new Response(AWMC[String(url).includes('post_diocletian') ? 'awmc-late' : 'awmc-200'], { status: 200 })
    const query = decodeURIComponent(String(init.body).replace(/^data=/, ''))
    const ids = /relation\(id:([\d,]+)\)/.exec(query)[1].split(',').map(Number)
    const elements = ids.filter((id) => boxes[id]).map((id) => ({
      type: 'relation',
      id,
      version: 3,
      timestamp: '2026-02-03T04:05:06Z',
      tags: { name: `Shape ${id}` },
      members: [{ type: 'way', ref: id * 10, role: 'outer', geometry: ring(...boxes[id]).map(([lon, lat]) => ({ lat, lon })) }],
    }))
    return new Response(JSON.stringify({ version: 0.6, elements }), { status: 200 })
  }
  return { fetch, calls }
}

/** A data folder as the border build leaves it: snapshots with a border line and `areas`, their index and their archives. */
function makeData(years = YEARS, areas = AREAS) {
  const out = tempDir()
  const dir = join(out, 'borders')
  mkdirSync(dir)
  const border = { type: 'Feature', properties: { k: 'line', p: 3 }, geometry: { type: 'LineString', coordinates: [[10, 10], [12, 12]] } }
  for (const year of years) {
    writeFileSync(join(dir, `${year}.lines.json`), JSON.stringify({ type: 'FeatureCollection', features: [border] }))
    writeFileSync(join(dir, `${year}.areas.json`), JSON.stringify({ type: 'FeatureCollection', features: areas }))
  }
  writeFileSync(join(dir, 'index.json'), JSON.stringify(years.map((year) => ({ year, lines: `${year}.lines.json`, areas: `${year}.areas.json` }))))
  tileBorders(dir) // the border build tiles its snapshots
  const statesDir = join(out, 'states')
  mkdirSync(statesDir)
  return { out, dir, statesDir, cache: join(out, 'cache') }
}

const readIndex = (dir) => JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))
const writeTable = (data, table, file = 'test.json') => writeFileSync(join(data.statesDir, file), JSON.stringify(table))

/** The properties of the features in the 0/0/0 tile of the lines archive of a year. */
async function linesOf(dir, year) {
  const bytes = new Uint8Array(readFileSync(join(dir, 'tiles', `${year}.lines.pmtiles`)))
  const source = { getKey: () => 'mem', getBytes: async (offset, length) => ({ data: bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length) }) }
  const tile = await new PMTiles(source).getZxy(0, 0, 0)
  if (!tile) return []
  const layer = new VectorTile(new PbfReader(new Uint8Array(tile.data))).layers.lines
  return Array.from({ length: layer.length }, (_, i) => layer.feature(i).properties)
}

const build = (data, { fetch, ...options } = {}) => buildHistoricalProvinces({ out: data.out, cache: data.cache, statesDir: data.statesDir, fetch: fetch ?? fakeFetch().fetch, pins: PINS, ...options })
/** Everything the build has printed so far, as one text. */
const logged = () => log.mock.calls.map((call) => call.join(' ')).join('\n')

describe('buildHistoricalProvinces', () => {
  it('buildHistoricalProvinces writes the outputs', async () => {
    const data = makeData()
    writeTable(data, BARRIER_TABLE)
    const before = readIndex(data.dir)
    // why: an old modification time shows at once if an archive that should stay is written again (tiling is
    // deterministic, so the bytes alone would not show it)
    const old = new Date('2001-01-01T00:00:00Z')
    // the archives of the years without provinces, and the areas archives of all years: the build tiles only the
    // lines archives of the years it changes
    const untouched = [
      ...[50, 500].map((year) => join(data.dir, 'tiles', `${year}.lines.pmtiles`)),
      ...YEARS.map((year) => join(data.dir, 'tiles', `${year}.areas.pmtiles`)),
    ]
    for (const path of untouched) utimesSync(path, old, old)
    const { reports, tiled } = await build(data)

    // the provinces file of the years with active provinces (100 and 117; not 50, and not 500)
    expect(tiled).toEqual([100, 117])
    for (const path of untouched) expect(statSync(path).mtimeMs, path).toBe(old.getTime())
    expect(reports.map((r) => r.year)).toEqual([100, 117])
    for (const year of [100, 117]) {
      const collection = JSON.parse(readFileSync(join(data.dir, `${year}.provinces.json`), 'utf8'))
      expect(collection.type).toBe('FeatureCollection')
      expect(collection.features.length).toBeGreaterThan(0)
      expect(collection.features.every((f) => f.properties.k === 'pline' || f.properties.k === 'plabel')).toBe(true)
      expect(plabels(collection.features).map((f) => f.properties.name)).toContain('Alpha')
    }
    expect(existsSync(join(data.dir, '50.provinces.json'))).toBe(false)
    expect(existsSync(join(data.dir, '500.provinces.json'))).toBe(false)

    // the index entries of those years get the key, and keep every other key; the others are as before
    const index = readIndex(data.dir)
    expect(index.map((e) => e.provinces)).toEqual([undefined, '100.provinces.json', '117.provinces.json', undefined])
    index.forEach((entry, i) => expect({ ...entry, provinces: undefined }).toEqual({ ...before[i], provinces: undefined }))

    // the QIDs as numbers, sorted
    expect(readFileSync(join(data.out, 'historical-provinces.json'), 'utf8')).toBe('[2,7]')

    // the sources and their licences, with the relations used
    const source = readFileSync(join(data.out, 'historical-provinces-SOURCE.txt'), 'utf8')
    expect(source).toMatch(/OpenHistoricalMap/)
    expect(source).toMatch(/CC0/)
    expect(source).toMatch(/101/)
    expect(source).toMatch(/version 3/)
    expect(source).toMatch(/2026-02-03T04:05:06Z/)
    expect(source).toMatch(/Ancient World Mapping Center/)
    expect(source).toMatch(/ODbL 1\.0/)
    expect(source).toMatch(/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/)
    expect(source).toMatch(/roman_empire_ce_200_provinces\.geojson/)
    expect(source).toMatch(/post_diocletian\.geojson/)
    expect(source).toMatch(/derived from AWMC geodata are made available under the ODbL 1\.0/)
    expect(source).toMatch(/Wikidata/)
    expect(source).toMatch(/historical-basemaps/)
    expect(source).not.toMatch(/@/)

    // the lines archives of those years carry the province features now, the others are as they were
    expect((await linesOf(data.dir, 100)).map((p) => p.k).sort()).toContain('plabel')
    expect((await linesOf(data.dir, 117)).map((p) => p.k).sort()).toContain('pline')
    expect((await linesOf(data.dir, 50)).map((p) => p.k)).toEqual(['line'])

    // a report line for each snapshot and a summary
    const text = log.mock.calls.map((call) => call.join(' ')).join('\n')
    expect(text).toMatch(/^100 Test: 3 of 4 provinces placed/m)
    expect(text).toMatch(/^117 Test: /m)
    expect(text).toMatch(/seed not placed: far/)
    expect(text).toMatch(/summary/i)
  })

  it('second run tiles nothing', async () => {
    const data = makeData()
    writeTable(data, BARRIER_TABLE)
    const fetching = fakeFetch()
    await build(data, { fetch: fetching.fetch })
    const requests = fetching.calls.length
    const files = [100, 117].map((year) => join(data.dir, `${year}.provinces.json`))
    const archives = YEARS.map((year) => join(data.dir, 'tiles', `${year}.lines.pmtiles`))
    const indexPath = join(data.dir, 'index.json')
    const indexText = readFileSync(indexPath, 'utf8')
    const bytes = archives.map((path) => readFileSync(path))
    const times = [...files, ...archives, indexPath].map((path) => statSync(path).mtimeMs)

    const second = await build(data, { fetch: fetching.fetch })

    expect(second.tiled).toEqual([])
    expect(second.reports).toHaveLength(2)
    archives.forEach((path, i) => expect(readFileSync(path).equals(bytes[i])).toBe(true))
    // no file is written again: not the provinces files, not the archives, not the index
    expect([...files, ...archives, indexPath].map((path) => statSync(path).mtimeMs)).toEqual(times)
    expect(readFileSync(indexPath, 'utf8')).toBe(indexText)
    // the relations and the AWMC files came from the cache
    expect(fetching.calls).toHaveLength(requests)
  })

  it('loads the AWMC files only when a table has barriers', async () => {
    const without = makeData()
    writeTable(without, BUILD_TABLE)
    const a = fakeFetch()
    await build(without, { fetch: a.fetch })
    expect(a.calls.filter((url) => url.includes('raw.githubusercontent.com'))).toHaveLength(0)
    expect(a.calls.filter((url) => url.includes('overpass'))).toHaveLength(1)
    const source = readFileSync(join(without.out, 'historical-provinces-SOURCE.txt'), 'utf8')
    expect(source).toMatch(/OpenHistoricalMap/)
    expect(source).not.toMatch(/AWMC|ODbL/)

    const withBarriers = makeData()
    writeTable(withBarriers, BARRIER_TABLE)
    const b = fakeFetch()
    await build(withBarriers, { fetch: b.fetch })
    expect(b.calls.filter((url) => url.includes('raw.githubusercontent.com'))).toHaveLength(2)
  })

  it('a year that loses its provinces is tiled again', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    await build(data)
    expect((await linesOf(data.dir, 117)).map((p) => p.k)).toContain('plabel')
    // to see if an archive that should stay is written again: those of years without provinces get an old modification
    // time (one with provinces must not, for the build would take it for a run that stopped), the other keeps its own
    const old = new Date('2001-01-01T00:00:00Z')
    const stays = (year) => join(data.dir, 'tiles', `${year}.lines.pmtiles`)
    for (const year of [50, 500]) utimesSync(stays(year), old, old)
    const time100 = statSync(stays(100)).mtimeMs

    // the province ends before 117: only the year 117 loses its provinces
    writeTable(data, { ...BUILD_TABLE, provinces: BUILD_TABLE.provinces.map((p) => ({ ...p, to: 110 })) })
    const some = await build(data)
    expect(some.tiled).toEqual([117])
    for (const year of [50, 500]) expect(statSync(stays(year)).mtimeMs).toBe(old.getTime())
    expect(statSync(stays(100)).mtimeMs).toBe(time100)
    expect(existsSync(join(data.dir, '117.provinces.json'))).toBe(false)
    expect(existsSync(join(data.dir, '100.provinces.json'))).toBe(true)
    expect(readIndex(data.dir).map((e) => e.provinces)).toEqual([undefined, '100.provinces.json', undefined, undefined])
    expect((await linesOf(data.dir, 117)).map((p) => p.k)).toEqual(['line'])
    expect((await linesOf(data.dir, 100)).map((p) => p.k)).toContain('plabel')

    // no province is active in any year: the last year with provinces loses them
    writeTable(data, { ...BUILD_TABLE, provinces: BUILD_TABLE.provinces.map((p) => ({ ...p, from: 300, to: 400 })) })
    const none = await build(data)
    expect(none.tiled).toEqual([100])
    expect(none.reports).toEqual([])
    expect(existsSync(join(data.dir, '100.provinces.json'))).toBe(false)
    expect(readIndex(data.dir).every((e) => e.provinces === undefined)).toBe(true)
    expect((await linesOf(data.dir, 100)).map((p) => p.k)).toEqual(['line'])
    for (const year of [50, 500]) expect(statSync(stays(year)).mtimeMs).toBe(old.getTime())
    // the QIDs of the table stay in the list whatever the years
    expect(readFileSync(join(data.out, 'historical-provinces.json'), 'utf8')).toBe('[2,7]')
    // and a run after that has nothing to do
    expect((await build(data)).tiled).toEqual([])
  })

  it('tiles a year again when its archive is older than its provinces file (a run that stopped before the tiling)', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    await build(data)
    const archive = join(data.dir, 'tiles', '100.lines.pmtiles')
    const bytes = readFileSync(archive)
    const old = new Date('2001-01-01T00:00:00Z')
    utimesSync(archive, old, old)
    const second = await build(data)
    expect(second.tiled).toEqual([100])
    expect(readFileSync(archive).equals(bytes)).toBe(true)
    expect(statSync(archive).mtimeMs).toBeGreaterThan(old.getTime())
    expect((await build(data)).tiled).toEqual([])
  })

  it('tiles a year again when the border build made a new set (no provinces keys and files)', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    await build(data)
    // the new set: the files and the index without provinces, tiled
    for (const year of [100, 117]) rmSync(join(data.dir, `${year}.provinces.json`))
    writeFileSync(join(data.dir, 'index.json'), JSON.stringify(readIndex(data.dir).map(({ provinces, ...entry }) => entry)))
    tileBorders(data.dir)
    expect((await linesOf(data.dir, 100)).map((p) => p.k)).toEqual(['line'])
    const again = await build(data)
    expect(again.tiled).toEqual([100, 117])
    expect((await linesOf(data.dir, 100)).map((p) => p.k)).toContain('plabel')
  })

  it('names the seeds outside their shape in the snapshot line and in the summary', async () => {
    const data = makeData()
    // alpha has a shape (10 to 11 degrees east) and a seed at 12.5 degrees east
    writeTable(data, { ...BUILD_TABLE, provinces: BUILD_TABLE.provinces.map((p) => (p.id === 'alpha' ? { ...p, seeds: [[12.5, 11]] } : p)) })
    const { reports } = await build(data)
    expect(reports.map((r) => r.seedOutside)).toEqual([['alpha'], ['alpha']])
    expect(logged()).toMatch(/^100 Test: .*; seed outside its shape: alpha/m)
    expect(logged()).toMatch(/seeds outside their shape: alpha \(100, 117\)/)
    // a table whose seeds are in their shapes has none
    log.mockClear()
    writeTable(data, { ...BUILD_TABLE, provinces: BUILD_TABLE.provinces.map((p) => (p.id === 'alpha' ? { ...p, seeds: [[10.5, 11]] } : p)) })
    expect((await build(data)).reports.map((r) => r.seedOutside)).toEqual([[], []])
    expect(logged()).not.toMatch(/seed outside its shape/)
    expect(logged()).toMatch(/seeds outside their shape: none/)
  })

  it('names the names off their shape in the snapshot line and in the summary', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    // the shape of alpha is a strip on the east edge of the first area: its name lies in its 50 km spread
    const { reports } = await build(data, { fetch: fakeFetch({ 101: [11.9, 10, 12, 12] }).fetch })
    expect(reports.map((r) => r.labelOutside)).toEqual([[{ id: 'alpha', on: null }], [{ id: 'alpha', on: null }]])
    expect(logged()).toMatch(/^100 Test: .*; names off their shape: alpha \(outside its shape\)/m)
    expect(logged()).toMatch(/^ {2}names off their shape: alpha \(100, 117\)$/m)
    // a table whose names are in their shapes has none
    log.mockClear()
    const again = makeData()
    writeTable(again, BUILD_TABLE)
    expect((await build(again)).reports.map((r) => r.labelOutside)).toEqual([[], []])
    expect(logged()).not.toMatch(/names off their shape: alpha/)
    expect(logged()).toMatch(/^ {2}names off their shape: none$/m)
  })

  it('lists the provinces of a snapshot without an area of the state in the report and in the summary', async () => {
    const data = makeData()
    // no area has the ruler "Nobody": the state has no area in any snapshot, as when a ruler name is not in the table
    writeTable(data, { ...BUILD_TABLE, rulers: ['Nobody'] })
    const { reports, tiled } = await build(data)
    expect(tiled).toEqual([])
    expect(existsSync(join(data.dir, '100.provinces.json'))).toBe(false)
    const ids = ['alpha', 'west', 'east', 'far']
    expect(reports.map((r) => [r.year, r.placed, r.empty])).toEqual([[100, 0, ids], [117, 0, ids]])
    expect(logged()).toMatch(/^100 Test: no area of the state in the border data/m)
    // the summary shows them: the provinces without a cell, and the snapshots without an area (the empty share is 0 there)
    expect(logged()).toMatch(/provinces without a cell: alpha \(100, 117\), west \(100, 117\), east \(100, 117\), far \(100, 117\)/)
    expect(logged()).toMatch(/no area of the state in the border data: 100 Test \(4 provinces\), 117 Test \(4 provinces\)/)
    expect(logged()).toMatch(/more than 5 % of the area without a province: none/)
  })

  it('has no snapshot without an area in the summary when every snapshot has one', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    await build(data)
    expect(logged()).toMatch(/no area of the state in the border data: none/)
    expect(logged()).toMatch(/^ {2}names with no room up to zoom 8: none$/m)
  })

  it('names the names with no room up to zoom 8 in the snapshot line and in the summary', async () => {
    // the area of the state is a strip 0.08 degrees wide between the land of another state: WEST and West have no room
    // at any zoom (at zoom 8 they are 0.14 and 0.09 degrees wide)
    const data = makeData(YEARS, [area('Test', 'Test', 13, 10, 13.08, 16), area('Other', 'Other', 11, 8, 13, 18), area('Other', 'Other', 13.08, 8, 15, 18)])
    writeTable(data, tableOf([province('west', { seeds: [[13.04, 13]], from: 80 })]))
    await build(data)
    expect(logged()).toMatch(/^100 Test: .*; no room for the name up to zoom 8: west \(ptolemaic, mappa\)$/m)
    expect(logged()).toMatch(/^ {2}names with no room up to zoom 8: west \(100, 117\)$/m)
  })

  it('stops at a table that is not valid, before it writes anything', async () => {
    const data = makeData()
    writeTable(data, { state: 'Bad', rulers: ['Bad'], provinces: [{ id: 'x' }] }, 'bad.json')
    const indexText = readFileSync(join(data.dir, 'index.json'), 'utf8')
    await expect(build(data)).rejects.toThrow(/bad\.json/)
    await expect(build(data)).rejects.toThrow(/province "x"/)
    expect(readFileSync(join(data.dir, 'index.json'), 'utf8')).toBe(indexText)
    expect(existsSync(join(data.out, 'historical-provinces.json'))).toBe(false)
  })

  it('stops at two tables for one state', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE, 'a.json')
    writeTable(data, BUILD_TABLE, 'b.json')
    await expect(build(data)).rejects.toThrow(/b\.json.*"Test"/)
  })

  it('stops when the folder has no table, or the borders are missing', async () => {
    const data = makeData()
    await expect(build(data)).rejects.toThrow(/states/)
    writeTable(data, BUILD_TABLE)
    rmSync(join(data.dir, 'index.json'))
    await expect(build(data)).rejects.toThrow(/index\.json/)
  })

  it('stops at an OHM relation that the answer lacks, before it writes anything', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    await expect(build(data, { fetch: fakeFetch({}).fetch })).rejects.toThrow(/101/)
    expect(existsSync(join(data.dir, '100.provinces.json'))).toBe(false)
    expect(readIndex(data.dir).every((e) => e.provinces === undefined)).toBe(true)
  })

  it('stops at a file over the size limit, before it writes anything', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    const indexText = readFileSync(join(data.dir, 'index.json'), 'utf8')
    await expect(build(data, { maxBytes: 200 })).rejects.toThrow(/100\.provinces\.json.*limit/)
    expect(existsSync(join(data.dir, '100.provinces.json'))).toBe(false)
    expect(existsSync(join(data.out, 'historical-provinces.json'))).toBe(false)
    expect(readFileSync(join(data.dir, 'index.json'), 'utf8')).toBe(indexText)
  })

  it('joins the features of two tables in one provinces file per year', async () => {
    const data = makeData()
    writeTable(data, BUILD_TABLE)
    // a second state with its own ruler, in the area "Other" of the scene
    writeTable(data, tableOf([province('gamma', { seeds: [[16, 11]], from: 80 })], { state: 'Other state', rulers: ['Other'] }), 'other.json')
    const { reports } = await build(data)
    expect(reports.map((r) => `${r.year} ${r.state}`)).toEqual(['100 Other state', '100 Test', '117 Other state', '117 Test'])
    const names = plabels(JSON.parse(readFileSync(join(data.dir, '100.provinces.json'), 'utf8')).features).map((f) => f.properties.name)
    expect(names).toContain('Alpha')
    expect(names).toContain('Gamma')
  })
})

describe('previewSvg', () => {
  it('draws the area of the state, the two kinds of line and the names', () => {
    const { features } = run()
    const svg = previewSvg({ year: 150, state: 'Test', areas: AREAS, rulers: ['Test'], provinces: features })
    expect(svg).toMatch(/^<svg /)
    expect(svg).toMatch(/<\/svg>$/)
    // a solid and a dotted line, and each name
    expect(svg).toMatch(/stroke-dasharray/)
    for (const name of ['Alpha', 'Beta', 'West', 'East']) expect(svg).toContain(`>${name}<`)
    expect(svg).toContain('Test 150')
    // the areas of the state (two own areas and the client area) and the land of another ruler look different
    expect(svg.match(/<path class="state"/g)).toHaveLength(3)
    expect(svg.match(/<path class="land"/g)).toHaveLength(1)
  })

  it('draws a snapshot without provinces as the areas alone', () => {
    const svg = previewSvg({ year: 50, state: 'Test', areas: AREAS, rulers: ['Test'], provinces: [] })
    expect(svg).toMatch(/^<svg /)
    expect(svg).not.toMatch(/stroke-dasharray/)
  })
})
