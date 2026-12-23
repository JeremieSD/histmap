// The open sources of the historical-provinces build, downloaded once into a cache folder:
// - OpenHistoricalMap (CC0): the exact shapes of Roman provinces, by relation id, through its Overpass API;
// - the Ancient World Mapping Center's geodata (ODbL 1.0): province boundary lines, from two pinned files;
// - Natural Earth (public domain): the modern first-level units, whose groups stand for the provinces that have no exact
//   shape (scripts/provinces pins the same file for the provinces of today).
// files.json holds the sha256 of each pinned AWMC file, by set name ('awmc-200', 'awmc-late').
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultUserAgent } from '../cities/wikidata.mjs'
import { pointInPolygon } from './table.mjs'

const here = dirname(fileURLToPath(import.meta.url))

export const AWMC_COMMIT = '7ecf8bccea2efe1e1e9df2daf6001942de73fb87' // checksums checked by download on 2026-10-26
/** Barrier set → path of its file in the AWMC/geodata repository. */
export const AWMC_SETS = {
  'awmc-200': 'Cultural-Data/political_shading/roman_empire_ce_200_provinces/roman_empire_ce_200_provinces.geojson',
  'awmc-late': 'Cultural-Data/political_shading/roman_empire_provinces post_diocletian/roman_empire_provinces post_diocletian.geojson',
}
const OVERPASS_URL = 'https://overpass-api.openhistoricalmap.org/api/interpreter'
const RETRY_WAITS_MS = [10_000, 30_000] // waits before the second and the third try of an Overpass request

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms))
const readPins = () => JSON.parse(readFileSync(join(here, 'files.json'), 'utf8'))

// A file is written as .part and renamed, so a run that stops half way leaves no half file under the real name.
function writeCache(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.part`, data)
  renameSync(`${path}.part`, path)
}

// ---------------------------------------------------------------------------------------------------------
// AWMC

const awmcUrl = (path) => `https://raw.githubusercontent.com/AWMC/geodata/${AWMC_COMMIT}/${path.split('/').map(encodeURIComponent).join('/')}`

// The lines of a GeoJSON text: each LineString, and each part of a MultiLineString, as a list of [lon, lat]. A line
// with fewer than 2 points draws nothing and is left out (the 200 CE file has one empty line).
function linesOf(text, set) {
  const lines = []
  const collection = JSON.parse(text.replace(/^\uFEFF/, '')) // why: a byte-order mark would stop JSON.parse
  for (const feature of collection.features ?? []) {
    const geometry = feature?.geometry
    if (geometry === null || geometry === undefined) continue
    // why: a barrier that is dropped without a word would leave a gap in the provinces; the files are pinned, so a
    // shape other than a line can only come with a new pin, and then someone should look at it
    if (geometry.type !== 'LineString' && geometry.type !== 'MultiLineString') throw new Error(`${set}: a feature is a ${geometry.type}, not a line`)
    for (const part of geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates) {
      const line = part.map((c) => [c[0], c[1]])
      if (line.length >= 2) lines.push(line)
    }
  }
  return lines
}

/**
 * Downloads the pinned AWMC files into `cacheDir` (a file whose checksum is right is not downloaded again) and
 * returns { [set]: lines }, each line a list of [lon, lat]. `pins` maps a set to the sha256 of its file; the
 * default is files.json. A download whose checksum is not the pin throws and is not kept.
 */
export async function ensureAwmc(cacheDir, fetch = globalThis.fetch, pins = readPins()) {
  for (const set of Object.keys(AWMC_SETS)) if (!pins[set]) throw new Error(`${set}: no checksum in the pins`)
  const lines = {}
  for (const [set, path] of Object.entries(AWMC_SETS)) {
    const file = join(cacheDir, `${set}.geojson`)
    let bytes = existsSync(file) ? readFileSync(file) : null
    if (bytes === null || sha256(bytes) !== pins[set]) {
      console.log(`download ${set}`)
      const res = await fetch(awmcUrl(path), { headers: { 'User-Agent': defaultUserAgent() } })
      if (!res.ok) throw new Error(`${set}: HTTP ${res.status}`)
      bytes = Buffer.from(await res.arrayBuffer())
      if (sha256(bytes) !== pins[set]) throw new Error(`${set}: the checksum of the download does not match the pin`)
      writeCache(file, bytes)
    }
    lines[set] = linesOf(bytes.toString('utf8'), set)
  }
  return lines
}

// ---------------------------------------------------------------------------------------------------------
// Natural Earth

export const UNITS_FILE = 'ne_10m_admin_1_states_provinces.geojson'
export const UNITS_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/693f11422f4e08d2da4566b854dda53eb7c39fb3/geojson/${UNITS_FILE}` // as in scripts/provinces/build.mjs
const readUnitsPin = () => JSON.parse(readFileSync(join(here, '../provinces/files.json'), 'utf8'))[UNITS_FILE]

/**
 * The polygons of modern units by code: { polygonsOf(code) }. A code is a country ("GE": all its units), an ISO 3166-2
 * code ("TR-06") or a Natural Earth code ("BIH-4802"); a code that no unit has throws. `collection` is the GeoJSON.
 */
export function unitIndex(collection) {
  const byCode = new Map()
  const add = (code, feature) => {
    if (typeof code !== 'string' || code === '' || code === '-1' || code === '-99') return
    const list = byCode.get(code)
    if (list === undefined) byCode.set(code, [feature])
    else if (!list.includes(feature)) list.push(feature)
  }
  for (const feature of collection.features) {
    const p = feature.properties
    add(p.iso_a2, feature)
    add(p.iso_3166_2, feature)
    add(p.adm1_code, feature)
  }
  return {
    polygonsOf(code) {
      const features = byCode.get(code)
      if (features === undefined) throw new Error(`Natural Earth has no unit "${code}"`)
      return features.flatMap(({ geometry: g }) => (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []))
    },
  }
}

/** Downloads the pinned file of modern units into `cacheDir` (once) and gives its unitIndex. */
export async function loadUnits(cacheDir, fetch = globalThis.fetch, pin = readUnitsPin()) {
  const file = join(cacheDir, UNITS_FILE)
  let bytes = existsSync(file) ? readFileSync(file) : null
  if (bytes === null || sha256(bytes) !== pin) {
    console.log(`download ${UNITS_FILE}`)
    const res = await fetch(UNITS_URL, { headers: { 'User-Agent': defaultUserAgent() } })
    if (!res.ok) throw new Error(`${UNITS_FILE}: HTTP ${res.status}`)
    bytes = Buffer.from(await res.arrayBuffer())
    if (sha256(bytes) !== pin) throw new Error(`${UNITS_FILE}: the checksum of the download does not match the pin`)
    writeCache(file, bytes)
  }
  return unitIndex(JSON.parse(bytes.toString('utf8')))
}

// ---------------------------------------------------------------------------------------------------------
// OpenHistoricalMap

const pointKey = (p) => `${p[0]},${p[1]}`

// The area of a ring (shoelace formula), unsigned; only used to tell which of two rings is the smaller.
function ringArea(ring) {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(sum / 2)
}

// Joins ways (lists of [lon, lat] that share their end points) into closed rings. A ring starts with the first way
// not used yet and takes on the ways that have its last point as an end point, whichever way they run, until its
// last point is its first.
function joinRings(ways, where, role, { skipOpen = false } = {}) {
  const ends = new Map() // end point → the ways that start or end there
  ways.forEach((way, i) => {
    for (const end of [way[0], way[way.length - 1]]) {
      const list = ends.get(pointKey(end))
      if (list === undefined) ends.set(pointKey(end), [i])
      else if (!list.includes(i)) list.push(i) // a closed way has one point at both ends
    }
  })
  const used = new Uint8Array(ways.length)
  const rings = []
  next: for (let first = 0; first < ways.length; first++) {
    if (used[first]) continue
    used[first] = 1
    const ring = ways[first].slice()
    const start = pointKey(ring[0])
    while (pointKey(ring[ring.length - 1]) !== start) {
      const tail = ring[ring.length - 1]
      const next = (ends.get(pointKey(tail)) ?? []).find((i) => !used[i])
      if (next === undefined) {
        if (skipOpen) continue next
        throw new Error(`${where}: the ${role} ways do not close (the ring stops at ${tail[0]}, ${tail[1]})`)
      }
      used[next] = 1
      const way = ways[next]
      const along = pointKey(way[0]) === pointKey(tail) ? way : way.slice().reverse()
      for (let k = 1; k < along.length; k++) ring.push(along[k])
    }
    if (ring.length < 4) throw new Error(`${where}: an ${role} ring has fewer than 3 points`)
    rings.push(ring)
  }
  return rings
}

const BRIDGE_KM = 5 // an end of a bridge lies at most this far from the free end that it closes

// The bridges with their ends on the free ends of the ways.
function bridgeWays(bridges, ways, where) {
  if (bridges.length === 0) return []
  const degree = new Map()
  for (const way of ways) {
    for (const end of [way[0], way[way.length - 1]]) degree.set(pointKey(end), { end, count: (degree.get(pointKey(end))?.count ?? 0) + 1 })
  }
  const free = [...degree.values()].filter(({ count }) => count % 2 === 1).map(({ end }) => end)
  const nearest = ([lon, lat]) => {
    const km = (p) => Math.hypot((p[0] - lon) * 111.32 * Math.cos((lat * Math.PI) / 180), (p[1] - lat) * 110.57)
    const best = free.reduce((a, b) => (a === null || km(b) < km(a) ? b : a), null)
    if (best === null || km(best) > BRIDGE_KM) throw new Error(`${where}: a bridge ends at ${lon}, ${lat}, where no way ends`)
    return best
  }
  return bridges.map((line) => [nearest(line[0]), ...line.slice(1, -1), nearest(line[line.length - 1])])
}

/**
 * The shape of an Overpass relation element (out geom): MultiPolygon coordinates, [[outer ring, ...holes], ...]
 * with closed rings of [lon, lat]. The member ways of role outer (or no role) and inner are joined into rings by
 * their equal end points, in either direction; each inner ring goes to the smallest outer ring that contains it.
 * Throws an error that names the relation when a ring does not close or a way has no geometry.
 *
 * `bridges` are lines of [lon, lat] that close the gaps of a relation with a missing way: each end of a bridge goes to
 * the nearest free end of the outer ways (an end point where an odd number of ways meet), at most BRIDGE_KM away. In a
 * relation with bridges (also an empty list) an inner ring that does not close, or that lies in no outer ring, is left out.
 */
export function assembleRelation(element, bridges = null) {
  const where = `relation ${element.id}`
  const outerWays = []
  const innerWays = []
  for (const member of element.members ?? []) {
    if (member.type !== 'way') continue
    const role = member.role ?? ''
    // why: a way with no role is an outer way (old OHM boundaries often leave the role empty); other roles
    // (subarea, label, ...) are not part of the shape
    const list = role === 'inner' ? innerWays : role === 'outer' || role === '' ? outerWays : null
    if (list === null) continue
    const g = member.geometry
    if (!Array.isArray(g) || g.length < 2 || g.some((p) => !Number.isFinite(p?.lon) || !Number.isFinite(p?.lat))) {
      throw new Error(`${where}: way ${member.ref} has no geometry`)
    }
    list.push(g.map((p) => [p.lon, p.lat]))
  }
  if (outerWays.length === 0) throw new Error(`${where}: it has no outer way`)
  outerWays.push(...bridgeWays(bridges ?? [], outerWays, where))
  const outerRings = joinRings(outerWays, where, 'outer')
  const polygons = outerRings.map((ring) => [ring])
  const areas = outerRings.map(ringArea)
  const corners = outerRings.map((ring) => new Set(ring.map(pointKey)))
  for (const hole of joinRings(innerWays, where, 'inner', { skipOpen: bridges !== null })) {
    let best = -1
    outerRings.forEach((ring, o) => {
      // why: a hole may touch its outer ring at a corner, and a point on the ring is neither safely in nor out; the
      // hole is placed by a point of it that is not a corner of this outer ring
      const probe = hole.find((p) => !corners[o].has(pointKey(p))) ?? hole[0]
      if (pointInPolygon(probe, [ring]) && (best < 0 || areas[o] < areas[best])) best = o
    })
    if (best < 0) {
      if (bridges !== null) continue // a relation that the table repairs can have a wrong inner ring too: it is left out
      throw new Error(`${where}: an inner ring lies in no outer ring`)
    }
    polygons[best].push(hole)
  }
  return polygons
}

// The ids as sorted, unique, positive whole numbers.
function sortedIds(ids) {
  for (const id of ids) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`OHM: ${String(id)} is not a relation id (a positive whole number)`)
  }
  return [...new Set(ids)].sort((a, b) => a - b)
}

// One POST to the Overpass API; gives the text of the answer. A 429, a 5xx and a network error are tried again after
// 10 s and after 30 s; any other error status stops at once.
async function queryOhm(ids, fetch, sleep) {
  const query = `[out:json][timeout:600];relation(id:${ids.join(',')});out geom meta;`
  const init = {
    method: 'POST',
    headers: { 'User-Agent': defaultUserAgent(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  }
  console.log(`download ${ids.length} OHM relations`)
  let failure = ''
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    if (attempt > 0) {
      console.log(`OHM: ${failure}; trying again in ${RETRY_WAITS_MS[attempt - 1] / 1000} s`)
      await sleep(RETRY_WAITS_MS[attempt - 1])
    }
    let res
    try {
      res = await fetch(OVERPASS_URL, init)
      if (res.ok) return await res.text()
    } catch (err) {
      // why: a connection that drops, also while the answer comes, is as temporary as a busy server; fetch hides the reason in the cause
      failure = err.cause?.code ? `${err.message} (${err.cause.code})` : err.message
      continue
    }
    failure = `HTTP ${res.status}`
    if (res.status !== 429 && res.status < 500) throw new Error(`OHM: ${failure}`)
  }
  throw new Error(`OHM: ${failure} after ${RETRY_WAITS_MS.length + 1} tries`)
}

// The relations of an Overpass answer: Map(id → { name, version, timestamp, polygons }) for the ids asked.
function readAnswer(text, ids, bridges) {
  let answer
  try {
    answer = JSON.parse(text)
  } catch {
    throw new Error(`OHM: the answer is not JSON (it starts: ${text.slice(0, 100).replace(/\s+/g, ' ')})`)
  }
  // why: a query that runs out of time or memory is told in a remark of an answer that looks complete
  if (typeof answer?.remark === 'string' && /runtime error/i.test(answer.remark)) throw new Error(`OHM: ${answer.remark}`)
  const asked = new Set(ids)
  const elements = new Map()
  for (const element of answer?.elements ?? []) if (element?.type === 'relation' && asked.has(element.id)) elements.set(element.id, element)
  for (const id of ids) if (!elements.has(id)) throw new Error(`OHM: relation ${id} is not in the answer`)
  return new Map(
    ids.map((id) => {
      const element = elements.get(id)
      const { tags, version, timestamp } = element
      return [id, { name: tags?.name ?? null, version: version ?? null, timestamp: timestamp ?? null, polygons: assembleRelation(element, bridges.get(id) ?? null) }]
    }),
  )
}

/**
 * The shapes of OHM relations: Map(id → { name, version, timestamp, polygons }), the ids in ascending order,
 * `polygons` as MultiPolygon coordinates. One request asks for all the ids; its answer is cached in `cacheDir` as
 * ohm-relations-<12 hex of sha256 of the sorted ids>.json, so the same ids are never fetched twice and a new list
 * of ids is a new fetch. An answer that lacks a relation or has one that does not close throws and is not cached.
 * `sleep(ms)` waits between the tries of a failed request. `bridges` maps the id of a relation with gaps to the lines
 * that close them (assembleRelation).
 */
export async function loadOhm(ids, cacheDir, fetch = globalThis.fetch, { sleep = sleepFor, bridges = new Map() } = {}) {
  const sorted = sortedIds(ids)
  if (sorted.length === 0) return new Map()
  const file = join(cacheDir, `ohm-relations-${sha256(sorted.join(',')).slice(0, 12)}.json`)
  if (existsSync(file)) {
    try {
      return readAnswer(readFileSync(file, 'utf8'), sorted, bridges)
    } catch (err) {
      // why: the cache is only a shortcut; a file that is not a good answer is asked for again
      console.log(`OHM cache ${file} is not usable (${err.message}); asking again`)
    }
  }
  const text = await queryOhm(sorted, fetch, sleep)
  const relations = readAnswer(text, sorted, bridges)
  writeCache(file, text)
  return relations
}
