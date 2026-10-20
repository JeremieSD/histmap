import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { loadCliopatria, recordsAt, rulerOf } from '../../scripts/borders/cliopatria.mjs';

const square = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] });

/** A Cliopatria feature with the fields of the polities-only file. */
function row(Name, FromYear, ToYear, more = {}) {
  return {
    type: 'Feature',
    properties: { Name, FromYear, ToYear, Area: 100, Type: 'POLITY', Wikipedia: '', Wikidata: '', SeshatID: '', Components: '', MemberOf: '', ...more },
    geometry: square(0, 0),
  };
}

/** A zip file with one deflated entry, like `cliopatria.geojson.zip`. */
function zipOf(name, text) {
  const data = Buffer.from(text);
  const packed = deflateRawSync(data);
  const fname = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fname.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(fname.length, 28);
  central.writeUInt32LE(0, 42);
  const cdOffset = local.length + fname.length + packed.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fname.length, 12);
  end.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, fname, packed, central, fname, end]);
}

async function load(features, zip = false) {
  const dir = mkdtempSync(join(tmpdir(), 'clio-'));
  const text = JSON.stringify({ type: 'FeatureCollection', features });
  const path = join(dir, zip ? 'c.geojson.zip' : 'c.geojson');
  writeFileSync(path, zip ? zipOf('c.geojson', text) : text);
  return loadCliopatria(path);
}

describe('loadCliopatria', () => {
  it('turns historical years into astronomical years', async () => {
    const [a, b, c] = await load([row('A', -2000, -1001), row('B', -14, 0), row('C', 1500, 1600), row('Now', 2000, 2024)]);
    expect([a.from, a.to]).toEqual([-1999, -1000]);
    expect([b.from, b.to]).toEqual([-13, 0]);
    expect([c.from, c.to]).toEqual([1500, 1600]);
  });

  it('keeps records that reach the last year of the data set open', async () => {
    const [a, b] = await load([row('A', 1900, 2020), row('B', 1990, 2024)]);
    expect(a.to).toBe(2020);
    expect(b.to).toBe(Infinity);
  });

  it('keeps the fields of a record', async () => {
    const [r] = await load([row('Roman Empire', 1, 100, { Wikidata: 'Q2277', Area: 4000000, MemberOf: '(Roman World)' })]);
    expect(r).toMatchObject({ name: 'Roman Empire', qid: 'Q2277', area: 4000000, members: [], memberOf: '(Roman World)', composite: false });
    expect(r.geometry.type).toBe('Polygon');
    const [n] = await load([row('X', 1, 2)]);
    expect(n.qid).toBeNull();
    expect(n.memberOf).toBeNull();
  });

  it('marks composite rows: names in parentheses or a Components list', async () => {
    const recs = await load([
      row('(British Empire)', 1800, 1900, { Components: 'British Raj;British Ceylon' }),
      row('Odd Union', 1800, 1900, { Components: 'A;B' }),
      row('(Lone)', 1800, 1900),
      row('Plain', 1800, 1900),
    ]);
    expect(recs.map((r) => r.composite)).toEqual([true, true, true, false]);
    expect(recs[0].members).toEqual(['British Raj', 'British Ceylon']);
  });

  it('gives alliances (RELATION rows) no members', async () => {
    const [r] = await load([row('(Alliance between A and B)', 1, 2, { Type: 'RELATION', Components: 'A;B' })]);
    expect(r.composite).toBe(true);
    expect(r.members).toEqual([]);
  });

  it('reads the zipped release file', async () => {
    const recs = await load([row('A', -500, -400)], true);
    expect(recs).toHaveLength(1);
    expect(recs[0].from).toBe(-499);
  });
});

describe('recordsAt', () => {
  it('gives the records valid in a year (inclusive), without composites', async () => {
    const recs = await load([
      row('A', 100, 199),
      row('A', 200, 299),
      row('B', 150, 150),
      row('(Union)', 100, 300, { Components: 'A;B' }),
    ]);
    const names = (y) => recordsAt(recs, y).map((r) => `${r.name}@${r.from}`).sort();
    expect(names(99)).toEqual([]);
    expect(names(100)).toEqual(['A@100']);
    expect(names(150)).toEqual(['A@100', 'B@150']);
    expect(names(199)).toEqual(['A@100']);
    expect(names(200)).toEqual(['A@200']);
    expect(names(299)).toEqual(['A@200']);
  });

  it('keeps one record per name where two meet at year 0', async () => {
    // Cliopatria -1 and 0 both become astronomical 0.
    const recs = await load([row('Judea', -19, -1), row('Judea', 0, 10), row('Now', 2000, 2024)]);
    const at0 = recordsAt(recs, 0);
    expect(at0).toHaveLength(1);
    expect(at0[0].to).toBe(10);
  });

  it('collects each left-out record once, over many years', async () => {
    const recs = await load([row('Judea', -19, -1), row('Judea', 0, 10), row('Now', 2000, 2024)]);
    const dropped = new Set();
    for (let y = -5; y <= 5; y++) recordsAt(recs, y, dropped);
    expect([...dropped].map((r) => `${r.name}@${r.from}`)).toEqual(['Judea@-18']);
  });
});

describe('rulerOf', () => {
  it('is the polity itself when it is in no composite', async () => {
    const recs = await load([row('Qin', -300, -222)]);
    expect(rulerOf(recs[0], -250, recs)).toBe('Qin');
  });

  it('follows MemberOf to the composite valid in that year', async () => {
    const recs = await load([
      row('Phoenicia', -1150, -751, { MemberOf: '(Phoenician Empire)' }),
      row('(Phoenician Empire)', -1150, -1001, { Components: 'Phoenicia' }),
    ]);
    const [ph] = recs;
    expect(rulerOf(ph, -1100, recs)).toBe('Phoenician Empire');
    // The composite has ended: the polity rules itself.
    expect(rulerOf(ph, -800, recs)).toBe('Phoenicia');
  });

  it('finds a composite that lists the polity in Components', async () => {
    const recs = await load([
      row('British Raj', 1858, 1946),
      row('(British Empire)', 1858, 1946, { Components: 'British Raj;British Ceylon' }),
    ]);
    expect(rulerOf(recs[0], 1900, recs)).toBe('British Empire');
  });

  it('climbs nested composites to the top', async () => {
    const recs = await load([
      row('Kingdom of the Franks', 500, 600, { MemberOf: '(Kingdom of the Franks);(Merovingian Empire)' }),
      row('(Kingdom of the Franks)', 500, 600, { Components: 'Kingdom of the Franks', MemberOf: '(Merovingian Empire)' }),
      row('(Merovingian Empire)', 500, 600, { Components: '(Kingdom of the Franks)' }),
    ]);
    expect(rulerOf(recs[0], 550, recs)).toBe('Merovingian Empire');
  });

  it('ignores alliances', async () => {
    const recs = await load([
      row('Elam', -700, -600),
      row('(Alliance between Elam and Babylonia)', -700, -600, { Type: 'RELATION', Components: 'Elam;Babylonia' }),
    ]);
    expect(rulerOf(recs[0], -650, recs)).toBe('Elam');
  });
});
