// Historical border snapshots: turn one historical-basemaps world file into area, line and label features.
import polylabel from 'polylabel';

const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

const round = (v) => Math.round(v * 1e4) / 1e4;
const vkey = (c) => `${c[0]},${c[1]}`;

/** Astronomical year of a world file: `world_bc1000.geojson` -> -999, `world_1500.geojson` -> 1500. */
export function yearFromFile(name) {
  const m = /world_(bc)?(\d+)\.geojson$/.exec(name);
  if (!m) throw new Error(`not a world file: ${name}`);
  const y = Number(m[2]);
  return m[1] ? 1 - y : y;
}

function planarArea(ring) {
  let s = 0;
  for (let i = 0; i + 1 < ring.length; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return s / 2;
}

/** Rounded ring without repeated points, closed; null if it has no area. */
function cleanRing(ring) {
  const out = [];
  for (const c of ring ?? []) {
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return null;
    const p = [round(c[0]), round(c[1])];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  if (out.length && vkey(out[0]) !== vkey(out[out.length - 1])) out.push(out[0]);
  if (out.length < 4 || planarArea(out) === 0) return null;
  return out;
}

/** Rings turned so that `clockwise` is true for holes, false for outer rings. */
function orient(ring, clockwise) {
  return planarArea(ring) < 0 === clockwise ? ring : ring.slice().reverse();
}

/** The cleaned polygons of a feature (outer ring counter-clockwise, holes clockwise). */
function polygonsOf(feature) {
  const g = feature?.geometry;
  const raw = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
  const polys = [];
  for (const rings of raw ?? []) {
    const outer = cleanRing(rings?.[0]);
    if (!outer) continue;
    const holes = rings.slice(1).map(cleanRing).filter(Boolean);
    polys.push([orient(outer, false), ...holes.map((h) => orient(h, true))]);
  }
  return polys;
}

function precision(feature) {
  const p = Number(feature.properties?.BORDERPRECISION);
  return p >= 1 ? p : 1;
}

function rulerOf(feature) {
  return feature.properties?.SUBJECTO || feature.properties?.NAME || null;
}

/** All ring segments, by direction-free key: `{ a, b, fwd: Set<feature>, back: Set<feature>, hole }`. */
function segmentIndex(features) {
  const segs = new Map();
  features.forEach((f, i) => {
    for (const poly of polygonsOf(f)) {
      poly.forEach((ring, r) => {
        for (let j = 0; j + 1 < ring.length; j++) {
          const p = ring[j];
          const q = ring[j + 1];
          const pk = vkey(p);
          const qk = vkey(q);
          const fwd = pk < qk;
          const key = fwd ? `${pk}|${qk}` : `${qk}|${pk}`;
          let s = segs.get(key);
          if (!s) segs.set(key, (s = { a: fwd ? p : q, b: fwd ? q : p, fwd: new Set(), back: new Set(), hole: true }));
          (fwd ? s.fwd : s.back).add(i);
          if (r === 0) s.hole = false;
        }
      });
    }
  });
  return segs;
}

/** True if different polygons lie on the two sides of the segment. */
function twoSided(s) {
  for (const f of s.fwd) for (const g of s.back) if (f !== g) return true;
  return false;
}

/** Joins segments `{ a, b, p }` into LineStrings; lines break where 3+ segments meet or `p` changes. */
function mergeSegments(segs) {
  const at = new Map();
  segs.forEach((s, i) => {
    for (const c of [s.a, s.b]) {
      const k = vkey(c);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(i);
    }
  });
  const isNode = (k) => {
    const l = at.get(k);
    return l.length !== 2 || segs[l[0]].p !== segs[l[1]].p;
  };
  const used = new Uint8Array(segs.length);
  const lines = [];
  function walk(start, first) {
    const coords = [start];
    let cur = start;
    let i = first;
    for (;;) {
      used[i] = 1;
      const s = segs[i];
      cur = vkey(s.a) === vkey(cur) ? s.b : s.a;
      coords.push(cur);
      const k = vkey(cur);
      if (isNode(k)) break;
      const next = at.get(k).find((j) => !used[j]);
      if (next === undefined) break;
      i = next;
    }
    lines.push({ type: 'Feature', properties: { k: 'line', p: segs[first].p }, geometry: { type: 'LineString', coordinates: coords } });
  }
  for (const [k, list] of at) {
    if (!isNode(k)) continue;
    for (const i of list) if (!used[i]) walk(vkey(segs[i].a) === k ? segs[i].a : segs[i].b, i);
  }
  segs.forEach((s, i) => {
    if (!used[i]) walk(s.a, i);
  });
  return lines;
}

const onEdgeOfWorld = (a, b) =>
  (Math.abs(a[0]) >= 180 && Math.abs(b[0]) >= 180) || (Math.abs(a[1]) >= 89.99 && Math.abs(b[1]) >= 89.99);

/**
 * Border lines: ring segments with different polygons on the two sides, plus (with a land `mask`)
 * one-sided outer-ring segments far inland, which border unclaimed land. Coasts and lake shores
 * (holes, Natural Earth lakes) are dropped.
 * Each line has `p` = the lowest BORDERPRECISION of its polygons (missing -> 1).
 */
export function borderLines(features, mask = null) {
  const kept = [];
  for (const s of segmentIndex(features).values()) {
    const owners = new Set([...s.fwd, ...s.back]);
    let keep;
    if (twoSided(s)) keep = true;
    else if (s.fwd.size && s.back.size) keep = false; // seam inside one polygon set
    else keep = !!mask && !s.hole && !onEdgeOfWorld(s.a, s.b) && mask.inland([(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]);
    if (!keep) continue;
    let p = Infinity;
    for (const i of owners) p = Math.min(p, precision(features[i]));
    kept.push({ a: s.a, b: s.b, p });
  }
  return mergeSegments(kept);
}

/**
 * Land mask from Natural Earth land (and lake) polygons. `inland(p)` is true for a point on land
 * that is more than `buffer` degrees from any coast or lake shore.
 */
export function landMask(land, lakes = null, buffer = 0.3) {
  const CELL = 0.25;
  const ROW = 0.5;
  const cells = new Map();
  const rows = new Map();
  const add = (m, k, v) => {
    let l = m.get(k);
    if (!l) m.set(k, (l = []));
    l.push(v);
  };
  for (const fc of [land, lakes]) {
    for (const f of fc?.features ?? []) {
      for (const poly of polygonsOf(f)) {
        for (const ring of poly) {
          for (let j = 0; j + 1 < ring.length; j++) {
            const a = ring[j];
            const b = ring[j + 1];
            const seg = [a, b];
            const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2)));
            const seen = new Set();
            for (let t = 0; t <= n; t++) {
              const k = `${Math.floor((a[0] + ((b[0] - a[0]) * t) / n) / CELL)}:${Math.floor((a[1] + ((b[1] - a[1]) * t) / n) / CELL)}`;
              if (!seen.has(k)) add(cells, k, seg), seen.add(k);
            }
            const y0 = Math.floor(Math.min(a[1], b[1]) / ROW);
            const y1 = Math.floor(Math.max(a[1], b[1]) / ROW);
            for (let y = y0; y <= y1; y++) add(rows, y, seg);
          }
        }
      }
    }
  }
  function onLand([x, y]) {
    let inside = false;
    for (const [a, b] of rows.get(Math.floor(y / ROW)) ?? []) {
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
    }
    return inside;
  }
  function nearShore(p) {
    const r = Math.ceil(buffer / CELL);
    const cx = Math.floor(p[0] / CELL);
    const cy = Math.floor(p[1] / CELL);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (const [a, b] of cells.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const ex = b[0] - a[0];
          const ey = b[1] - a[1];
          const len2 = ex * ex + ey * ey;
          const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / len2)) : 0;
          if (Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey) <= buffer) return true;
        }
      }
    }
    return false;
  }
  return { inland: (p) => onLand(p) && !nearShore(p) };
}

/** Area of a ring on the sphere, km² (always positive). */
function ringAreaKm2(ring) {
  let s = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    s += (x2 - x1) * RAD * (2 + Math.sin(y1 * RAD) + Math.sin(y2 * RAD));
  }
  return Math.abs((s * EARTH_RADIUS_KM * EARTH_RADIUS_KM) / 2);
}

function polygonAreaKm2(poly) {
  return Math.max(0, poly.reduce((s, ring, i) => s + (i ? -1 : 1) * ringAreaKm2(ring), 0));
}

/** One label point per NAME, on the pole of inaccessibility of its largest polygon; `area` = all its polygons, km². */
export function labelPoints(features) {
  const byName = new Map();
  for (const f of features) {
    const name = f.properties?.NAME;
    if (!name?.trim()) continue;
    let e = byName.get(name);
    if (!e) byName.set(name, (e = { area: 0, best: null, bestArea: -1, ruler: null }));
    for (const poly of polygonsOf(f)) {
      const a = polygonAreaKm2(poly);
      e.area += a;
      if (a > e.bestArea) Object.assign(e, { best: poly, bestArea: a, ruler: rulerOf(f) });
    }
  }
  const out = [];
  for (const [name, e] of byName) {
    if (!e.best) continue;
    // Precision scales with the polygon: polylabel does not split cells larger than the precision.
    const xs = e.best[0].map((c) => c[0]);
    const ys = e.best[0].map((c) => c[1]);
    const size = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const [x, y] = polylabel(e.best, Math.min(0.5, size / 20));
    out.push({
      type: 'Feature',
      properties: { k: 'label', name, ruler: e.ruler, area: Math.round(e.area) },
      geometry: { type: 'Point', coordinates: [round(x), round(y)] },
    });
  }
  return out;
}

/** FNV-1a hash, so a ruler tries the same colour in every snapshot. */
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Colour index 0..k-1 per ruler (SUBJECTO, else NAME); rulers that share a border segment differ where possible. */
export function colourIndexes(features, k = 7) {
  const area = new Map();
  const near = new Map();
  features.forEach((f) => {
    const r = rulerOf(f);
    if (r === null) return;
    area.set(r, (area.get(r) ?? 0) + polygonsOf(f).reduce((s, p) => s + polygonAreaKm2(p), 0));
    if (!near.has(r)) near.set(r, new Set());
  });
  for (const s of segmentIndex(features).values()) {
    const rulers = new Set();
    for (const i of [...s.fwd, ...s.back]) {
      const r = rulerOf(features[i]);
      if (r !== null) rulers.add(r);
    }
    if (rulers.size < 2) continue;
    for (const r of rulers) for (const o of rulers) if (r !== o) near.get(r).add(o);
  }
  const order = [...area.keys()].sort((a, b) => area.get(b) - area.get(a) || (a < b ? -1 : a > b ? 1 : 0));
  const out = new Map();
  for (const r of order) {
    const count = new Array(k).fill(0);
    for (const o of near.get(r)) if (out.has(o)) count[out.get(o)]++;
    const start = hash(r) % k;
    let best = start;
    for (let n = 0; n < k; n++) {
      const i = (start + n) % k;
      if (count[i] < count[best]) best = i;
      if (count[best] === 0) break;
    }
    out.set(r, best);
  }
  return out;
}

/** One snapshot FeatureCollection: `area` polygons, border `line`s and country `label`s (property `k`). */
export function buildSnapshot(geojson, mask = null) {
  const features = [];
  for (const f of geojson.features ?? []) {
    const polys = polygonsOf(f);
    if (polys.length) features.push({ type: 'Feature', properties: f.properties ?? {}, geometry: { type: 'MultiPolygon', coordinates: polys } });
  }
  const colours = colourIndexes(features);
  const areas = features.map((f) => {
    const ruler = rulerOf(f);
    return {
      type: 'Feature',
      properties: { k: 'area', name: f.properties.NAME ?? null, ruler, c: ruler === null ? null : colours.get(ruler) },
      geometry: f.geometry,
    };
  });
  return { type: 'FeatureCollection', features: [...areas, ...borderLines(features, mask), ...labelPoints(features)] };
}
