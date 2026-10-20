import polygonClipping from 'polygon-clipping';
import { describe, expect, it } from 'vitest';
import { buildSnapshot, polygonAreaKm2 } from '../../scripts/borders/lib.mjs';
import { mergeAt, OVERREACH, snapshotYears, STEPS } from '../../scripts/borders/merge.mjs';

const ring = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const polygon = (x, y, w, h) => ({ type: 'Polygon', coordinates: [ring(x, y, w, h)] });

/** A historical-basemaps feature. */
const hbf = (NAME, x, y, w, h, more = {}) => ({ type: 'Feature', properties: { NAME, ...more }, geometry: polygon(x, y, w, h) });

/** A Cliopatria record (astronomical years). */
const rec = (name, from, to, geometry, more = {}) => ({
  name, from, to, qid: null, area: 1, members: [], memberOf: null, composite: false, geometry, ...more,
});

const areaKm2 = (geom) => geom.reduce((s, p) => s + polygonAreaKm2(p), 0);
const coordsOf = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const fromSource = (fs, src) => fs.filter((f) => f.properties.src === src);

/** km² of historical-basemaps area under the given geometry. */
function hbAreaUnder(merged, geometry) {
  const under = coordsOf({ geometry });
  return fromSource(merged, 'hb').reduce((s, f) => s + areaKm2(polygonClipping.intersection(coordsOf(f), under)), 0);
}

describe('mergeAt: detail test', () => {
  // Three historical-basemaps units, each fully inside one Cliopatria polity.
  const units = () => [hbf('A', 0, 0, 1, 1), hbf('B', 1, 0, 1, 1), hbf('C', 2, 0, 1, 1)];
  const big = rec('Big Empire', 1700, 1900, polygon(0, 0, 3, 1), { qid: 'Q1' });

  it('keeps historical-basemaps inside a polity that covers 3+ of its units, when the snapshot is recent', () => {
    const merged = mergeAt(1820, { year: 1800, features: units() }, [big]);
    expect(fromSource(merged, 'clio')).toHaveLength(0);
    expect(fromSource(merged, 'hb').map((f) => f.properties.name)).toEqual(['A', 'B', 'C']);
  });

  it('replaces them when the snapshot is more than 50 years older', () => {
    const merged = mergeAt(1851, { year: 1800, features: units() }, [big]);
    expect(fromSource(merged, 'clio').map((f) => f.properties)).toEqual([
      { name: 'Big Empire', ruler: 'Big Empire', qid: 'Q1', src: 'clio', p: 2 },
    ]);
    expect(fromSource(merged, 'hb')).toHaveLength(0);
  });

  it('replaces them when fewer than 3 units have 20 % of their area inside', () => {
    // C lies mostly outside: only 10 % of it is inside the polity.
    const fs = [hbf('A', 0, 0, 1, 1), hbf('B', 1, 0, 1, 1), hbf('C', 2.9, 0, 1, 1)];
    const merged = mergeAt(1800, { year: 1800, features: fs }, [big]);
    expect(fromSource(merged, 'clio')).toHaveLength(1);
    expect(fromSource(merged, 'hb').map((f) => f.properties.name)).toEqual(['C']);
  });

  it('counts a unit once over all its features', () => {
    const fs = [hbf('A', 0, 0, 1, 1), hbf('A', 1, 0, 1, 1), hbf('B', 2, 0, 1, 1)];
    expect(fromSource(mergeAt(1800, { year: 1800, features: fs }, [big]), 'clio')).toHaveLength(1);
  });
});

describe('mergeAt: cut', () => {
  it('leaves no historical-basemaps area under a replacing polity', () => {
    const gaul = hbf('Gaul', 0, 0, 10, 10, { SUBJECTO: 'Celts', BORDERPRECISION: 1 });
    const rome = rec('Roman Republic', -100, 0, polygon(-1, -1, 5, 12)); // 40 % of Gaul
    const merged = mergeAt(-50, { year: -99, features: [gaul] }, [rome]);
    expect(hbAreaUnder(merged, rome.geometry)).toBeLessThan(1);
    const [rest] = fromSource(merged, 'hb');
    expect(rest.properties).toEqual({ name: 'Gaul', ruler: 'Celts', qid: null, src: 'hb', p: 1 });
    // The east 60 % is left.
    const east = polygonAreaKm2([ring(4, 0, 6, 10)]);
    expect(areaKm2(rest.geometry.coordinates)).toBeCloseTo(east, -1);
  });

  // The unit is mostly outside the polity (a big part far away), so it keeps its name.
  const land = () => ({
    type: 'Feature',
    properties: { NAME: 'Land' },
    geometry: { type: 'MultiPolygon', coordinates: [[ring(0, 0, 10, 10)], [ring(30, 0, 20, 20)], [ring(20, 0, 0.1, 0.1)]] },
  });

  it('gives a sliver that a cut leaves to the polity next to it', () => {
    // A 0.002° strip (about 250 km²) is left at the east edge; it shares the polity's corners.
    const p = rec('P', 1, 10, polygon(-1, 0, 10.998, 10));
    const merged = mergeAt(5, { year: 1, features: [land()] }, [p]);
    const [rest] = fromSource(merged, 'hb');
    // The far part and the small island (about 120 km², not cut) stay.
    expect(rest.geometry.coordinates.map((poly) => poly[0][0][0]).sort((a, b) => a - b)).toEqual([20, 30]);
    const [clio] = fromSource(merged, 'clio');
    expect(clio.geometry.coordinates).toHaveLength(2);
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    expect(fc.features.filter((f) => f.properties.k === 'line')).toHaveLength(0);
  });

  it('drops a sliver that touches no polity', () => {
    // The polity reaches beyond the square: the strip shares none of its vertices.
    const p = rec('P', 1, 10, polygon(-1, -1, 10.998, 12));
    const merged = mergeAt(5, { year: 1, features: [land()] }, [p]);
    expect(fromSource(merged, 'hb')[0].geometry.coordinates).toHaveLength(2);
    expect(fromSource(merged, 'clio')[0].geometry.coordinates).toHaveLength(1);
  });

  it('gives what is left of a unit mostly inside a polity to that polity', () => {
    const rome = hbf('Rome', 0, 0, 10, 10, { SUBJECTO: 'Rome' });
    const recs = [rec('Roman Republic', -200, -100, polygon(-1, -1, 7, 12), { qid: 'Q17167' })];
    const merged = mergeAt(-150, { year: -199, features: [rome, hbf('Gaul', 10, 0, 10, 10)] }, recs);
    expect(merged.map((f) => f.properties.name).sort()).toEqual(['Gaul', 'Roman Republic']);
    expect(hbAreaUnder(merged, polygon(0, 0, 10, 10))).toBeLessThan(1);
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    // No line inside the old Rome square; one label per polity; one area (one colour) for Rome.
    for (const l of fc.features.filter((f) => f.properties.k === 'line')) for (const c of l.geometry.coordinates) expect(c[0]).toBe(10);
    expect(fc.features.filter((f) => f.properties.k === 'label').map((f) => f.properties.name).sort()).toEqual(['Gaul', 'Roman Republic']);
    const romeAreas = fc.features.filter((f) => f.properties.k === 'area' && f.properties.name === 'Roman Republic');
    expect(romeAreas).toHaveLength(1);
    expect(romeAreas[0].properties.qid).toBe('Q17167');
  });

  it('skips composite and expired records', () => {
    const fs = [hbf('Gaul', 0, 0, 10, 10)];
    const recs = [rec('(Union)', 1, 100, polygon(0, 0, 10, 10), { composite: true }), rec('Old', 1, 4, polygon(0, 0, 10, 10))];
    expect(mergeAt(5, { year: 1, features: fs }, recs).map((f) => f.properties.name)).toEqual(['Gaul']);
  });

  it('gives a member polity the ruler of its composite', () => {
    const recs = [
      rec('Phoenicia', 1, 100, polygon(0, 0, 1, 1), { memberOf: '(Phoenician Empire)' }),
      rec('(Phoenician Empire)', 1, 100, polygon(0, 0, 1, 1), { composite: true, members: ['Phoenicia'] }),
    ];
    const [f] = fromSource(mergeAt(50, { year: 1, features: [] }, recs), 'clio');
    expect(f.properties.ruler).toBe('Phoenician Empire');
  });
});

describe('merged snapshot lines (seams between sources)', () => {
  const lines = (fc) => fc.features.filter((f) => f.properties.k === 'line');
  /** Line segments that run along x = 4.5 (the cut). */
  const onCut = (fc) =>
    lines(fc).flatMap((l) => l.geometry.coordinates.slice(1).map((c, i) => [l.geometry.coordinates[i], c])).filter(([a, b]) => a[0] === 4.5 && b[0] === 4.5);

  it('draws the cut edge between two polities as a two-sided border', () => {
    // The polity reaches beyond the square: its edge has no vertices where the cut starts and ends.
    const merged = mergeAt(-50, { year: -99, features: [hbf('Gaul', 0, 0, 10, 10)] }, [rec('Rome', -100, 0, polygon(-1, -1, 5.5, 12))]);
    expect(merged.map((f) => f.properties.name).sort()).toEqual(['Gaul', 'Rome']); // 45 % of Gaul: it stays
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    const segs = onCut(fc);
    const covered = segs.reduce((s, [a, b]) => s + Math.abs(b[1] - a[1]), 0);
    expect(covered).toBeCloseTo(10, 6);
    for (const l of lines(fc)) expect(l.properties.p).toBe(1);
  });

  it('draws no line on a cut edge with the same polity on both sides', () => {
    // 40 % inside: the hb part stays and has the same name.
    const merged = mergeAt(-50, { year: -99, features: [hbf('Rome', 0, 0, 10, 10, { BORDERPRECISION: 3 })] }, [rec('Rome', -100, 0, polygon(-1, -1, 5, 12))]);
    expect(merged.map((f) => f.properties.src).sort()).toEqual(['clio', 'hb']);
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    expect(lines(fc)).toHaveLength(0);
    expect(fc.features.filter((f) => f.properties.k === 'label')).toHaveLength(1);
  });

  it('treats spellings that differ only in dashes or case as one polity', () => {
    const hb = [hbf('Polish–Lithuanian Commonwealth', 0, 0, 10, 10)];
    const merged = mergeAt(1650, { year: 1650, features: hb }, [rec('Polish-Lithuanian commonwealth', 1600, 1700, polygon(-1, -1, 5, 12))]);
    expect(new Set(merged.map((f) => f.properties.name))).toEqual(new Set(['Polish-Lithuanian commonwealth']));
    expect(lines(buildSnapshot({ type: 'FeatureCollection', features: merged }))).toHaveLength(0);
  });

  it('puts the QID on the areas and labels of Cliopatria polities', () => {
    const merged = mergeAt(5, { year: 1, features: [] }, [rec('P', 1, 10, polygon(0, 0, 1, 1), { qid: 'Q42' })]);
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    for (const f of fc.features.filter((x) => x.properties.k !== 'line')) expect(f.properties.qid).toBe('Q42');
  });
});

describe('mergeAt: no flicker in a stable period', () => {
  /** Names in year y - 1 and y + 1 but not in y (drop-outs). */
  const dropOuts = (namesOf, from, to) => {
    const out = [];
    for (let y = from + 1; y < to; y++) {
      const [a, b, c] = [namesOf(y - 1), namesOf(y), namesOf(y + 1)];
      for (const n of a) if (c.has(n) && !b.has(n)) out.push(`${y}: ${n}`);
    }
    return out;
  };
  // Three units fully inside one polity, in two snapshots 100 years apart.
  const units = () => [hbf('A', 0, 0, 1, 1), hbf('B', 1, 0, 1, 1), hbf('C', 2, 0, 1, 1)];
  const big = () => rec('Big', 800, 1300, polygon(0, 0, 3, 1));

  it('keeps historical-basemaps over a 100-year gap when both snapshots are detailed', () => {
    const h900 = { year: 900, features: units(), next: null };
    const h1000 = { year: 1000, features: units(), next: null };
    h900.next = h1000;
    const recs = [big()];
    const namesOf = (y) => new Set(mergeAt(y, y < 1000 ? h900 : h1000, recs).map((f) => f.properties.name));
    for (let y = 900; y <= 1050; y++) expect([...namesOf(y)].sort(), `year ${y}`).toEqual(['A', 'B', 'C']);
    expect(dropOuts(namesOf, 900, 1100)).toEqual([]);
  });

  it('changes the source once when the next snapshot is not detailed', () => {
    const h900 = { year: 900, features: units(), next: null };
    const h1000 = { year: 1000, features: [hbf('A', 0, 0, 3, 1)], next: null }; // one unit only
    h900.next = h1000;
    const recs = [big()];
    const namesOf = (y) => new Set(mergeAt(y, y < 1000 ? h900 : h1000, recs).map((f) => f.properties.name));
    expect([...namesOf(950)].sort()).toEqual(['A', 'B', 'C']);
    for (let y = 951; y <= 1100; y++) expect([...namesOf(y)], `year ${y}`).toEqual(['Big']);
  });

  it('uses the nearer snapshot: old detail does not hide a new polity', () => {
    // Three Italian states in 1815; one Italy in 1878; the Kingdom of Italy from 1840 (for the test).
    const h1815 = { year: 1815, features: [hbf('Sardinia', 0, 0, 1, 1), hbf('Tuscany', 1, 0, 1, 1), hbf('Two Sicilies', 2, 0, 1, 1)], next: null };
    const h1878 = { year: 1878, features: [hbf('Italy', 0, 0, 3, 1)], next: null };
    h1815.next = h1878;
    const recs = [rec('Kingdom of Italy', 1840, 1900, polygon(0, 0, 3, 1))];
    const names = (y) => mergeAt(y, h1815, recs).map((f) => f.properties.name).sort();
    expect(names(1845)).toEqual(['Sardinia', 'Tuscany', 'Two Sicilies']); // nearer to 1815
    expect(names(1847)).toEqual(['Kingdom of Italy']); // nearer to 1878
    expect(names(1865)).toEqual(['Kingdom of Italy']);
    // A polity that has ended before the next snapshot keeps the detail of the base snapshot.
    const gone = [rec('Kingdom of Westphalia', 1840, 1870, polygon(0, 0, 3, 1))];
    expect(mergeAt(1865, h1815, gone).map((f) => f.properties.name).sort()).toEqual(['Sardinia', 'Tuscany', 'Two Sicilies']);
  });

  it('keeps a polity while its records follow each other', () => {
    const hb = { year: -499, features: [hbf('Far', 50, 50, 1, 1)], next: null };
    const recs = [
      rec('A', -500, -401, polygon(0, 0, 1, 1)),
      rec('A', -400, -301, polygon(0, 0, 1.1, 1)),
      rec('A', -300, 0, polygon(0, 0, 1.2, 1)),
      rec('A', 0, 99, polygon(0, 0, 1.3, 1)), // meets the record before at year 0
    ];
    const namesOf = (y) => new Set(mergeAt(y, hb, recs).map((f) => f.properties.name));
    for (let y = -500; y <= 99; y++) expect(namesOf(y).has('A'), `year ${y}`).toBe(true);
  });
});

describe('snapshotYears', () => {
  const bin = (y) => {
    const step = STEPS.find(([until]) => y < until)[1];
    return `${step}:${Math.floor(y / step)}`;
  };
  // Change years: many in some bins, none in others.
  const recs = [
    rec('A', -2990, -2950, null),
    rec('B', -2980, -2500, null),
    rec('C', -620, -611, null),
    rec('D', 1203, 1204, null),
    rec('E', 1801, 1802, null),
    rec('German Empire', 1871, 1918, null),
    rec('F', 1951, 1951, null),
    rec('G', 1960, Infinity, null),
    rec('(Alliance of F and G)', 1971, 1975, null, { composite: true }),
  ];
  const hbYears = [-2999, -499, 1200, 1878, 1880, 1900];
  const changes = recs.filter((r) => !r.composite).flatMap((r) => [r.from, r.to + 1]).filter(Number.isFinite);
  const years = snapshotYears(hbYears, recs);

  it('includes all historical-basemaps years, ascending', () => {
    for (const y of hbYears) expect(years).toContain(y);
    expect([...years].sort((a, b) => a - b)).toEqual(years);
  });

  it('gives at most one other year per step', () => {
    const count = new Map();
    for (const y of years.filter((x) => !hbYears.includes(x))) count.set(bin(y), (count.get(bin(y)) ?? 0) + 1);
    for (const [b, n] of count) expect(n, b).toBe(1);
  });

  it('has a snapshot at every change year from 1800', () => {
    for (const c of changes.filter((y) => y >= 1800)) expect(years, `change ${c}`).toContain(c);
    expect(years).toContain(1871);
  });

  it('shows each change before 1800 within its step', () => {
    for (const c of changes.filter((y) => y < 1800)) {
      const step = STEPS.find(([until]) => c < until)[1];
      const shown = years.find((y) => y >= c);
      expect(shown, `change ${c}`).toBeDefined();
      expect(shown - c, `change ${c}`).toBeLessThan(step);
    }
  });

  it('takes the last change of a bin before 1800', () => {
    // C: -620 and -610 in the bin -650..-601: -610 shows both.
    expect(years).toContain(-610);
    expect(years).not.toContain(-620);
    // D: 1203, 1205 in the bin of hb 1200 (1200..1224): 1205 shows them after the hb year.
    expect(years).toContain(1205);
    // G never ends; the alliance (a composite without members) changes nothing on the map.
    expect(years.at(-1)).toBe(1960);
  });

  it('can take the first change of a bin instead (next bin start for later changes)', () => {
    const first = snapshotYears(hbYears, recs, STEPS, 'first');
    expect(first).toContain(-620);
    expect(first).toContain(-600);
    expect(first).not.toContain(-610);
    expect(first).not.toContain(1203);
    expect(first).toContain(1225);
  });
});

describe('mergeAt: overreaching polities', () => {
  const ussr = () => rec('Union of Soviet Socialist Republics', 1900, 2000, polygon(-5, -5, 10, 10), { qid: 'Q15180' });
  const table = [{ name: 'Union of Soviet Socialist Republics', from: 1945, to: 1990 }];
  const hb = () => ({ year: 1960, nextYear: 1994, next: null, features: [hbf('Czechoslovakia', 0, 0, 1, 1, { BORDERPRECISION: 3 })] });

  it('keeps a legal unit inside a polity of the table as its own area, label and line', () => {
    const merged = mergeAt(1970, hb(), [ussr()], { overreach: table });
    expect(merged.map((f) => `${f.properties.name}/${f.properties.src}`).sort()).toEqual(['Czechoslovakia/hb', 'Union of Soviet Socialist Republics/clio']);
    expect(hbAreaUnder(merged, polygon(0, 0, 1, 1))).toBeCloseTo(polygonAreaKm2([ring(0, 0, 1, 1)]), -1);
    const inside = polygonClipping.intersection(fromSource(merged, 'clio')[0].geometry.coordinates, [[ring(0, 0, 1, 1)]]);
    expect(areaKm2(inside)).toBeLessThan(1);
    const fc = buildSnapshot({ type: 'FeatureCollection', features: merged });
    expect(fc.features.filter((f) => f.properties.k === 'label').map((f) => f.properties.name).sort()).toEqual(['Czechoslovakia', 'Union of Soviet Socialist Republics']);
    const len = fc.features
      .filter((f) => f.properties.k === 'line')
      .reduce((s, l) => s + l.geometry.coordinates.slice(1).reduce((t, c, i) => t + Math.hypot(c[0] - l.geometry.coordinates[i][0], c[1] - l.geometry.coordinates[i][1]), 0), 0);
    expect(len).toBeCloseTo(4, 6);
  });

  it('applies only in the years of the table row', () => {
    const merged = mergeAt(1993, { ...hb(), year: 1993 }, [ussr()], { overreach: table });
    expect(merged.map((f) => f.properties.name)).toEqual(['Union of Soviet Socialist Republics']);
  });

  it('lets a polity outside the table win over legal units (a unification)', () => {
    // 1865: the Kingdom of Italy covers the states of the 1815 snapshot.
    const states = { year: 1815, nextYear: 1878, next: null, features: [hbf('Sardinia', 0, 0, 1, 1, { BORDERPRECISION: 3 }), hbf('Two Sicilies', 1, 0, 1, 1, { BORDERPRECISION: 3 })] };
    const merged = mergeAt(1865, states, [rec('Kingdom of Italy', 1861, 1900, polygon(0, 0, 2, 1), { qid: 'Q172579' })], { overreach: table });
    expect(merged.map((f) => f.properties.name)).toEqual(['Kingdom of Italy']);
  });

  it('gives what is left of an overreaching polity that is mostly one legal unit to that unit', () => {
    const states = { year: 1960, nextYear: 1994, next: null, features: [hbf('USSR', 0, 0, 10, 10, { BORDERPRECISION: 3 })] };
    const r = rec('Union of Soviet Socialist Republics', 1900, 2000, { type: 'MultiPolygon', coordinates: [[ring(0, 0, 10, 10)], [ring(12, 12, 1, 1)]] }, { qid: 'Q15180' });
    const merged = mergeAt(1970, states, [r], { overreach: table });
    expect(merged.map((f) => `${f.properties.name}/${f.properties.src}`)).toEqual(['USSR/hb', 'USSR/hb']);
    expect(merged[1].geometry.coordinates).toHaveLength(1); // the island
    // The joined part keeps the polity's QID (city names take the controlling language from it).
    expect(merged[1].properties).toMatchObject({ ruler: 'USSR', qid: 'Q15180' });
  });

  it('reads the table from clio-overreach.json', () => {
    expect(OVERREACH.find((t) => t.name === 'Union of Soviet Socialist Republics')).toMatchObject({ from: 1945, to: 1990 });
    for (const t of OVERREACH) expect(t.why).toBeTruthy();
  });
});
