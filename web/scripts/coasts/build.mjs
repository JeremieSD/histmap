// Builds src/era-styles/old-water.json (Plan I task 8, spec 5a "Dynamic coasts"): the dated "old water"
// areas that the older era styles paint as sea while the map year is in their range, and their old shore lines.
// Usage: node scripts/coasts/build.mjs [--cache <dir>]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simplifyLine } from '../provinces/lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(here, 'old-water.geojson');
const OUT = resolve(here, '../../src/era-styles/old-water.json');
const NE_FILE = 'ne_10m_lakes_historic.geojson';
const NE_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/693f11422f4e08d2da4566b854dda53eb7c39fb3/geojson/${NE_FILE}`;
/** Douglas–Peucker tolerance (degrees) for the large Natural Earth shapes; the hand shapes have few vertices already. */
const NE_TOLERANCE = 0.01;
const MAX_BYTES = 80 * 1024;

const args = { cache: resolve(here, '../../../../histmap-coasts-cache') };
for (let i = 2; i < process.argv.length; i += 2) {
  if (process.argv[i] !== '--cache' || !process.argv[i + 1]) {
    console.error('usage: node scripts/coasts/build.mjs [--cache <dir>]');
    process.exit(1);
  }
  args.cache = resolve(process.argv[i + 1]);
}
const pinned = JSON.parse(readFileSync(join(here, 'files.json'), 'utf8'));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Path of the cached Natural Earth file; downloads it when it is missing or its checksum is wrong. */
async function cached(file, url) {
  mkdirSync(args.cache, { recursive: true });
  const path = join(args.cache, file);
  if (existsSync(path) && sha256(readFileSync(path)) === pinned[file]) return path;
  console.log(`download ${file}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== pinned[file]) throw new Error(`${file}: checksum does not match files.json`);
  writeFileSync(`${path}.part`, buf);
  renameSync(`${path}.part`, path);
  return path;
}

/** `coords` rounded to 3 decimals (about 100 m), without the repeated points that the rounding makes. */
function round(coords) {
  const out = [];
  for (const [x, y] of coords) {
    const p = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
    const last = out.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}

/** The polygons (arrays of rings) of a Polygon or MultiPolygon. */
const polygonsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/** A closed ring, simplified with `tol` and rounded; null when it gets too small. */
function cleanRing(ring, tol) {
  const r = round(simplifyLine(ring, tol));
  return r.length >= 4 ? r : null;
}

/** The shore lines of one area: `shore` "all" = every ring; else `[[start, end, from?], ...]` vertex ranges of the outer ring. */
function shoreLines(area, polygons) {
  const { shore } = area.properties;
  if (shore === 'all') return [{ from: null, lines: polygons.flat() }];
  if (!Array.isArray(shore)) throw new Error(`${area.properties.id}: shore must be "all" or a list of vertex ranges`);
  if (shore.length && polygons.length !== 1) throw new Error(`${area.properties.id}: vertex ranges need a single polygon`);
  const ring = area.geometry?.coordinates[0];
  const byFrom = new Map();
  for (const [start, end, from = null] of shore) {
    if (!(start >= 0 && end > start && end < ring.length)) throw new Error(`${area.properties.id}: bad shore range ${start}-${end}`);
    if (!byFrom.has(from)) byFrom.set(from, []);
    byFrom.get(from).push(round(ring.slice(start, end + 1)));
  }
  return [...byFrom].map(([from, lines]) => ({ from, lines }));
}

const later = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));

const source = JSON.parse(readFileSync(SOURCE, 'utf8'));
const needsNe = source.features.some((f) => f.properties.ne);
const ne = needsNe ? JSON.parse(readFileSync(await cached(NE_FILE, NE_URL), 'utf8')) : null;

const features = [];
for (const area of source.features) {
  const { id, name, from, to, ne: neName } = area.properties;
  let geometry = area.geometry;
  let tol = 0;
  if (neName) {
    const match = ne.features.filter((f) => f.properties.name === neName);
    if (match.length !== 1) throw new Error(`${id}: ${match.length} Natural Earth features named ${neName}`);
    geometry = match[0].geometry;
    tol = NE_TOLERANCE;
  }
  if (!geometry) throw new Error(`${id}: no geometry`);
  const polygons = polygonsOf(geometry)
    .map((rings) => rings.map((r) => cleanRing(r, tol)).filter(Boolean))
    .filter((rings) => rings.length);
  const shape = polygons.length === 1
    ? { type: 'Polygon', coordinates: polygons[0] }
    : { type: 'MultiPolygon', coordinates: polygons };
  features.push({ type: 'Feature', properties: { k: 'water', id, name, from, to }, geometry: shape });
  for (const { from: shoreFrom, lines } of shoreLines({ ...area, geometry }, polygons)) {
    features.push({
      type: 'Feature',
      properties: { k: 'shore', id, from: later(from, shoreFrom), to },
      geometry: lines.length === 1 ? { type: 'LineString', coordinates: lines[0] } : { type: 'MultiLineString', coordinates: lines },
    });
  }
}

const text = JSON.stringify({ type: 'FeatureCollection', features });
if (text.length > MAX_BYTES) throw new Error(`old-water.json: ${text.length} bytes, above ${MAX_BYTES}`);
writeFileSync(`${OUT}.part`, text);
renameSync(`${OUT}.part`, OUT);
const areas = features.filter((f) => f.properties.k === 'water').length;
console.log(`old-water.json: ${areas} areas, ${features.length - areas} shore features, ${(text.length / 1024).toFixed(1)} KB`);
