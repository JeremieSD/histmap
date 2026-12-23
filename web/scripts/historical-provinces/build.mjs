// The historical provinces build (design spec 2026-10-26-historical-provinces-design.md, sections 6-8): for each border
// snapshot where a state of a table in states/ has an area, the area is divided between the provinces of the table on a
// grid (exact OpenHistoricalMap shapes, groups of modern units as approximate shapes, capitals as seeds, AWMC boundary
// lines as barriers), and the lines between the provinces and the province names go to <out>/borders/<year>.provinces.json. The tiler then merges those features into
// the lines archives of the years that changed.
// Usage: node scripts/historical-provinces/build.mjs --out <dir> [--cache <dir>] [--ne-cache <dir>] [--states <dir>]
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PROVINCE_FIT_ZOOMS, PROVINCE_LETTERINGS } from '../../src/provinces.js'
import { tileBorders } from '../borders/tiles.mjs'
import { fillProvinces, labelPoints, makeGrid, rasteriseLines, rasterisePolygons, snapSeed, traceLines } from './grid.mjs'
import { NO_FIT, fitZooms } from './names.mjs'
import { AWMC_COMMIT, AWMC_SETS, UNITS_URL, ensureAwmc, loadOhm, loadUnits } from './sources.mjs'
import { activeProvinces, barrierSetFor, hasShape, pointInPolygon, splitAreas, validateTable } from './table.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const STATES_DIR = join(here, 'states')
const CACHE_DIR = resolve(here, '../../../../histmap-provinces-cache')
const UNITS_CACHE_DIR = resolve(here, '../../../../histmap-borders-cache') // where scripts/provinces keeps the same file

const MAX_BYTES = 3e6 // the size limit of each output file
const SHAPE_CAP_KM = 50 // a province with an exact shape spreads this far beyond it (into the slivers up to the border data)
const ACROSS_CAP_KM = 3 // in a table whose units cross the borders of states, a shape only closes the slivers next to it
const SEED_CAP_KM = 800 // a province with seeds spreads this far from its nearest seed (its maxKm changes this)
const BRIDGE_CELLS = 5 // the cells this near to a bridge (a line that closes a gap of a shape) are not exact
const SNAP_CELLS = 60 // a seed that is not in the area moves at most this many cells to a free cell of it
const MIN_LABEL_KM2 = 2000 // a province smaller than this gets no name
const MARGIN_DEGREES = 1 // the grid reaches this far beyond the area
// why: the arrays of a grid take about 20 bytes a cell (the 117 snapshot has 20.7 million cells); a table or ruler list
// that makes it far larger is a mistake that would only show as the process running out of memory
const MAX_CELLS = 50e6
const EMPTY_WARNING = 0.05 // the summary names the snapshots where more of the area than this stays without a province
const SHARE_DIGITS = 4 // the empty share is kept to this many decimals

const MIN_RING_KM = 10 // a closed line shorter than this goes round a few cells (about 6 km2) and is left out
const MIN_ENCLAVE_KM = 120 // the same limit for units with many small enclaves (an "across" table)
const OUTLINE_CELLS = 12 // the outer line of such a unit is left out this near to a border of the snapshot
const LAST_FIT_ZOOM = PROVINCE_FIT_ZOOMS[PROVINCE_FIT_ZOOMS.length - 1] // a name with no room up to it never shows

const isRing = (c) => c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1]
const round3 = (v) => Math.round(v * 1000) / 1000 + 0 // + 0: no negative zero
const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

// The box [west, south, east, north] of the outer rings of Polygon coordinates.
function boundsOf(polygons) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const polygon of polygons) {
    for (const [lon, lat] of polygon[0]) {
      if (lon < box[0]) box[0] = lon
      if (lat < box[1]) box[1] = lat
      if (lon > box[2]) box[2] = lon
      if (lat > box[3]) box[3] = lat
    }
  }
  return box
}

// The length of a line of [lon, lat] in km (a degree is 111.32 km of longitude at the equator and 110.57 km of latitude).
function lengthKm(coordinates) {
  let km = 0
  for (let k = 1; k < coordinates.length; k++) {
    const [lon0, lat0] = coordinates[k - 1]
    const [lon1, lat1] = coordinates[k]
    const mid = (((lat0 + lat1) / 2) * Math.PI) / 180
    km += Math.hypot((lon1 - lon0) * 111.32 * Math.cos(mid), (lat1 - lat0) * 110.57)
  }
  return km
}

/**
 * The lines and names of one state in one border snapshot. `table` is a valid province table, `areas` the areas of
 * the snapshot (the `features` of its areas file, or the collection itself), `ohm` a Map from OHM relation id to
 * { polygons } (as loadOhm gives it), `barriers` the AWMC lines by set name (as ensureAwmc gives them; needed only in
 * a year where the table has a barrier set), `units` the modern units (loadUnits; needed only for a table with groups of
 * units), `res` the size of a grid cell in degrees.
 *
 * In a table with `across: true` the units lie across the borders of the states of the border data (the circles of the Holy
 * Roman Empire): the domain is then all land of the snapshot, the grid is the box of the shapes, and a shape spreads only
 * into the slivers next to it.
 *
 * Gives { features, report }. The features are `{ k: 'pline', a?: 1 }` LineStrings (`a: 1` marks a computed line, or one along modern units) and
 * `{ k: 'plabel', name, area, fz_ptolemaic, fz_mappa }` Points (for each lettering of PROVINCE_LETTERINGS, the first
 * zoom at which the name has room in it, see names.mjs); there are none when no province is active or the state has
 * no area in the snapshot. The report has:
 *   year, state; active (the number of provinces of the table in this year) and placed (the number with a cell);
 *   snapped [{ id, km }]: a seed that was not on a free cell of the area (outside it, on a shape, on an earlier seed
 *   or on a barrier line of the period) and moved to the nearest free cell, and how far;
 *   unplaced [id]: a province without a shape that has a seed with no free cell of the area within 60 cells;
 *   seedOutside [id]: a province with a shape and seeds, one of which lies outside the shape (the shape is used, the
 *   seeds are only checked; a hole of the shape is outside); checked in every snapshot where the province is active,
 *   also when the state has no area;
 *   empty [id]: a province with no cell at all, for any reason: also one with all its seeds unplaced, and every active
 *   province when the state has no area in the snapshot;
 *   capped [id]: a province whose spread stopped at its limit next to land that stays without a province;
 *   labelOutside [{ id, on }]: a name that lies off its own land (see namesOffShape; `on` is always null here);
 *   noRoom [{ id, letterings }]: a name that has room at no zoom up to 8 in these letterings (the keys of
 *   PROVINCE_LETTERINGS whose zoom is 99), so the era styles with them never show it;
 *   areas { id: km2 } (0 for an empty province); domainKm2 (the area of the state) and emptyShare (the part of it that
 *   no province reached, 0 to 1); labels (the number of names); km { sourced, approx } (the length of the two kinds
 *   of line that are drawn).
 */
export function provincesForSnapshot({ table, year, areas, ohm, barriers = null, units = null, res = 0.01 }) {
  const active = activeProvinces(table, year)
  const report = {
    year, state: table.state, active: active.length, placed: 0, snapped: [], unplaced: [], seedOutside: [], empty: [],
    capped: [], labelOutside: [], noRoom: [], areas: {}, domainKm2: 0, emptyShare: 0, labels: 0, km: { sourced: 0, approx: 0 },
  }
  if (active.length === 0) return { features: [], report }

  // the polygons of one OHM relation of a province (a relation that was not loaded is a mistake of the caller)
  const partsOf = (p, id) => {
    const relation = ohm?.get(id)
    if (relation === undefined) throw new Error(`${table.state} ${year}: province "${p.id}": OHM relation ${id} is not loaded`)
    return relation.polygons ?? relation
  }
  // the polygons of a group of modern units: an approximate shape
  const groupOf = (p) => (p.units ?? []).flatMap((code) => {
    if (units === null) throw new Error(`${table.state} ${year}: province "${p.id}": the modern units are not loaded`)
    return units.polygonsOf(code)
  })
  // the shape of a province: the polygons of its OHM relations and of its units
  const shapeOf = (p) => [...(p.ohm ?? []).flatMap((id) => partsOf(p, id)), ...groupOf(p)]
  // a province with a shape and seeds: the shape is used, and each seed is checked to lie in it (a hole of the shape is
  // outside). This does not depend on the area, so it is done in every snapshot where the province is active.
  for (const p of active) {
    if (!hasShape(p) || (p.seeds ?? []).length === 0) continue
    const shape = shapeOf(p)
    if (p.seeds.some((seed) => !shape.some((polygon) => pointInPolygon(seed, polygon)))) report.seedOutside.push(p.id)
  }

  // why: a snapshot without an area of the state draws nothing, and the report must say that each active province has
  // no cell (a ruler that is not in the table gives the same, and would else show in no list of the summary)
  const withoutArea = () => {
    for (const p of active) {
      report.areas[p.id] = 0
      report.empty.push(p.id)
    }
    return { features: [], report }
  }

  // the area of the state: its own areas, and the client areas that an active province has a seed in (of a province
  // with a shape too: the shape does not need the seed, the client area does); the other areas are the land that a
  // name must not lie on
  const areaFeatures = Array.isArray(areas) ? areas : areas.features
  const { domain: polygons, other } = table.across
    ? { domain: areaFeatures.filter((f) => f.properties?.k === 'area').flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)), other: [] }
    : splitAreas(areaFeatures, table.rulers, active.flatMap((p) => p.seeds ?? []))
  if (polygons.length === 0) return withoutArea()
  const [west, south, east, north] = boundsOf(table.across ? active.flatMap(shapeOf) : polygons)
  const box = [Math.floor(west) - MARGIN_DEGREES, Math.floor(south) - MARGIN_DEGREES, Math.ceil(east) + MARGIN_DEGREES, Math.ceil(north) + MARGIN_DEGREES]
  const cells = Math.round((box[2] - box[0]) / res) * Math.round((box[3] - box[1]) / res)
  if (cells > MAX_CELLS) throw new Error(`${table.state} ${year}: the grid would have ${cells} cells (the limit is ${MAX_CELLS}); check the rulers of the table`)
  const grid = makeGrid(box, res)
  const domain = new Uint8Array(grid.size)
  if (rasterisePolygons(grid, polygons, domain, 1) === 0) return withoutArea()

  // the exact shapes, in table order: a cell keeps the first province that covers it, and a cell outside the area
  // is no one's (a fixed cell outside the area would be named and would spread)
  const fixed = new Uint16Array(grid.size)
  // why: a line next to a cell of an exact shape is sourced; a line between two groups of modern units is approximate
  const exact = new Uint8Array(grid.size)
  const caps = [0] // the spread limit in km of each label; a label without one would spread without a limit
  active.forEach((p, k) => {
    const label = k + 1
    caps[label] = table.across ? ACROSS_CAP_KM : p.ohm?.length > 0 ? SHAPE_CAP_KM : p.maxKm ?? (hasShape(p) ? SHAPE_CAP_KM : SEED_CAP_KM)
    if (!hasShape(p)) return
    const free = (i) => domain[i] === 1 && fixed[i] === 0
    for (const id of p.ohm ?? []) {
      rasterisePolygons(grid, partsOf(p, id), fixed, label, (i) => {
        if (!free(i)) return false
        exact[i] = 1
        return true
      })
    }
    rasterisePolygons(grid, groupOf(p), fixed, label, free)
  })
  // why: in an "across" table the outer line of a shape is drawn too, and it lies ACROSS_CAP_KM beyond the shape
  if (table.across) widen(grid, exact, ACROSS_CAP_KM)
  // why: a bridge is a guess, so the line along it is approximate: the cells next to it do not count as exact
  const guessed = active.flatMap((p) => p.ohm ?? []).flatMap((id) => table.bridges?.[id] ?? [])
  if (guessed.length > 0) {
    const near = new Uint8Array(grid.size)
    rasteriseLines(grid, guessed, near)
    widen(grid, near, BRIDGE_CELLS)
    for (let i = 0; i < grid.size; i++) if (near[i] !== 0) exact[i] = 0
  }

  let barrier = null
  const set = barrierSetFor(table, year)
  if (set !== null) {
    const lines = barriers?.[set]
    if (lines === undefined || lines === null) throw new Error(`${table.state} ${year}: the barrier set ${set} is not loaded`)
    barrier = new Uint8Array(grid.size)
    rasteriseLines(grid, lines, barrier)
  }

  // the capitals of the provinces without a shape, each moved to the nearest free cell of the area
  const taken = new Uint8Array(grid.size)
  for (let i = 0; i < grid.size; i++) if (fixed[i] !== 0) taken[i] = 1
  // why: a fill that starts on a barrier cell moves along the line network without the penalty, and from the lines into
  // every face next to them; so a barrier cell is not free, and a seed on a line moves to the nearest cell off it
  if (barrier !== null) for (let i = 0; i < grid.size; i++) if (barrier[i] !== 0) taken[i] = 1
  const kmPerCell = res * 110
  const seeds = []
  const unplaced = new Set()
  active.forEach((p, k) => {
    if (hasShape(p)) return
    for (const [lon, lat] of p.seeds ?? []) {
      const cell = snapSeed(grid, domain, taken, lon, lat, SNAP_CELLS)
      if (cell < 0) {
        unplaced.add(p.id)
        continue
      }
      taken[cell] = 1
      seeds.push({ label: k + 1, cell })
      const moved = Math.hypot((cell % grid.W) - grid.xOf(lon), Math.floor(cell / grid.W) - grid.yOf(lat))
      if (moved > 0) report.snapped.push({ id: p.id, km: Math.round(moved * kmPerCell * 10) / 10 })
    }
  })

  const { labels, capped } = fillProvinces(grid, { domain, fixed, seeds, caps, barrier })
  const lines = traceLines(grid, table.across ? withOutline(grid, { labels, domain, polygons, outside: active.length + 1 }) : labels, { fixed: exact, barrier })
  const points = labelPoints(grid, labels, 0) // every province with a cell; the 2,000 km2 limit is applied below

  // the share of the area that no province reached
  let domainKm2 = 0
  let emptyKm2 = 0
  for (let y = 0, i = 0; y < grid.H; y++) {
    let inside = 0
    let outside = 0
    for (let x = 0; x < grid.W; x++, i++) {
      if (domain[i] === 0) continue
      inside++
      if (labels[i] === 0) outside++
    }
    const cell = grid.cellArea(y)
    domainKm2 += inside * cell
    emptyKm2 += outside * cell
  }
  report.domainKm2 = Math.round(domainKm2)
  // why: the domain of an "across" table is all land in the box of its shapes, so land without a unit is no defect there
  report.emptyShare = domainKm2 > 0 && !table.across ? Number((emptyKm2 / domainKm2).toFixed(SHARE_DIGITS)) : 0

  // the lines that are drawn: a ring that only goes round a few cells is a speck of the fill, and a line is drawn
  // once also when two chains of cells between the same corners (the two sides of a one-cell region) come to the
  // same points: a faint line drawn twice looks darker
  const drawn = new Map()
  for (const line of lines) {
    const c = line.coordinates
    const length = lengthKm(c)
    if (c.length < 2 || (isRing(c) && length < (table.across ? MIN_ENCLAVE_KM : MIN_RING_KM))) continue
    // why: two chains between the same two corners are both walked from the corner met first, so they run the same way
    const key = JSON.stringify(c)
    if (!drawn.has(key)) drawn.set(key, { coordinates: c, approx: line.approx, km: length })
  }
  // why: near a border the outer line of a unit is left out, and what stays of it can be a short piece that joins nothing
  if (table.across) dropLoosePieces(drawn)
  const features = []
  const km = { sourced: 0, approx: 0 }
  for (const line of drawn.values()) {
    features.push({ type: 'Feature', properties: line.approx ? { k: 'pline', a: 1 } : { k: 'pline' }, geometry: { type: 'LineString', coordinates: line.coordinates } })
    km[line.approx ? 'approx' : 'sourced'] += line.km
  }
  const names = [] // the names that are drawn: { index, point, feature } (the index of the province in active)
  active.forEach((p, k) => {
    const point = points.get(k + 1)
    report.areas[p.id] = point?.area ?? 0
    if (point === undefined) {
      report.empty.push(p.id)
    } else if (point.area >= MIN_LABEL_KM2) {
      const coordinates = [round3(point.lon), round3(point.lat)]
      const feature = {
        type: 'Feature',
        properties: { k: 'plabel', name: p.name, area: point.area },
        geometry: { type: 'Point', coordinates },
      }
      features.push(feature)
      names.push({ index: k, point: coordinates, feature })
      report.labels++
    }
  })
  // the zoom from which each name shows in each lettering: the first at which its text box has room (names.mjs)
  const fits = fitZooms(names.map(({ feature: f }) => ({ name: f.properties.name, area: f.properties.area, point: f.geometry.coordinates })), { domain: table.across ? active.flatMap(shapeOf) : polygons, other, res })
  names.forEach(({ index, feature }, i) => {
    Object.assign(feature.properties, fits[i])
    const letterings = Object.keys(PROVINCE_LETTERINGS).filter((key) => fits[i][PROVINCE_LETTERINGS[key].fit] === NO_FIT)
    if (letterings.length > 0) report.noRoom.push({ id: active[index].id, letterings })
  })
  // the province whose exact shape holds the cell of a point (a fixed cell has the label of that province)
  const holder = ([lon, lat]) => fixed[grid.yOf(lat) * grid.W + grid.xOf(lon)] - 1
  report.labelOutside = namesOffShape({ active, names, shapeOf, holder })
  report.placed = active.length - report.empty.length
  report.unplaced = [...unplaced]
  report.capped = [...capped].sort((a, b) => a - b).map((label) => active[label - 1].id)
  report.km = { sourced: Math.round(km.sourced), approx: Math.round(km.approx) }
  return { features, report }
}

// Removes the pieces of line that are short and join no other line (runs that meet at an end are one piece).
function dropLoosePieces(drawn) {
  const pieceOf = new Map() // an end point → the piece that reaches it
  const pieces = new Set()
  for (const [key, line] of drawn) {
    const piece = { keys: [key], km: line.km, ends: new Set([line.coordinates[0], line.coordinates[line.coordinates.length - 1]].map(String)) }
    for (const end of [...piece.ends]) {
      const other = pieceOf.get(end)
      if (other === undefined || other === piece || !pieces.has(other)) continue
      piece.keys.push(...other.keys)
      piece.km += other.km
      for (const e of other.ends) piece.ends.add(e)
      pieces.delete(other)
      for (const e of other.ends) pieceOf.set(e, piece)
    }
    pieces.add(piece)
    for (const end of piece.ends) pieceOf.set(end, piece)
  }
  for (const piece of pieces) if (piece.km < MIN_ENCLAVE_KM) for (const key of piece.keys) drawn.delete(key)
}

// Sets every cell of a mask that lies at most `cells` rows and columns from a cell with 1.
function widen(grid, mask, cells) {
  const along = (step, count, stride, lines) => {
    const source = mask.slice()
    for (let l = 0; l < lines; l++) {
      for (let k = 0, i = l * stride; k < count; k++, i += step) {
        if (source[i] === 0) continue
        for (let d = Math.max(-k, -cells); d <= Math.min(count - 1 - k, cells); d++) mask[i + d * step] = 1
      }
    }
  }
  along(1, grid.W, grid.W, grid.H)
  along(grid.W, grid.H, 1, grid.W)
}

// The labels with the free land as one more label, `outside`, so that a unit of an "across" table gets its outer line too:
// no border of the snapshot shows it, because the unit is no state. Free land near a border of the snapshot stays without
// a label, so no line runs next to that border.
function withOutline(grid, { labels, domain, polygons, outside }) {
  const near = new Uint8Array(grid.size)
  rasteriseLines(grid, polygons.flat(), near)
  widen(grid, near, OUTLINE_CELLS)
  const out = labels.slice()
  for (let i = 0; i < grid.size; i++) if (labels[i] === 0 && domain[i] !== 0 && near[i] === 0) out[i] = outside
  return out
}

/**
 * The names of a snapshot that lie off their own land, as [{ id, on }] in the order of `names`. A name is listed when
 * its province has an exact shape and the name lies outside it (`on` is null, or the province that holds the cell of
 * the name), or when another province holds the cell of the name as a cell of its exact shape (`on` is that province).
 * A name on a cell of its own shape is not listed when the exact shape of a later province covers that cell too: the
 * table order gave the cell to the first province, and the name lies on its land.
 *
 * `names` are [{ index, point }]: the index of the province in `active` and the point [lon, lat] of its name as it is
 * written; `shapeOf(p)` gives the polygons of a province with a shape; `holder(point)` gives the index in `active` of
 * the province whose exact shape holds the cell of the point (a fixed cell), or -1.
 *
 * The `on` branch is a guard: in a build it does not occur, because the fill never enters a fixed cell, so the cell of
 * a name is always a cell of its own province, and provincesForSnapshot gives `on` null. It is kept for a change of the
 * fill or of the name points.
 */
export function namesOffShape({ active, names, shapeOf, holder }) {
  const off = []
  for (const { index, point } of names) {
    const p = active[index]
    const held = holder(point)
    const on = held >= 0 && held !== index ? active[held].id : null
    const outside = hasShape(p) && !shapeOf(p).some((polygon) => pointInPolygon(point, polygon))
    if (on !== null || outside) off.push({ id: p.id, on })
  }
  return off
}

/**
 * The tables of a folder (every *.json file, in name order), each checked with validateTable: [{ file, table }].
 * Throws with the file name when a file is not JSON or a table is not valid, or when the folder has no table.
 */
export function readTables(statesDir = STATES_DIR) {
  const files = readdirSync(statesDir).filter((f) => f.endsWith('.json')).sort()
  if (files.length === 0) throw new Error(`${statesDir} has no state table (a *.json file)`)
  const tables = files.map((file) => {
    let table
    try {
      table = JSON.parse(readFileSync(join(statesDir, file), 'utf8'))
    } catch (err) {
      throw new Error(`${file}: not JSON (${err.message})`)
    }
    const errors = validateTable(table)
    if (errors.length > 0) throw new Error(`${file}: the table is not valid:\n  ${errors.join('\n  ')}`)
    return { file, table }
  })
  const states = new Set()
  for (const { file, table } of tables) {
    if (states.has(table.state)) throw new Error(`${file}: another table is for the state "${table.state}" too`)
    states.add(table.state)
  }
  return tables
}

// A file is written as .part and renamed, so a run that stops half way leaves no half file under the real name.
function writeAtomic(path, text) {
  writeFileSync(`${path}.part`, text)
  renameSync(`${path}.part`, path)
}

// True when the lines archive of an entry is missing or older than its provinces file: a run stopped between the
// writing of the file and the tiling of the archive.
function archiveIsOlder(bordersDir, entry, file) {
  if (!entry.linesTiles) return true
  try {
    return statSync(join(bordersDir, entry.linesTiles)).mtimeMs < statSync(file).mtimeMs
  } catch {
    return true
  }
}

// The text of historical-provinces-SOURCE.txt: the sources that this build used, with their licences.
function sourceText({ tables, ohm, awmc, grouped }) {
  const lines = ['Historical provinces (borders/<year>.provinces.json, historical-provinces.json): the lines between the provinces of a state and the province names, per border snapshot.']
  if (ohm.size > 0) {
    lines.push(
      'Province shapes: OpenHistoricalMap, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ (https://www.openhistoricalmap.org/), relations read through its Overpass API:',
      ...[...ohm].sort((a, b) => a[0] - b[0]).map(([id, r]) => `  relation ${id}${r.name ? ` ${r.name}` : ''}, version ${r.version ?? 'unknown'}, ${r.timestamp ?? 'no timestamp'}`),
    )
  }
  if (awmc) {
    lines.push(
      'Province boundary lines: Ancient World Mapping Center (AWMC) geodata, Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/',
      `Source: https://github.com/AWMC/geodata (commit ${AWMC_COMMIT}):`,
      ...Object.values(AWMC_SETS).map((path) => `  ${path}`),
      'Province boundaries derived from AWMC geodata are made available under the ODbL 1.0.',
    )
  }
  if (grouped) {
    lines.push(`Groups of modern first-level units that stand for provinces without an exact shape (approximate lines): Natural Earth 1:10m, public domain, ${UNITS_URL}`)
  }
  if (tables.some(({ table }) => table.provinces.some((p) => p.qid))) {
    lines.push('Province names, dates and capitals: Wikidata, CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/ (the QIDs and Latin labels used while the tables were curated; the build does not read Wikidata), and the standard lists of Roman provinces.')
  }
  lines.push(
    'State areas: the border data (borders/SOURCE.txt: historical-basemaps by A. Ourednik and contributors, GPL-3.0, and Cliopatria of the Seshat Global History Databank, CC BY 4.0); every province line and name lies inside the area of its state in its snapshot.',
    'Changed: the area of a state in each border snapshot is divided between its provinces on a grid of 0.01 degrees: exact shapes stay as they are, capitals are the seeds of one shortest-path fill, and boundary lines are barriers that the fill crosses only into land that no fill reaches from its own side.',
    'The lines between the provinces are cut from the grid, simplified and smoothed, the line that follows a source is marked as such and the others as computed (approximate), and each name is placed at the middle of the largest part of its province.',
    '',
  )
  return lines.join('\n')
}

/**
 * The line that the build prints for the report `r` of one snapshot, which took `seconds` to make: the counts, then
 * each list that is not empty.
 */
export function reportLine(r, seconds) {
  if (r.domainKm2 === 0) return `${r.year} ${r.state}: no area of the state in the border data (${r.active} provinces active)`
  const parts = [
    `${r.year} ${r.state}: ${r.placed} of ${r.active} provinces placed`,
    `${r.labels} names`,
    `lines ${thousands(r.km.sourced + r.km.approx)} km (${thousands(r.km.sourced)} sourced, ${thousands(r.km.approx)} approximate)`,
    `${(r.emptyShare * 100).toFixed(1)} % of the area without a province`,
    `${seconds.toFixed(1)} s`,
  ]
  if (r.snapped.length > 0) parts.push(`seeds moved: ${r.snapped.map((s) => `${s.id} ${s.km} km`).join(', ')}`)
  if (r.unplaced.length > 0) parts.push(`seed not placed: ${r.unplaced.join(', ')}`)
  if (r.seedOutside.length > 0) parts.push(`seed outside its shape: ${r.seedOutside.join(', ')}`)
  if (r.empty.length > 0) parts.push(`no cell: ${r.empty.join(', ')}`)
  if (r.capped.length > 0) parts.push(`at the spread limit: ${r.capped.join(', ')}`)
  if (r.labelOutside.length > 0) {
    parts.push(`names off their shape: ${r.labelOutside.map((n) => `${n.id} (${n.on === null ? 'outside its shape' : `on the shape of ${n.on}`})`).join(', ')}`)
  }
  if (r.noRoom.length > 0) {
    parts.push(`no room for the name up to zoom ${LAST_FIT_ZOOM}: ${r.noRoom.map((n) => `${n.id} (${n.letterings.join(', ')})`).join(', ')}`)
  }
  return parts.join('; ')
}

// The lines of the summary: the seeds not placed, the seeds outside their shape, the names off their shape, the names
// with no room and the provinces without a cell (each with its years), the snapshots where the state has no area
// although a province is active, and the snapshots with more than EMPTY_WARNING of the area without a province.
function summaryLines(reports) {
  // the provinces that a list of the reports has, each with the years: "asia (117, 127), galatia (117)"; idOf gives the
  // province of an item of the list
  const withYears = (key, idOf = (item) => item) => {
    const map = new Map()
    for (const r of reports) {
      for (const item of r[key]) {
        const id = idOf(item)
        map.set(id, [...(map.get(id) ?? []), r.year])
      }
    }
    return [...map].map(([id, years]) => `${id} (${years.join(', ')})`).join(', ') || 'none'
  }
  const noArea = reports.filter((r) => r.domainKm2 === 0).map((r) => `${r.year} ${r.state} (${r.active} provinces)`)
  const empty = reports.filter((r) => r.emptyShare > EMPTY_WARNING).map((r) => `${r.year} ${r.state} (${(r.emptyShare * 100).toFixed(1)} %)`)
  return [
    `summary: ${reports.length} reports (one for each state and snapshot with an active province)`,
    `  seeds not placed: ${withYears('unplaced')}`,
    `  seeds outside their shape: ${withYears('seedOutside')}`,
    `  names off their shape: ${withYears('labelOutside', (n) => n.id)}`,
    `  names with no room up to zoom ${LAST_FIT_ZOOM}: ${withYears('noRoom', (n) => n.id)}`,
    `  provinces without a cell: ${withYears('empty')}`,
    `  no area of the state in the border data: ${noArea.join(', ') || 'none'}`,
    `  more than ${EMPTY_WARNING * 100} % of the area without a province: ${empty.join(', ') || 'none'}`,
  ]
}

/** The bridges of all tables: Map(OHM relation id → lines that close its gaps). */
export const bridgesOf = (tables) => new Map(tables.flatMap((table) => Object.entries(table.bridges ?? {}).map(([id, lines]) => [Number(id), lines])))

/**
 * Builds the historical provinces of every table in `statesDir` for the border snapshots of `<out>/borders`. Gives
 * { reports, tiled }: the report of each snapshot where a province was active (see provincesForSnapshot; one per
 * state), and the years whose lines archive was tiled again.
 *
 * It writes borders/<year>.provinces.json (the features of all states, for each year that has any), the `provinces`
 * key of the index entries (removed from the others), historical-provinces.json (the sorted QID numbers of the tables)
 * and historical-provinces-SOURCE.txt, then tiles the years whose provinces file was added, changed or removed (or
 * whose archive is older than its file), leaving the other archives alone. It writes nothing when a table is not valid,
 * an OHM relation is missing or does not close, an AWMC file is not the pinned one, or a file would pass `maxBytes`.
 * `cache` holds the downloads; `pins` the checksums of the AWMC files (default: files.json); `fetch` is for tests.
 */
export async function buildHistoricalProvinces({ out, cache = CACHE_DIR, unitsCache = UNITS_CACHE_DIR, fetch, statesDir = STATES_DIR, pins, maxBytes = MAX_BYTES } = {}) {
  if (!out) throw new Error('buildHistoricalProvinces: out is missing')
  const started = performance.now()
  const bordersDir = join(out, 'borders')
  const indexPath = join(bordersDir, 'index.json')
  if (!existsSync(indexPath)) throw new Error(`${indexPath} is missing: build the borders first (npm run borders)`)
  const index = JSON.parse(readFileSync(indexPath, 'utf8'))
  const tables = readTables(statesDir)

  const ohmIds = [...new Set(tables.flatMap(({ table }) => table.provinces.flatMap((p) => p.ohm ?? [])))]
  const ohm = await loadOhm(ohmIds, cache, fetch, { bridges: bridgesOf(tables.map(({ table }) => table)) })
  const awmc = tables.some(({ table }) => (table.barriers ?? []).length > 0)
  const barriers = awmc ? await ensureAwmc(cache, fetch, pins) : null
  const grouped = tables.some(({ table }) => table.provinces.some((p) => p.units?.length > 0))
  const units = grouped ? await loadUnits(unitsCache, fetch) : null

  // why: nothing is written before every output is made and is inside the size limit
  const checkSize = (name, text) => {
    const bytes = Buffer.byteLength(text)
    if (bytes > maxBytes) throw new Error(`${name} would be ${bytes} bytes, over the limit of ${maxBytes} bytes: nothing written`)
  }

  // each snapshot where a province is active: the features of all states
  const texts = new Map() // year -> text of its provinces file
  const reports = []
  for (const entry of index) {
    let areas = null
    const features = []
    for (const { table } of tables) {
      if (activeProvinces(table, entry.year).length === 0) continue
      areas ??= JSON.parse(readFileSync(join(bordersDir, entry.areas), 'utf8')).features
      const t0 = performance.now()
      const result = provincesForSnapshot({ table, year: entry.year, areas, ohm, barriers, units })
      console.log(reportLine(result.report, (performance.now() - t0) / 1000))
      reports.push(result.report)
      features.push(...result.features)
    }
    if (features.length === 0) continue
    const text = JSON.stringify({ type: 'FeatureCollection', features })
    checkSize(`${entry.year}.provinces.json`, text)
    texts.set(entry.year, text)
  }
  const qids = [...new Set(tables.flatMap(({ table }) => table.provinces.filter((p) => p.qid).map((p) => Number(p.qid.slice(1)))))].sort((a, b) => a - b)
  const qidText = JSON.stringify(qids)
  const sourcesText = sourceText({ tables, ohm, awmc, grouped })
  checkSize('historical-provinces.json', qidText)
  checkSize('historical-provinces-SOURCE.txt', sourcesText)
  console.log(summaryLines(reports).join('\n'))

  // the outputs: the files first, then the index, then the tiling; a file that is the same as the old one is left alone
  const tile = []
  const removed = []
  let indexChanged = false
  for (const entry of index) {
    const name = `${entry.year}.provinces.json`
    const path = join(bordersDir, name)
    const text = texts.get(entry.year) ?? null
    const old = existsSync(path) ? readFileSync(path, 'utf8') : null
    if (text === null) {
      // a year without provinces: its key and file go; a file without a key may be left by a run that stopped, whose
      // archive still holds the provinces, so the year is tiled in that case too
      if (old === null && entry.provinces === undefined) continue
      if (entry.provinces !== undefined) {
        delete entry.provinces
        indexChanged = true
      }
      if (old !== null) removed.push(path)
      tile.push(entry.year)
      continue
    }
    const keyMissing = entry.provinces !== name
    if (old !== text) writeAtomic(path, text)
    if (keyMissing) {
      entry.provinces = name
      indexChanged = true
    }
    if (old !== text || keyMissing || archiveIsOlder(bordersDir, entry, path)) tile.push(entry.year)
  }
  if (indexChanged) writeAtomic(indexPath, `${JSON.stringify(index)}\n`)

  writeAtomic(join(out, 'historical-provinces.json'), qidText)
  writeAtomic(join(out, 'historical-provinces-SOURCE.txt'), sourcesText)

  // why: the tiler reads the provinces files and the keys that are in place now; a removed file goes only after the
  // tiling, so a run that stops before it sees the file again and tiles the year again. Only the lines archives hold
  // province features: the areas archives stay as they are (bytes and times)
  const tiled = [...new Set(tile)]
  if (tiled.length > 0) tileBorders(bordersDir, { years: tiled, parts: ['lines'] })
  for (const path of removed) rmSync(path, { force: true })
  console.log(`${texts.size} provinces files, ${tiled.length} lines archives tiled${tiled.length > 0 ? ` (${tiled.join(', ')})` : ''}, ${((performance.now() - started) / 1000).toFixed(1)} s`)
  return { reports, tiled }
}

async function main() {
  // Own parser, as the other builds: a value can start with a dash.
  const args = { cache: CACHE_DIR }
  for (let i = 2; i < process.argv.length; i += 2) {
    const m = /^--(out|cache|ne-cache|states)$/.exec(process.argv[i])
    if (!m || process.argv[i + 1] === undefined) {
      args.out = undefined
      break
    }
    args[m[1]] = process.argv[i + 1]
  }
  if (!args.out) {
    console.error('usage: node scripts/historical-provinces/build.mjs --out <dir> [--cache <dir>] [--ne-cache <dir>] [--states <dir>]')
    process.exit(1)
  }
  await buildHistoricalProvinces({ out: args.out, cache: args.cache, unitsCache: args['ne-cache'], statesDir: args.states })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
