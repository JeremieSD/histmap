// The room of the province names (design spec 2026-10-26-historical-provinces-design.md, section 6.7): for each
// lettering of the era styles (PROVINCE_LETTERINGS of src/provinces.js), each name gets the first zoom of
// PROVINCE_FIT_ZOOMS (4 to 8) at which at most 5 % of its text box in that lettering lies on the land of another area
// of the snapshot (another state, a people, unclaimed land, a client area that no seed opens), or 99 when there is
// none; the names layer of each era style shows the name from the zoom of its own lettering. The sea, and land without
// an area in the border data, do not count: a name can run over the sea next to its coast, as on most maps.
//
// The box is an estimate of what MapLibre draws: the name in the lettering (its font by the glyph advances of the glyph
// file that MapLibre uses, in capitals when the lettering says so, with its letter spacing), broken into lines as
// MapLibre breaks it, at the size of PROVINCE_SIZE (src/provinces.js) at zoom z + 1 (a tile of zoom z shows up to zoom
// z + 0.99, and the text grows with the zoom), at the Mercator scale of zoom z (the box is largest at the lowest zoom of
// the step) at the latitude of the name.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PbfReader } from 'pbf'
import { PROVINCE_FIT_ZOOMS, PROVINCE_LETTERINGS, PROVINCE_NAME_MAX_WIDTH, PROVINCE_SIZE_BY_AREA, PROVINCE_SIZE_BY_ZOOM } from '../../src/provinces.js'
import { makeGrid, rasterisePolygons } from './grid.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const FONTS_DIR = resolve(here, '../../public/fonts')

/** The height of a line of a name (em): MapLibre's text-line-height, which the names layers keep. */
export const LINE_HEIGHT = 1.2
/** A name has room at a zoom when at most this part of its box lies on the land of another area. */
export const FIT_SHARE = 0.05
/** The zoom of a name that has room at no zoom of PROVINCE_FIT_ZOOMS: the names layer never shows it. */
export const NO_FIT = 99

const ONE_EM = 24 // a glyph file gives the advances in 24ths of an em (MapLibre's ONE_EM)
const TILE_PX = 512 // the world of MapLibre is 512 px wide at zoom 0
// the box is tested at SAMPLES_X x SAMPLES_Y points, the centres of a regular grid over it (5 % is 20 of them)
const SAMPLES_X = 40
const SAMPLES_Y = 10

// Linear interpolation over [x, y] stops, the end values held beyond the ends (as `interpolate` of MapLibre).
function interpolate(stops, x) {
  if (x <= stops[0][0]) return stops[0][1]
  for (let k = 1; k < stops.length; k++) {
    const [x1, y1] = stops[k]
    if (x > x1) continue
    const [x0, y0] = stops[k - 1]
    return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
  }
  return stops[stops.length - 1][1]
}

/** The text size in px of the name of a province of `area` km2 at `zoom`: PROVINCE_SIZE of src/provinces.js. */
export function nameSize(zoom, area) {
  return interpolate(PROVINCE_SIZE_BY_ZOOM, zoom) * interpolate(PROVINCE_SIZE_BY_AREA, area)
}

/**
 * The box of a text in em, { width, height }, as MapLibre lays it out (symbol/shaping.ts and tagged_string.ts of
 * maplibre-gl). `advances` maps a character to its advance (em); a character takes its advance and `spacing`, the
 * last one of a line without the spacing. A text wider than `maxWidth` breaks at spaces into the number of lines that
 * the width needs, at the breaks that make the lines least ragged; a line does not keep a space at its ends, and a word
 * wider than the limit stays whole. Each line is `lineHeight` high.
 */
export function textBox(text, { advances, spacing, maxWidth, lineHeight }) {
  const chars = [...text]
  const advance = (c) => {
    const a = advances.get(c)
    if (a === undefined) throw new Error(`textBox: no glyph for "${c}"`)
    return a + spacing
  }
  let total = 0
  for (const c of chars) total += advance(c)
  const target = total / Math.max(1, Math.ceil(total / maxWidth))
  // why: as MapLibre, a short last line costs half, a long one twice
  const badness = (width, last) => {
    const ragged = (width - target) ** 2
    if (!last) return ragged
    return width < target ? ragged / 2 : ragged * 2
  }
  // each break (after a space), with the best break before it and the badness of the lines up to it
  const breaks = []
  const evaluate = (index, x, last) => {
    let prior = null
    let best = badness(x, last)
    for (const b of breaks) {
      const value = badness(x - b.x, last) + b.badness
      if (value <= best) {
        prior = b
        best = value
      }
    }
    return { index, x, prior, badness: best }
  }
  // why: as in MapLibre, the position of a break leaves out the width of the spaces before it
  let x = 0
  for (let i = 0; i < chars.length; i++) {
    if (i > 0 && chars[i - 1] === ' ') breaks.push(evaluate(i, x, false))
    if (chars[i] !== ' ') x += advance(chars[i])
  }
  const ends = []
  for (let b = evaluate(chars.length, x, true); b !== null; b = b.prior) ends.unshift(b.index)
  let width = 0
  let start = 0
  for (const end of ends) {
    const line = chars.slice(start, end).join('').trim()
    start = end
    let w = 0
    for (const c of line) w += advance(c)
    if (line.length > 0) width = Math.max(width, w - spacing)
  }
  return { width, height: ends.length * lineHeight }
}

/** The advance (em) of each glyph of a glyph file of MapLibre (PBF: font stacks of glyphs), by character. */
export function glyphAdvances(file) {
  const advances = new Map()
  new PbfReader(readFileSync(file)).readFields((tag, _, pbf) => {
    if (tag !== 1) return // a font stack
    pbf.readMessage((field, __, stack) => {
      if (field !== 3) return // a glyph: id 1, advance 7
      const glyph = stack.readMessage((key, g, message) => {
        if (key === 1) g.id = message.readVarint()
        else if (key === 7) g.advance = message.readVarint()
      }, { id: -1, advance: 0 })
      advances.set(String.fromCodePoint(glyph.id), glyph.advance / ONE_EM)
    }, null)
  }, null)
  return advances
}

const fonts = new Map()
// The advances of a font, read once from the glyph file of the app (the names use A-Z, a-z and spaces, all in the range
// 0-255).
function fontAdvances(font) {
  if (!fonts.has(font)) fonts.set(font, glyphAdvances(join(FONTS_DIR, font, '0-255.pbf')))
  return fonts.get(font)
}

/**
 * Half the width and half the height in degrees, { hx, hy }, of the box of the name of a province of `area` km2 whose
 * point is at latitude `lat`, in `lettering` (an entry of PROVINCE_LETTERINGS), as the names layer shows it from
 * `zoom` on: the text size of zoom + 1 at the scale of `zoom` (degrees of latitude shrink with the cosine of the
 * latitude, as in Mercator).
 */
export function nameBox(name, area, lat, zoom, lettering) {
  const text = lettering.upper ? name.toUpperCase() : name
  const advances = fontAdvances(lettering.font)
  const { width, height } = textBox(text, { advances, spacing: lettering.spacing, maxWidth: PROVINCE_NAME_MAX_WIDTH, lineHeight: LINE_HEIGHT })
  // degrees of longitude for an em: the text size (px) at zoom + 1 times the degrees of a px at zoom
  const em = nameSize(zoom + 1, area) * (360 / (TILE_PX * 2 ** zoom))
  return { hx: (width * em) / 2, hy: (height * em * Math.cos((lat * Math.PI) / 180)) / 2 }
}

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

// The part of a box ({ hx, hy } about lon, lat) on a cell of `land` that is 1, at SAMPLES_X x SAMPLES_Y points.
function shareOnLand(grid, land, lon, lat, { hx, hy }) {
  let on = 0
  for (let a = 0; a < SAMPLES_X; a++) {
    const x = grid.xOf(lon - hx + ((a + 0.5) / SAMPLES_X) * 2 * hx)
    for (let c = 0; c < SAMPLES_Y; c++) {
      const y = grid.yOf(lat + hy - ((c + 0.5) / SAMPLES_Y) * 2 * hy)
      if (x >= 0 && x < grid.W && y >= 0 && y < grid.H && land[y * grid.W + x] === 1) on++
    }
  }
  return on / (SAMPLES_X * SAMPLES_Y)
}

/**
 * The first zoom with room for each name ({ name, area, point: [lon, lat] }) in each lettering, in the order of
 * `names`: for each name an object { [lettering.fit]: zoom } with a zoom of PROVINCE_FIT_ZOOMS, or NO_FIT, for each
 * lettering of `letterings` (default PROVINCE_LETTERINGS). `domain` and `other` are the polygons of the state and of
 * all other areas of the snapshot (splitAreas of table.mjs); `res` is the cell size of the land mask in degrees.
 */
export function fitZooms(names, { domain, other, res = 0.01, letterings = PROVINCE_LETTERINGS }) {
  if (names.length === 0) return []
  const kinds = Object.values(letterings)
  // the boxes of each name: by lettering, by zoom
  const boxes = names.map(({ name, area, point }) => kinds.map((lettering) => PROVINCE_FIT_ZOOMS.map((zoom) => nameBox(name, area, point[1], zoom, lettering))))
  // why: the mask covers the state and the box of every name at the first zoom (the largest: a box shrinks as the zoom
  // grows), which can reach far past the grid of the fill (the box of the state and 1 degree)
  const box = boundsOf(domain)
  names.forEach(({ point: [lon, lat] }, k) => {
    for (const byZoom of boxes[k]) {
      const { hx, hy } = byZoom[0]
      box[0] = Math.min(box[0], lon - hx)
      box[1] = Math.min(box[1], lat - hy)
      box[2] = Math.max(box[2], lon + hx)
      box[3] = Math.max(box[3], lat + hy)
    }
  })
  const [west, south, east, north] = [Math.floor(box[0]), Math.floor(box[1]), Math.ceil(box[2]), Math.ceil(box[3])]
  const grid = makeGrid([west, south, east, north], res)
  // 1 on the land of another area; where an area of the state overlaps another area, the land is the state's
  const near = other.filter((polygon) => {
    const [w, s, e, n] = boundsOf([polygon])
    return e >= west && w <= east && n >= south && s <= north
  })
  const land = new Uint8Array(grid.size)
  rasterisePolygons(grid, near, land, 1)
  rasterisePolygons(grid, domain, land, 0)
  return names.map(({ point: [lon, lat] }, k) => {
    const fits = {}
    kinds.forEach((lettering, l) => {
      // why: the zoom after the last one without room, not the first with room: a box that shrinks can have more land
      // in its share at a higher zoom (`room_later_fails`, `stableFit_sound` in proofs/Histmap/ProvinceFit.lean)
      const zoom = PROVINCE_FIT_ZOOMS.findLastIndex((_, z) => shareOnLand(grid, land, lon, lat, boxes[k][l][z]) > FIT_SHARE) + 1
      fits[lettering.fit] = zoom === PROVINCE_FIT_ZOOMS.length ? NO_FIT : PROVINCE_FIT_ZOOMS[zoom]
    })
    return fits
  })
}
