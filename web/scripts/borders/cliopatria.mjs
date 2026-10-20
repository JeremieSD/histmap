// Cliopatria polities (Seshat Global History Databank, CC BY 4.0): records with yearly validity, and their rulers.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** Astronomical year of a Cliopatria year: -N (N BCE) -> 1 - N; year 0 stays 0 (1 BCE). */
const astronomical = (y) => (y < 0 ? 1 + y : y);

const isComposite = (p) => /^\(.*\)$/.test(p.Name) || !!p.Components?.trim();
const list = (s) => (s ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const bare = (name) => name.replace(/^\((.*)\)$/, '$1');

/** The text of the first entry of a zip file (deflated or stored); enough for the one-file release zip. */
function unzipFirst(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('not a zip file');
  const cd = buf.readUInt32LE(end + 16);
  if (buf.readUInt32LE(cd) !== 0x02014b50) throw new Error('zip: no central directory');
  const method = buf.readUInt16LE(cd + 10);
  const size = buf.readUInt32LE(cd + 20);
  const local = buf.readUInt32LE(cd + 42);
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const data = buf.subarray(start, start + size);
  if (method === 0) return data.toString('utf8');
  if (method === 8) return inflateRawSync(data).toString('utf8');
  throw new Error(`zip: compression method ${method}`);
}

/**
 * Records of a Cliopatria GeoJSON file (`.geojson`, or the release `.zip` with one GeoJSON):
 * `{ name, from, to, qid, area, members, memberOf, composite, geometry }`, years astronomical and inclusive;
 * records that reach the last year of the data set (its present) have `to` = Infinity.
 * `composite` rows (names in parentheses, or a `Components` list) are not polities to draw; alliances
 * (`Type` RELATION) list no `members`, as they put no polity under another.
 */
export async function loadCliopatria(path) {
  const buf = readFileSync(path);
  const fc = JSON.parse(path.endsWith('.zip') ? unzipFirst(buf) : buf.toString('utf8'));
  const features = fc.features ?? [];
  const last = Math.max(...features.map((f) => f.properties?.ToYear ?? -Infinity));
  return features.map((f) => {
    const p = f.properties ?? {};
    return {
      name: p.Name,
      from: astronomical(p.FromYear),
      to: p.ToYear === last ? Infinity : astronomical(p.ToYear),
      qid: p.Wikidata || null,
      area: p.Area,
      members: p.Type === 'RELATION' ? [] : list(p.Components),
      memberOf: list(p.MemberOf)[0] ?? null,
      composite: isComposite(p),
      geometry: f.geometry,
    };
  });
}

const valid = (r, year) => r.from <= year && year <= r.to;

/**
 * The non-composite records valid in `year`; one per name (the later record where two meet). The records
 * left out that way are added to the Set `dropped`, when given (each record once over many years).
 */
export function recordsAt(records, year, dropped = null) {
  const byName = new Map();
  for (const r of records) {
    if (r.composite || !valid(r, year)) continue;
    const o = byName.get(r.name);
    const later = !o || r.from > o.from;
    if (o) dropped?.add(later ? o : r);
    if (later) byName.set(r.name, r);
  }
  return [...byName.values()];
}

const compositeCache = new WeakMap();

/** Composite records valid in `year`, by name (cached per records array). */
function compositesAt(records, year) {
  let byYear = compositeCache.get(records);
  if (!byYear) compositeCache.set(records, (byYear = new Map()));
  let m = byYear.get(year);
  if (!m) {
    m = new Map();
    const comps = records.filter((r) => r.composite && valid(r, year)).sort((a, b) => (b.area ?? 0) - (a.area ?? 0));
    for (const c of comps) if (!m.has(c.name)) m.set(c.name, c);
    byYear.set(year, m);
  }
  return m;
}

/**
 * The polity that rules `record` in `year`: the composite of its `memberOf`, else the largest composite
 * that lists it in `members`, climbed to the top; else the record itself. Parentheses are dropped.
 */
export function rulerOf(record, year, records) {
  const comps = compositesAt(records, year);
  const seen = new Set([record.name]);
  let cur = record;
  for (;;) {
    let up = cur.memberOf ? comps.get(cur.memberOf) : undefined;
    if (!up) for (const c of comps.values()) if (c.members.includes(cur.name)) { up = c; break; }
    if (!up || seen.has(up.name)) break;
    seen.add(up.name);
    cur = up;
  }
  return bare(cur.name);
}
