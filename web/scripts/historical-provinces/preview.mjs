// Draws the historical provinces of border snapshots to look at: the areas of the state, the lines between the
// provinces (solid where an open source gives them, dotted where they are computed) and the names, in an
// equirectangular view of the provinces, to web/perf-out/provinces/<year>.svg (and <year>.png with --png).
// Usage: node scripts/historical-provinces/preview.mjs --out <dir> --years 117,200 [--png]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readTables } from './build.mjs'
import { activeProvinces } from './table.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const PREVIEW_DIR = resolve(here, '../../perf-out/provinces')
const WIDTH = 1800 // pixels
const MARGIN = 2 // degrees around the view (a name is wider than its point)
const CULL = 5 // areas this many degrees beyond the view are not drawn
const GRATICULE = 5 // degrees between the grid lines

const escapeXml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const polygonsOf = (geometry) => (geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [])
const pointsOf = (geometry) => (geometry?.type === 'Point' ? [geometry.coordinates] : geometry?.type === 'LineString' ? geometry.coordinates : [])

function extend(box, [lon, lat]) {
  if (lon < box[0]) box[0] = lon
  if (lat < box[1]) box[1] = lat
  if (lon > box[2]) box[2] = lon
  if (lat > box[3]) box[3] = lat
}

/**
 * An SVG of one snapshot. `areas` are the features of its areas file, `rulers` the names that the state's areas have
 * as ruler, `provinces` the features of its provinces file (none is fine: the areas alone are drawn). The view is the
 * box of the state's areas and the provinces with a margin of 2 degrees (so the land that no province reaches shows
 * too), drawn as plate carree with the longitude scaled by the cosine of the middle latitude.
 */
export function previewSvg({ year, state, areas, rulers, provinces, width = WIDTH }) {
  const own = new Set(rulers)
  const isOwn = (f) => own.has(f.properties?.ruler)
  const areaFeatures = areas.filter((f) => f.properties?.k === 'area')
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const f of provinces) for (const point of pointsOf(f.geometry)) extend(box, point)
  for (const f of areaFeatures.filter(isOwn)) for (const polygon of polygonsOf(f.geometry)) for (const point of polygon[0]) extend(box, point)
  if (!Number.isFinite(box[0])) return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="60"><text x="10" y="35" font-size="16">${escapeXml(state)} ${year}: nothing to draw</text></svg>`
  const [west, south, east, north] = [box[0] - MARGIN, box[1] - MARGIN, box[2] + MARGIN, box[3] + MARGIN]
  const cosine = Math.cos((((south + north) / 2) * Math.PI) / 180)
  const scale = width / ((east - west) * cosine) // pixels a degree of latitude
  const height = Math.round((north - south) * scale)
  const x = (lon) => ((lon - west) * cosine * scale).toFixed(1)
  const y = (lat) => ((north - lat) * scale).toFixed(1)
  const path = (polygons) =>
    polygons.map((polygon) => polygon.map((r) => `M${r.map(([lon, lat]) => `${x(lon)},${y(lat)}`).join('L')}Z`).join('')).join('')

  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Georgia, serif">`,
    `<rect width="${width}" height="${height}" fill="#d9e6ee"/>`,
  ]
  // the land: other rulers first, so the state is on top
  for (const f of [...areaFeatures.filter((a) => !isOwn(a)), ...areaFeatures.filter(isOwn)]) {
    const polygons = polygonsOf(f.geometry).filter((polygon) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity]
      for (const point of polygon[0]) extend(b, point)
      return b[2] >= west - CULL && b[0] <= east + CULL && b[3] >= south - CULL && b[1] <= north + CULL
    })
    if (polygons.length === 0) continue
    out.push(
      isOwn(f)
        ? `<path class="state" fill="#ead9a8" stroke="#8a7647" stroke-width="1" fill-rule="evenodd" d="${path(polygons)}"/>`
        : `<path class="land" fill="#f2efe6" stroke="#bdb7a6" stroke-width="0.8" fill-rule="evenodd" d="${path(polygons)}"/>`,
    )
  }
  // a grid of degrees to compare positions with a map
  for (let lon = Math.ceil(west / GRATICULE) * GRATICULE; lon <= east; lon += GRATICULE) {
    out.push(`<line x1="${x(lon)}" y1="0" x2="${x(lon)}" y2="${height}" stroke="#778" stroke-width="0.4"/>`, `<text x="${Number(x(lon)) + 3}" y="${height - 4}" font-size="11" fill="#556">${lon}E</text>`)
  }
  for (let lat = Math.ceil(south / GRATICULE) * GRATICULE; lat <= north; lat += GRATICULE) {
    out.push(`<line x1="0" y1="${y(lat)}" x2="${width}" y2="${y(lat)}" stroke="#778" stroke-width="0.4"/>`, `<text x="3" y="${Number(y(lat)) - 3}" font-size="11" fill="#556">${lat}N</text>`)
  }
  // the lines: one style for a line from a source, dots for a computed line
  let solid = 0
  let dotted = 0
  for (const f of provinces) {
    if (f.properties?.k !== 'pline') continue
    const d = `M${f.geometry.coordinates.map(([lon, lat]) => `${x(lon)},${y(lat)}`).join('L')}`
    if (f.properties.a === 1) {
      dotted++
      out.push(`<path d="${d}" fill="none" stroke="#7a1f1f" stroke-width="2.2" stroke-dasharray="0.1 5" stroke-linecap="round"/>`)
    } else {
      solid++
      out.push(`<path d="${d}" fill="none" stroke="#7a1f1f" stroke-width="1.5"/>`)
    }
  }
  // the names, larger for a larger province
  let names = 0
  for (const f of provinces) {
    if (f.properties?.k !== 'plabel') continue
    names++
    const size = Math.max(10, Math.min(18, 6 + Math.sqrt(f.properties.area) / 35))
    const [lon, lat] = f.geometry.coordinates
    out.push(
      `<text x="${x(lon)}" y="${y(lat)}" font-size="${size.toFixed(1)}" text-anchor="middle" fill="#2a1c14" stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${escapeXml(f.properties.name)}</text>`,
    )
  }
  out.push(
    `<text x="12" y="28" font-size="22" font-weight="bold" fill="#2a1c14" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${escapeXml(state)} ${year}</text>`,
    `<text x="12" y="48" font-size="13" fill="#2a1c14" stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${names} names, ${solid} solid lines (from a source), ${dotted} dotted lines (computed)</text>`,
    '</svg>',
  )
  return out.join('\n')
}

async function main() {
  const args = { png: false }
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i]
    if (arg === '--png') args.png = true
    else if ((arg === '--out' || arg === '--years') && process.argv[i + 1] !== undefined) args[arg.slice(2)] = process.argv[++i]
    else args.out = undefined
  }
  const years = args.years?.split(',').map(Number)
  if (!args.out || !years || years.some((y) => !Number.isInteger(y))) {
    console.error('usage: node scripts/historical-provinces/preview.mjs --out <dir> --years 117,200 [--png]')
    process.exit(1)
  }
  const bordersDir = join(args.out, 'borders')
  const index = JSON.parse(readFileSync(join(bordersDir, 'index.json'), 'utf8'))
  const tables = readTables().map(({ table }) => table)
  mkdirSync(PREVIEW_DIR, { recursive: true })
  const images = []
  for (const year of years) {
    const entry = index.find((e) => e.year === year)
    if (!entry) {
      console.error(`${year}: not a snapshot of ${bordersDir}`)
      continue
    }
    if (!entry.provinces || !existsSync(join(bordersDir, entry.provinces))) {
      console.error(`${year}: no provinces file (run npm run historical-provinces first)`)
      continue
    }
    const areas = JSON.parse(readFileSync(join(bordersDir, entry.areas), 'utf8')).features
    const provinces = JSON.parse(readFileSync(join(bordersDir, entry.provinces), 'utf8')).features
    const states = tables.filter((t) => activeProvinces(t, year).length > 0)
    const svg = previewSvg({ year, state: states.map((t) => t.state).join(', '), areas, rulers: states.flatMap((t) => t.rulers), provinces })
    const file = join(PREVIEW_DIR, `${year}.svg`)
    writeFileSync(file, svg)
    console.log(file)
    images.push({ year, svg })
  }
  if (args.png && images.length > 0) {
    // why: loaded only for --png, so the SVG preview needs no browser
    const { chromium } = await import('@playwright/test')
    const browser = await chromium.launch()
    try {
      for (const { year, svg } of images) {
        const [, width, height] = /width="(\d+)" height="(\d+)"/.exec(svg)
        const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } })
        await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`)
        const file = join(PREVIEW_DIR, `${year}.png`)
        await page.screenshot({ path: file })
        await page.close()
        console.log(file)
      }
    } finally {
      await browser.close()
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
