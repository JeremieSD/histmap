// Merge of the two border sources: historical-basemaps snapshots and Cliopatria yearly records.
import { readFileSync } from 'node:fs';
import polygonClipping from 'polygon-clipping';
import { recordsAt, rulerOf } from './cliopatria.mjs';
import { polygonAreaKm2, polygonsOf } from './lib.mjs';

/** Snapshot steps: `[until, step]`, a year below `until` takes `step` (the last one has no limit). */
export const STEPS = [
  [-1000, 100],
  [0, 50],
  [1500, 25],
  [1800, 10],
  [Infinity, 1], // from 1800: every change year
];

/** Detail test (spec 2.1): historical-basemaps stays inside a Cliopatria polity with this much detail. */
export const DETAIL = { units: 3, share: 0.2, maxAge: 50 };

/** Pieces of a cut historical-basemaps polygon below this area (km²) join a neighbouring polity or are dropped. */
export const SLIVER_KM2 = 500;

/** A historical-basemaps unit with this share of its area inside one polity joins it where it is cut. */
export const MOSTLY_INSIDE = 0.5;

/**
 * Cliopatria polities whose polygons draw other sovereign states inside them (`clio-overreach.json`:
 * `[{ name, from, to, why }]`, years inclusive). Inside these, historical-basemaps units with legal
 * borders win.
 */
export const OVERREACH = JSON.parse(readFileSync(new URL('./clio-overreach.json', import.meta.url), 'utf8')).rows;

const overreaches = (record, year, table) => table.some((t) => t.name === record.name && t.from <= year && year <= t.to);

/** Precision (`p`) of Cliopatria lines; Cliopatria has no precision value. */
export const CLIO_PRECISION = 2;

const stepOf = (year, steps) => steps.find(([until]) => year < until)[1];

/** Step bin of a year: `{ key, start, next }`; bin bounds are multiples of the step. */
function binOf(year, steps) {
  const step = stepOf(year, steps);
  const start = Math.floor(year / step) * step;
  return { key: `${step}:${start}`, start, next: start + step };
}

/**
 * Snapshot years: all historical-basemaps years, plus the years in which a Cliopatria record starts or
 * ends (composites with members too: they change rulers; not alliances), at most one per step bin.
 * `pick` = 'first': a bin keeps its first change year; when changes follow in the same bin, the next bin
 * gets a snapshot at its start so they show. `pick` = 'last': a bin keeps its last change year, which
 * shows all changes of the bin. A bin with historical-basemaps years keeps those, plus the chosen change
 * when it is not already shown by them.
 */
export function snapshotYears(hbYears, records, steps = STEPS, pick = 'last') {
  const hb = new Set(hbYears);
  const changes = new Set(hbYears);
  for (const r of records) {
    if (r.composite && !r.members.length) continue; // alliances: no change on the map
    changes.add(r.from);
    if (Number.isFinite(r.to)) changes.add(r.to + 1);
  }
  const bins = new Map();
  for (const y of [...changes].sort((a, b) => a - b)) {
    const b = binOf(y, steps);
    if (!bins.has(b.key)) bins.set(b.key, { ...b, years: [] });
    bins.get(b.key).years.push(y);
  }
  const out = [];
  let carry = null; // start of the bin that must show changes of the bin before
  for (const bin of bins.values()) {
    const inBin = bin.years;
    const hbIn = inBin.filter((y) => hb.has(y));
    const chosen = [...hbIn];
    if (pick === 'last') {
      if (!hbIn.length || inBin.at(-1) > hbIn.at(-1)) chosen.push(inBin.at(-1));
      out.push(...chosen);
      continue;
    }
    if (carry !== null && carry < bin.start) out.push(carry);
    // A historical-basemaps year also shows the changes before it in its bin.
    if (!hbIn.length || inBin[0] < hbIn[0]) chosen.push(carry === bin.start ? bin.start : inBin[0]);
    out.push(...chosen);
    const last = Math.max(...chosen);
    carry = inBin.some((y) => y > last) ? bin.next : null;
  }
  if (carry !== null) out.push(carry);
  return [...new Set(out)].sort((a, b) => a - b);
}

/** Bounding box `[w, s, e, n]` of a list of polygons. */
function bboxOf(polys) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polys) {
    for (const [x, y] of poly[0]) {
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    }
  }
  return b;
}

const touches = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const areaOf = (polys) => polys.reduce((s, p) => s + polygonAreaKm2(p), 0);

/** Cleaned polygons and bbox of a geometry; cached on the record or feature. */
function shapeOf(owner, geometry) {
  if (!owner.shape) {
    const polys = polygonsOf({ geometry });
    owner.shape = { polys, bbox: bboxOf(polys), area: areaOf(polys) };
  }
  return owner.shape;
}

/** Named units of a historical-basemaps snapshot (all polygons of one `NAME`): name -> `{ polys, bbox, area }`. */
function unitsOf(hb) {
  if (!hb.units) {
    const byName = new Map();
    for (const f of hb.features) {
      const name = f.properties?.NAME;
      if (!name?.trim()) continue;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(...shapeOf(f, f.geometry).polys);
    }
    hb.units = new Map([...byName].map(([name, polys]) => [name, { polys, bbox: bboxOf(polys), area: areaOf(polys) }]));
  }
  return hb.units;
}

/** Share (0..1) of each touched named unit of `hb` that lies inside the record's polygon; cached. */
function sharesInside(record, hb) {
  record.shares ??= new WeakMap(); // hb snapshot -> Map(name -> share)
  let m = record.shares.get(hb);
  if (!m) {
    m = new Map();
    const shape = shapeOf(record, record.geometry);
    for (const [name, u] of unitsOf(hb)) {
      if (!u.area || !touches(u.bbox, shape.bbox)) continue;
      const share = areaOf(polygonClipping.intersection(u.polys, shape.polys)) / u.area;
      if (share > 0) m.set(name, share);
    }
    record.shares.set(hb, m);
  }
  return m;
}

/** True when 3+ named historical-basemaps units have 20 %+ of their area inside the record's polygon. */
function detailed(record, hb, detail) {
  let n = 0;
  for (const share of sharesInside(record, hb).values()) if (share >= detail.share) n++;
  return n >= detail.units;
}

/**
 * True when a polity passes the detail test against the snapshot `snap`: any record of its name that is
 * valid between `snap` and the snapshot after it passes. One answer for the whole interval, so the
 * source does not change with each new record of the polity.
 */
function polityDetailed(record, snap, records, detail) {
  snap.polities ??= new WeakMap(); // records -> Map(name -> result)
  if (!snap.polities.has(records)) snap.polities.set(records, new Map());
  const cache = snap.polities.get(records);
  if (!cache.has(record.name)) {
    const end = snap.nextYear ?? snap.next?.year ?? Infinity;
    const same = byName(records).get(record.name) ?? [record];
    const result = same.some((r) => r.from < end && r.to >= snap.year && shapeOf(r, r.geometry).polys.length && detailed(r, snap, detail));
    cache.set(record.name, result);
  }
  return cache.get(record.name);
}

/** True when the record's polity has a record valid between `snap` and the snapshot after it. */
function existsAfter(record, snap, records) {
  const end = snap.nextYear ?? snap.next?.year ?? Infinity;
  return (byName(records).get(record.name) ?? []).some((r) => r.from < end && r.to >= snap.year);
}

const nameCache = new WeakMap();

/** Non-composite records by name (cached per records array). */
function byName(records) {
  let m = nameCache.get(records);
  if (!m) {
    m = new Map();
    for (const r of records) {
      if (r.composite) continue;
      if (!m.has(r.name)) m.set(r.name, []);
      m.get(r.name).push(r);
    }
    nameCache.set(records, m);
  }
  return m;
}

/**
 * True when historical-basemaps stays inside the record's polity in `year`: the polity passes the detail
 * test against `hb`; `hb` is at most `maxAge` years old or the next snapshot (at most 2 * `maxAge` years
 * after `hb`) passes it too; and when `year` is nearer to the next snapshot than to `hb` and the polity
 * still exists then, the next snapshot passes it too (the detail of `hb` is then out of date, for
 * example the Italian states of 1815 in 1865). Thus the source changes at most once between two snapshots.
 */
function hbStays(record, year, hb, records, detail) {
  if (!polityDetailed(record, hb, records, detail)) return false;
  const next = hb.next;
  const nextDetailed = () => polityDetailed(record, next, records, detail);
  if (next && next.year - year < year - hb.year && existsAfter(record, next, records) && !nextDetailed()) return false;
  if (year - hb.year <= detail.maxAge) return true;
  return !!next && next.year - hb.year <= 2 * detail.maxAge && nextDetailed();
}

/** Name for comparing the two sources: all dashes as '-', lower case. */
const nameKey = (name) => name.replace(/[\u2010-\u2015\u2212]/g, '-').toLowerCase();

const vkey = (c) => `${Math.round(c[0] * 1e4) / 1e4},${Math.round(c[1] * 1e4) / 1e4}`;

/** Vertex keys of a record's polygons (cached). */
function vertexKeys(record) {
  if (!record.vkeys) {
    record.vkeys = new Set();
    for (const poly of record.shape.polys) for (const ring of poly) for (const c of ring) record.vkeys.add(vkey(c));
  }
  return record.vkeys;
}

/** The replacing record that shares the most vertices (2 or more) with a polygon; else null. */
function neighbourOf(poly, records) {
  let best = null;
  let most = 1;
  const box = bboxOf([poly]);
  for (const r of records) {
    if (!touches(r.shape.bbox, box)) continue;
    const keys = vertexKeys(r);
    let n = 0;
    for (const c of poly[0]) if (keys.has(vkey(c))) n++;
    if (n > most) [best, most] = [r, n];
  }
  return best;
}

/**
 * Historical-basemaps features with legal borders (BORDERPRECISION 3): `{ features: Set, names: Set, polys }`.
 * They win inside the polygons of the polities in `OVERREACH`.
 */
function legalUnits(hb) {
  if (!hb.legal) {
    const features = new Set(hb.features.filter((f) => Number(f.properties?.BORDERPRECISION) === 3));
    const polys = [...features].flatMap((f) => shapeOf(f, f.geometry).polys);
    // A name counts as legal only when all its features are.
    const names = new Set([...features].map((f) => f.properties?.NAME).filter(Boolean));
    for (const f of hb.features) if (!features.has(f)) names.delete(f.properties?.NAME);
    hb.legal = { features, names, polys };
  }
  return hb.legal;
}

/** The record's polygons outside the legal units (pieces below `sliver` km² dropped); cached per snapshot. */
function outsideLegal(record, legal, hb, sliver) {
  if (!legal.polys.length) return record.shape.polys;
  record.outside ??= new WeakMap();
  if (!record.outside.has(hb)) {
    const clips = legal.polys.filter((poly) => touches(bboxOf([poly]), record.shape.bbox));
    const pieces = clips.length ? polygonClipping.difference(record.shape.polys, ...clips.map((poly) => [poly])) : record.shape.polys;
    record.outside.set(hb, pieces.filter((p) => polygonAreaKm2(p) >= sliver));
  }
  return record.outside.get(hb);
}

/**
 * Merged polygons for `year` (spec 2.1): the historical-basemaps snapshot `hb` (`{ year, features, next,
 * nextYear }`, the latest at or before `year`; `next` = the snapshot after it, or null; `nextYear` = its
 * year, when `next` is not loaded), where each valid Cliopatria
 * polity replaces the polygons under it unless historical-basemaps stays there (`hbStays`).
 * What a cut leaves of a historical-basemaps unit that lies 50 % or more inside one polity, and cut
 * pieces below `sliver` km² next to a polity, join that polity (one polity across the cut: no line, one
 * label, one colour); other cut pieces below `sliver` km² are dropped. Inside the polities of the
 * `overreach` table, units with legal borders (`legalUnits`) stay whole and are cut out of the
 * Cliopatria polygon instead.
 * Features: `{ name, ruler, qid, src: 'clio'|'hb', p }`. `dropped` (a Set) collects same-name records left out.
 */
export function mergeAt(year, hb, records, { detail = DETAIL, sliver = SLIVER_KM2, dropped = null, overreach = OVERREACH } = {}) {
  const replacing = recordsAt(records, year, dropped).filter((r) => shapeOf(r, r.geometry).polys.length && !hbStays(r, year, hb, records, detail));
  const extra = new Map(replacing.map((r) => [r, []])); // polygons that join a polity
  const over = new Set(replacing.filter((r) => overreaches(r, year, overreach)));
  const legal = over.size ? legalUnits(hb) : { features: new Set(), names: new Set(), polys: [] };
  // Units that lie mostly inside one replacing polity.
  const owner = new Map();
  for (const r of replacing) {
    for (const [name, share] of sharesInside(r, hb)) {
      if (over.has(r) && legal.names.has(name)) continue;
      if (share >= MOSTLY_INSIDE && share > (owner.get(name)?.share ?? 0)) owner.set(name, { r, share });
    }
  }
  // Spellings of one polity in the two sources (dashes, case) become the Cliopatria name.
  const clioName = new Map(replacing.map((r) => [nameKey(r.name), r.name]));
  const same = (name) => (name ? (clioName.get(nameKey(name)) ?? name) : null);
  const out = [];
  for (const f of hb.features) {
    const { polys } = shapeOf(f, f.geometry);
    const p = f.properties ?? {};
    const isLegal = legal.features.has(f);
    let into = owner.get(p.NAME)?.r;
    if (isLegal && over.has(into)) into = undefined;
    const kept = [];
    for (const poly of polys) {
      const box = bboxOf([poly]);
      const clips = replacing.filter((r) => touches(r.shape.bbox, box) && !(isLegal && over.has(r))).map((r) => r.shape.polys);
      if (!clips.length) {
        kept.push(poly);
        continue;
      }
      const before = polygonAreaKm2(poly);
      for (const piece of polygonClipping.difference([poly], ...clips)) {
        const a = polygonAreaKm2(piece);
        if (a >= before * 0.999) kept.push(piece); // not cut
        else if (into) extra.get(into).push(piece);
        else if (a >= sliver) kept.push(piece);
        else {
          const r = neighbourOf(piece, replacing);
          if (r) extra.get(r).push(piece);
        }
      }
    }
    if (into) {
      extra.get(into).push(...kept);
      continue;
    }
    if (!kept.length) continue;
    out.push({
      type: 'Feature',
      properties: { name: same(p.NAME), ruler: same(p.SUBJECTO || p.NAME), qid: null, src: 'hb', p: Number(p.BORDERPRECISION) || 1 },
      geometry: { type: 'MultiPolygon', coordinates: kept },
    });
  }
  for (const r of replacing) {
    const polys = [...(over.has(r) ? outsideLegal(r, legal, hb, sliver) : r.shape.polys), ...extra.get(r)];
    if (!polys.length) continue;
    // What is left of an overreaching polity that is mostly one legal unit (islands, coasts) joins that unit.
    let unit = null;
    for (const [name, share] of over.has(r) ? sharesInside(r, hb) : []) {
      if (!legal.names.has(name)) continue;
      const covered = (share * unitsOf(hb).get(name).area) / r.shape.area; // share of the polity
      if (covered >= MOSTLY_INSIDE && covered > (unit?.covered ?? 0)) unit = { name, covered };
    }
    if (unit) {
      const f = hb.features.find((x) => x.properties?.NAME === unit.name);
      const p = f.properties;
      // The unit's name and ruler; the polity's QID, which gives city names their language.
      out.push({
        type: 'Feature',
        properties: { name: same(p.NAME), ruler: same(p.SUBJECTO || p.NAME), qid: r.qid, src: 'hb', p: Number(p.BORDERPRECISION) || 1 },
        geometry: { type: 'MultiPolygon', coordinates: polys },
      });
      continue;
    }
    out.push({
      type: 'Feature',
      properties: { name: r.name, ruler: rulerOf(r, year, records), qid: r.qid, src: 'clio', p: CLIO_PRECISION },
      geometry: { type: 'MultiPolygon', coordinates: polys },
    });
  }
  return out;
}
