// The province table of one state (design spec section 7): the checks the build makes on it, the provinces and the
// barrier set of a year, and the choice of the state's areas in a border snapshot. Pure functions; no files here.
//
// A table is { state, rulers: [name], barriers: [{ from, to, set }],
//   provinces: [{ id, name, en, qid?, from, to, seeds?, ohm?, maxKm?, note? }] }
// with astronomical years (1 BCE = 0); from is included, to is not.

/** The barrier sets a table can name: the AWMC province boundary lines of about 200 CE and after Diocletian. */
export const BARRIER_SETS = ['awmc-200', 'awmc-late']

// the box that the seeds of a table must lie in (Europe, the Near East, North Africa): a seed outside it is a typing mistake
const SEED_LON = [-30, 80]
const SEED_LAT = [0, 65]
const NAME = /^[A-Za-z]+( [A-Za-z]+)*$/ // plain Latin letters and single spaces (the city rule)
const REGION_NUMBER = /^Regio [IVXLC]+$/ // "Regio I": the Augustan regions of Italy have names, not numbers, on the map
const QID = /^Q[1-9][0-9]*$/

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const isWord = (v) => typeof v === 'string' && v.trim() !== ''
// an empty list counts as none: `seeds: []` gives no seed
const present = (v) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)

function checkSeeds(label, seeds, errors) {
  if (!Array.isArray(seeds)) {
    errors.push(`${label}: seeds must be a list of [lon, lat]`)
    return
  }
  for (const seed of seeds) {
    if (!Array.isArray(seed) || seed.length !== 2 || !seed.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      errors.push(`${label}: seed ${JSON.stringify(seed)} is not [lon, lat]`)
    } else if (seed[0] < SEED_LON[0] || seed[0] > SEED_LON[1] || seed[1] < SEED_LAT[0] || seed[1] > SEED_LAT[1]) {
      errors.push(`${label}: seed [${seed[0]}, ${seed[1]}] is outside lon ${SEED_LON[0]}..${SEED_LON[1]}, lat ${SEED_LAT[0]}..${SEED_LAT[1]}`)
    }
  }
}

function checkProvince(p, label, errors) {
  if (!isWord(p.name)) {
    errors.push(`${label}: name must be a non-empty string`)
  } else {
    if (!NAME.test(p.name)) errors.push(`${label}: name "${p.name}" must use the letters A-Z and single spaces only`)
    if (p.name.startsWith('Provincia ')) errors.push(`${label}: name "${p.name}" must not start with "Provincia "`)
    if (REGION_NUMBER.test(p.name)) errors.push(`${label}: name "${p.name}" is a numbered region; use the name of the region`)
  }
  if (!isWord(p.en)) errors.push(`${label}: en must be a non-empty string`)
  if (p.qid !== undefined && !(typeof p.qid === 'string' && QID.test(p.qid))) {
    errors.push(`${label}: qid ${JSON.stringify(p.qid)} is not a Wikidata item (Q and digits)`)
  }
  if (!Number.isInteger(p.from)) errors.push(`${label}: from must be a whole year`)
  if (!Number.isInteger(p.to)) errors.push(`${label}: to must be a whole year`)
  if (Number.isInteger(p.from) && Number.isInteger(p.to) && p.from >= p.to) {
    errors.push(`${label}: from ${p.from} is not before to ${p.to}`)
  }
  if (!present(p.seeds) && !present(p.ohm)) errors.push(`${label}: needs seeds or ohm (a capital or a shape)`)
  if (present(p.seeds)) checkSeeds(label, p.seeds, errors)
  if (present(p.ohm) && !(Array.isArray(p.ohm) && p.ohm.every((id) => Number.isSafeInteger(id) && id > 0))) {
    errors.push(`${label}: ohm must be a list of relation ids (positive whole numbers)`)
  }
  if (p.maxKm !== undefined && !(typeof p.maxKm === 'number' && Number.isFinite(p.maxKm) && p.maxKm > 0)) {
    errors.push(`${label}: maxKm must be a positive number`)
  }
}

function checkBarriers(barriers, errors) {
  if (barriers === undefined) return // a state without barrier lines has none
  if (!Array.isArray(barriers)) {
    errors.push('barriers must be a list')
    return
  }
  const periods = []
  barriers.forEach((b, i) => {
    const label = `barriers[${i}]`
    if (!isObject(b)) {
      errors.push(`${label}: is not an object`)
      return
    }
    if (!BARRIER_SETS.includes(b.set)) errors.push(`${label}: unknown set ${JSON.stringify(b.set)} (use ${BARRIER_SETS.join(' or ')})`)
    if (!Number.isInteger(b.from) || !Number.isInteger(b.to)) errors.push(`${label}: from and to must be whole years`)
    else if (b.from >= b.to) errors.push(`${label}: from ${b.from} is not before to ${b.to}`)
    else periods.push({ i, set: b.set, from: b.from, to: b.to })
  })
  // why: sorted by start, each period is compared with the one that reaches farthest so far, so a long period that
  // overlaps a later one is found even when a short period lies between them
  periods.sort((a, b) => a.from - b.from || a.i - b.i)
  let reach = periods[0]
  for (const period of periods.slice(1)) {
    if (period.from < reach.to) {
      const text = (b) => `barriers[${b.i}] (${b.set}, ${b.from} to ${b.to})`
      errors.push(`${text(period)} overlaps ${text(reach)}`)
    }
    if (period.to > reach.to) reach = period
  }
}

/**
 * The defects of a province table, as a list of messages (empty: the table is valid). Each message names the bad
 * entry: `province "<id>": ...` (`provinces[<n>]` for an entry without an id) or `barriers[<n>]: ...`.
 */
export function validateTable(table) {
  if (!isObject(table)) return ['the table is not an object']
  const errors = []
  if (!isWord(table.state)) errors.push('state must be a non-empty string')
  if (!Array.isArray(table.rulers) || table.rulers.length === 0) {
    errors.push('rulers must be a non-empty list of names')
  } else {
    table.rulers.forEach((r, i) => {
      if (!isWord(r)) errors.push(`rulers[${i}] must be a non-empty string`)
    })
  }
  checkBarriers(table.barriers, errors)
  if (!Array.isArray(table.provinces)) {
    errors.push('provinces must be a list')
    return errors
  }
  const ids = new Set()
  table.provinces.forEach((p, i) => {
    if (!isObject(p)) {
      errors.push(`provinces[${i}]: is not an object`)
      return
    }
    const named = isWord(p.id)
    const label = named ? `province "${p.id}"` : `provinces[${i}]`
    if (!named) errors.push(`${label}: id must be a non-empty string`)
    else if (ids.has(p.id)) errors.push(`${label}: duplicate id`)
    else ids.add(p.id)
    checkProvince(p, label, errors)
  })
  return errors
}

/** The entries of the table that exist in `year` (from <= year < to), in table order. */
export function activeProvinces(table, year) {
  return (table.provinces ?? []).filter((p) => p.from <= year && year < p.to)
}

/** The name of the barrier set that holds in `year` (from <= year < to), or null. */
export function barrierSetFor(table, year) {
  return (table.barriers ?? []).find((b) => b.from <= year && year < b.to)?.set ?? null
}

/**
 * True when [lon, lat] lies in the polygon (GeoJSON Polygon coordinates: the outer ring, then the holes), by the
 * even-odd rule. A ring that is not closed is closed. A point on an edge may count as in or out.
 */
export function pointInPolygon([lon, lat], polygon) {
  let inside = false
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

// the Polygon coordinates of a geometry: one for a Polygon, one per part for a MultiPolygon, none for anything else
function polygonsOf(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates]
  return geometry?.type === 'MultiPolygon' ? geometry.coordinates : []
}

/**
 * The polygons of the state in a border snapshot: a flat list of GeoJSON Polygon coordinates (outer ring, then
 * holes) of the areas (`properties.k === 'area'`) whose ruler is one of `rulers`, a MultiPolygon giving one
 * polygon per part. A client area (its ruler is one of `rulers`, its name is not: "Judea" under "Roman Empire") is
 * taken only when one of `seeds` ([lon, lat]) lies in it, and then with all its parts.
 */
export function domainPolygons(features, rulers, seeds = []) {
  return splitAreas(features, rulers, seeds).domain
}

/**
 * The areas of a border snapshot in two flat lists of Polygon coordinates: `domain`, the polygons of the state (see
 * domainPolygons), and `other`, the polygons of every other area: another state, a people, unclaimed land (no name
 * and no ruler) and a client area that no seed opens. The province names must not lie on the land of `other`.
 */
export function splitAreas(features, rulers, seeds = []) {
  const own = new Set(rulers)
  const domain = []
  const other = []
  for (const feature of features) {
    const p = feature?.properties
    if (p?.k !== 'area') continue
    const parts = polygonsOf(feature.geometry)
    const ours = own.has(p.ruler) && (own.has(p.name) || parts.some((part) => seeds.some((seed) => pointInPolygon(seed, part))))
    if (ours) domain.push(...parts)
    else other.push(...parts)
  }
  return { domain, other }
}
