// Country table fixtures (Plan H, task 1): read the full border snapshots and write
//  - test/fixtures/countries/names-2000.json: every distinct area/label `name` and `ruler` in the snapshots
//    from the year 2000 on, with its feature count and total area (km², the area features it names or rules);
//  - test/fixtures/countries/neighbours-2000.json: the pairs of names whose areas touch in any snapshot
//    from the year 2000 on (the union over the snapshots, with the years of each pair).
// Touching: a vertex of one area is within 2 km of a boundary segment of the other (vertex-to-segment
// distance on a local flat projection). The line features carry no names, so they are not used.
// Usage: node scripts/countries/extract.mjs [bordersDir]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { polygonAreaKm2, polygonsOf } from '../borders/lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const FROM_YEAR = 2000;
/** Two areas touch when a vertex of one is this close to the other's boundary, km. */
export const TOUCH_KM = 2;
const KM_PER_DEG = 111.195;
// Grid cell for the segment index, degrees (larger than TOUCH_KM at all latitudes we search).
const CELL = 0.1;

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** Distinct names and rulers of the given snapshots: { name, roles, features, areaKm2, years }. */
export function namesOf(snapshots) {
  const rows = new Map();
  const row = (name) => {
    if (!rows.has(name)) rows.set(name, { name, roles: new Set(), features: 0, areaKm2: 0, years: new Set() });
    return rows.get(name);
  };
  for (const { year, areas, labels } of snapshots) {
    for (const f of areas) {
      const km2 = polygonsOf(f).reduce((s, p) => s + polygonAreaKm2(p), 0);
      const { name, ruler } = f.properties;
      const seen = new Set();
      for (const [role, value] of [['name', name], ['ruler', ruler]]) {
        if (!value) continue;
        const r = row(value);
        r.roles.add(role);
        r.years.add(year);
        // A name that is its own ruler counts its features and area once.
        if (seen.has(value)) continue;
        seen.add(value);
        r.features += 1;
        r.areaKm2 += km2;
      }
    }
    for (const f of labels) {
      for (const [role, value] of [['name', f.properties.name], ['ruler', f.properties.ruler]]) {
        if (!value) continue;
        const r = row(value);
        r.roles.add(role);
        r.years.add(year);
      }
    }
  }
  return [...rows.values()]
    .map((r) => ({ name: r.name, roles: [...r.roles].sort(), features: r.features, areaKm2: Math.round(r.areaKm2), years: [...r.years].sort((a, b) => a - b) }))
    .sort((a, b) => b.areaKm2 - a.areaKm2 || a.name.localeCompare(b.name));
}

/** Distance in km from point p to segment ab (lon/lat degrees, flat projection around p). */
function pointSegmentKm(p, a, b) {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const ax = (a[0] - p[0]) * k, ay = a[1] - p[1];
  const bx = (b[0] - p[0]) * k, by = b[1] - p[1];
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy) * KM_PER_DEG;
}

/** Sorted pairs [a, b] (a < b) of area names that touch (see TOUCH_KM). */
export function neighbourPairs(areas, touchKm = TOUCH_KM) {
  const rings = [];
  for (const f of areas) {
    const name = f.properties.name;
    if (!name) continue;
    for (const poly of polygonsOf(f)) for (const ring of poly) rings.push({ name, ring });
  }
  // Index every segment by the grid cells of its bounding box (grown by the touch distance).
  const grid = new Map();
  const pad = touchKm / KM_PER_DEG;
  for (const { name, ring } of rings) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = ring[i], b = ring[i + 1];
      const x0 = Math.floor((Math.min(a[0], b[0]) - pad * 4) / CELL), x1 = Math.floor((Math.max(a[0], b[0]) + pad * 4) / CELL);
      const y0 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL), y1 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push({ name, a, b });
      }
    }
  }
  const pairs = new Set();
  for (const { name, ring } of rings) {
    for (const p of ring) {
      const cell = grid.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`) ?? [];
      for (const s of cell) {
        if (s.name === name) continue;
        const key = name < s.name ? `${name}\u0000${s.name}` : `${s.name}\u0000${name}`;
        if (pairs.has(key)) continue;
        if (pointSegmentKm(p, s.a, s.b) <= touchKm) pairs.add(key);
      }
    }
  }
  return [...pairs].map((k) => k.split('\u0000')).sort((x, y) => x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]));
}

function main() {
  const dir = process.argv[2] ?? join(WEB, 'public', 'data', 'borders');
  const index = readJson(join(dir, 'index.json')).filter((e) => e.year >= FROM_YEAR);
  const snapshots = index.map((e) => ({
    year: e.year,
    areas: readJson(join(dir, e.areas)).features,
    labels: readJson(join(dir, e.lines)).features.filter((f) => f.properties.k === 'label'),
  }));
  const out = join(WEB, 'test', 'fixtures', 'countries');
  mkdirSync(out, { recursive: true });
  const names = namesOf(snapshots);
  writeFileSync(join(out, 'names-2000.json'), `${JSON.stringify({ years: index.map((e) => e.year), names }, null, 1)}\n`);
  // Union of the touching pairs of every snapshot, with the years in which they touch.
  const union = new Map();
  for (const s of snapshots) {
    for (const [a, b] of neighbourPairs(s.areas)) {
      const key = `${a}\u0000${b}`;
      if (!union.has(key)) union.set(key, [a, b, []]);
      union.get(key)[2].push(s.year);
    }
  }
  const pairs = [...union.values()].sort((x, y) => x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]));
  writeFileSync(join(out, 'neighbours-2000.json'), `${JSON.stringify({ years: index.map((e) => e.year), touchKm: TOUCH_KM, pairs })}\n`);
  console.log(`${names.length} names (years ${index.map((e) => e.year).join(', ')}), ${pairs.length} neighbour pairs`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
