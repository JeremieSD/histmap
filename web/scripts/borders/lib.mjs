// Historical border snapshots: turn merged border polygons (`merge.mjs`) into area, line and label features.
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
export function polygonsOf(feature) {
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
  const p = Number(feature.properties?.p);
  return p >= 1 ? p : 1;
}

const nameOf = (feature) => (feature.properties?.name?.trim() ? feature.properties.name : null);

function rulerOf(feature) {
  return feature.properties?.ruler || nameOf(feature);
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

/**
 * Features whose rings share vertices where they run within `tol` degrees of each other: a vertex
 * snaps to an earlier vertex within `tol`, and each segment takes the vertices that lie within `tol`
 * of it. Thus neighbours from different sources (or cut edges) give two-sided segments.
 */
export function snapVertices(features, tol = 0.001) {
  const CELL = Math.max(tol * 4, 0.01);
  const cellKey = (x, y) => `${Math.floor(x / CELL)}:${Math.floor(y / CELL)}`;
  const grid = new Map(); // cell -> representative vertices
  const near = (p, visit) => {
    const cx = Math.floor(p[0] / CELL);
    const cy = Math.floor(p[1] / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const v of grid.get(`${cx + dx}:${cy + dy}`) ?? []) visit(v);
  };
  const snapPoint = (p) => {
    let best = null;
    let bestD = tol;
    near(p, (v) => {
      const d = Math.hypot(v[0] - p[0], v[1] - p[1]);
      if (d <= bestD) [best, bestD] = [v, d];
    });
    if (best) return best;
    const k = cellKey(p[0], p[1]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
    return p;
  };
  const snapped = features.map((f) => polygonsOf(f).map((poly) => poly.map((ring) => ring.map(snapPoint))));
  const splitSegment = (a, b) => {
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len2 = ex * ex + ey * ey;
    if (!len2) return [];
    const found = new Map();
    const n = Math.max(1, Math.ceil(Math.sqrt(len2) / (CELL / 2)));
    const seen = new Set();
    for (let t = 0; t <= n; t++) {
      const k = cellKey(a[0] + (ex * t) / n, a[1] + (ey * t) / n);
      if (seen.has(k)) continue;
      seen.add(k);
      near([a[0] + (ex * t) / n, a[1] + (ey * t) / n], (v) => {
        if (v === a || v === b || found.has(v)) return;
        const s = ((v[0] - a[0]) * ex + (v[1] - a[1]) * ey) / len2;
        if (s <= 0 || s >= 1) return;
        if (Math.hypot(v[0] - a[0] - s * ex, v[1] - a[1] - s * ey) <= tol) found.set(v, s);
      });
    }
    return [...found].sort((x, y) => x[1] - y[1]).map(([v]) => v);
  };
  return features.map((f, i) => {
    const polys = [];
    for (const poly of snapped[i]) {
      const rings = poly.map((ring) => {
        const out = [ring[0]];
        for (let j = 0; j + 1 < ring.length; j++) out.push(...splitSegment(ring[j], ring[j + 1]), ring[j + 1]);
        return cleanRing(out);
      });
      if (rings[0]) polys.push([rings[0], ...rings.slice(1).filter(Boolean)]);
    }
    return { ...f, geometry: { type: 'MultiPolygon', coordinates: polys } };
  });
}

/** True if different polities lie on the two sides of the segment (polygons of one name are one polity). */
function twoSided(s, features) {
  const key = (i) => nameOf(features[i]) ?? i;
  for (const f of s.fwd) for (const g of s.back) if (key(f) !== key(g)) return true;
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
 * Each line has `p` = the lowest precision `p` of its polygons (missing -> 1).
 */
export function borderLines(features, mask = null) {
  const kept = [];
  for (const s of segmentIndex(features).values()) {
    const owners = new Set([...s.fwd, ...s.back]);
    let keep;
    if (twoSided(s, features)) keep = true;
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

/** Area of a polygon (outer ring and holes), km². */
export function polygonAreaKm2(poly) {
  return Math.max(0, poly.reduce((s, ring, i) => s + (i ? -1 : 1) * ringAreaKm2(ring), 0));
}

/**
 * One label point per name, on the pole of inaccessibility of its largest polygon; `area` = all its
 * polygons, km²; `qid` from that polygon's feature, when known.
 */
export function labelPoints(features) {
  const byName = new Map();
  for (const f of features) {
    const name = nameOf(f);
    if (name === null) continue;
    let e = byName.get(name);
    if (!e) byName.set(name, (e = { area: 0, best: null, bestArea: -1, ruler: null, qid: null }));
    for (const poly of polygonsOf(f)) {
      const a = polygonAreaKm2(poly);
      e.area += a;
      if (a > e.bestArea) Object.assign(e, { best: poly, bestArea: a, ruler: rulerOf(f), qid: f.properties.qid ?? null });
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
      properties: { k: 'label', name, ruler: e.ruler, area: Math.round(e.area), ...(e.qid ? { qid: e.qid } : {}) },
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

/** Colour index 0..k-1 per ruler (`ruler`, else `name`); rulers that share a border segment differ where possible. */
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

/**
 * One snapshot FeatureCollection: `area` polygons, border `line`s and country `label`s (property `k`),
 * from merged polygons with `name`, `ruler`, `qid` and precision `p`; vertices are snapped first.
 */
export function buildSnapshot(geojson, mask = null) {
  const features = [];
  for (const f of snapVertices(geojson.features ?? [])) {
    const polys = polygonsOf(f);
    if (polys.length) features.push({ type: 'Feature', properties: f.properties ?? {}, geometry: { type: 'MultiPolygon', coordinates: polys } });
  }
  const colours = colourIndexes(features);
  const areas = features.map((f) => {
    const ruler = rulerOf(f);
    return {
      type: 'Feature',
      properties: {
        k: 'area',
        name: f.properties.name ?? null,
        ruler,
        c: ruler === null ? null : colours.get(ruler),
        ...(f.properties.qid ? { qid: f.properties.qid } : {}),
      },
      geometry: f.geometry,
    };
  });
  return { type: 'FeatureCollection', features: [...areas, ...borderLines(features, mask), ...labelPoints(features)] };
}

/** A snapshot split in two: `lines` has the border lines and labels (source order), `areas` the polygons. */
export function splitSnapshot(fc) {
  const lines = [];
  const areas = [];
  for (const f of fc.features) (f.properties?.k === 'area' ? areas : lines).push(f);
  return {
    lines: { type: 'FeatureCollection', features: lines },
    areas: { type: 'FeatureCollection', features: areas },
  };
}

/** The index entry for a year: file names of the two parts. */
export const indexEntry = (year) => ({ year, lines: `${year}.lines.json`, areas: `${year}.areas.json` });

/** New index entry for an old one `{ year, file }`; null when the entry is already in the new form. */
export function splitEntry(entry) {
  return entry.file === undefined ? null : indexEntry(entry.year);
}

/**
 * Like `splitEntry`, but for a run that stopped before the index was written: an old entry whose
 * `.geojson` is gone while both new files exist is already split, so it needs no work (null).
 * `exists(name)` tells whether a file of the folder exists.
 */
export function pendingSplit(entry, exists) {
  const converted = splitEntry(entry);
  if (!converted) return null;
  return !exists(entry.file) && exists(converted.lines) && exists(converted.areas) ? null : converted;
}
