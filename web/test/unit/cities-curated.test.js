import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CURATED } from '../../scripts/cities/curated.mjs';

const byQid = new Map(CURATED.map((c) => [c.qid, c.names]));

/** The name in the checked table for `qid` in `year`, or undefined. */
function nameAt(qid, year) {
  return byQid.get(qid)?.find((n) => n.from <= year && (n.to === null || year <= n.to))?.name;
}

describe('checked city name table (spec 4.3)', () => {
  it('has one entry per QID, each with a timeline', () => {
    expect(CURATED.length).toBeGreaterThan(0);
    expect(byQid.size).toBe(CURATED.length);
    for (const { qid, names } of CURATED) {
      expect(qid, qid).toMatch(/^Q\d+$/);
      expect(Array.isArray(names) && names.length > 0, qid).toBe(true);
    }
  });

  it('has valid years without gaps or overlaps inside a timeline', () => {
    const bad = [];
    for (const { qid, names } of CURATED) {
      names.forEach((n, i) => {
        const last = i === names.length - 1;
        const ok =
          Number.isInteger(n.from) &&
          n.from >= -10000 &&
          n.from <= 2026 &&
          (n.to === null ? last : Number.isInteger(n.to) && n.to >= n.from && n.to <= 2026) &&
          (i === 0 || n.from === names[i - 1].to + 1);
        if (!ok) bad.push(`${qid} ${n.from}..${n.to} ${n.name}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('uses only ASCII letters, spaces, hyphens and apostrophes, and names the state', () => {
    const bad = [];
    for (const { qid, names } of CURATED) {
      names.forEach((n, i) => {
        // null = no city in a gap between two named periods (Carthage 146-44 BCE), never at either end.
        const gap = n.name === null && i > 0 && i < names.length - 1;
        if (!gap && (typeof n.name !== 'string' || !/^[A-Za-z'][A-Za-z' -]*[A-Za-z]$/.test(n.name) || /\s{2}/.test(n.name))) bad.push(`${qid} ${n.name}`);
        if (typeof n.by !== 'string' || !n.by.trim()) bad.push(`${qid} ${n.name}: no state`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('gives the user example for Istanbul exactly', () => {
    const names = byQid.get('Q406').map(({ from, to, name }) => ({ from, to, name }));
    expect(names.slice(1)).toEqual([
      { from: 330, to: 1452, name: 'Constantinople' },
      { from: 1453, to: 1929, name: 'Kostantiniyye' },
      { from: 1930, to: null, name: 'Istanbul' },
    ]);
    expect(names[0]).toMatchObject({ to: 329, name: 'Byzantion' });
  });

  it.each([
    ['Lviv', 'Q36036', [[1800, 'Lemberg'], [1930, 'Lwow'], [2000, 'Lviv']]],
    ['Gdansk', 'Q1792', [[1900, 'Danzig'], [2000, 'Gdansk']]],
    ['Kaliningrad', 'Q1829', [[1900, 'Konigsberg'], [2000, 'Kaliningrad']]],
    ['Tokyo', 'Q1490', [[1700, 'Edo'], [1900, 'Tokyo']]],
    ['Mexico City', 'Q1489', [[1400, 'Tenochtitlan'], [1700, 'Mexico']]],
    ['York', 'Q42462', [[100, 'Eboracum'], [900, 'Jorvik'], [1500, 'York']]],
    ['Bratislava', 'Q1780', [[1700, 'Pressburg'], [1900, 'Pozsony'], [2000, 'Bratislava']]],
    ['Jakarta', 'Q3630', [[1700, 'Batavia'], [2000, 'Jakarta']]],
    ['Mumbai', 'Q1156', [[1900, 'Bombay'], [2000, 'Mumbai']]],
    ['Saint Petersburg', 'Q656', [[1800, 'Saint Petersburg'], [1916, 'Petrograd'], [1950, 'Leningrad'], [2000, 'Saint Petersburg']]],
  ])('spot check: %s', (_, qid, checks) => {
    for (const [year, name] of checks) expect(nameAt(qid, year), `${qid} ${year}`).toBe(name);
  });

  // The city set: the full build output when it exists (not in git), else the sample in git (box
  // -12,34,42,62). Every city of the table has a name in the full output. In the sample, the cities of the
  // spot checks in the box must be there, and each table city in the sample must show the table's names.
  const fullPath = new URL('../../public/data/cities.json', import.meta.url);
  const samplePath = new URL('../../public/sample/cities.json', import.meta.url);
  it('has only QIDs of the city set', () => {
    const full = existsSync(fullPath);
    const cities = JSON.parse(readFileSync(full ? fullPath : samplePath, 'utf8'));
    const byId = new Map(cities.map((c) => [c.id, c]));
    if (full) expect(CURATED.map((c) => c.qid).filter((q) => !byId.has(q))).toEqual([]);
    const inBox = ['Q406', 'Q36036', 'Q1792', 'Q1829', 'Q42462', 'Q1780', 'Q656'];
    expect(inBox.filter((q) => !byId.has(q))).toEqual([]);
    const bad = [];
    for (const { qid, names } of CURATED) {
      const built = byId.get(qid)?.names;
      if (!built) continue;
      for (const n of names) {
        if (n.name === null) continue;
        const year = n.to === null ? n.from : Math.floor((n.from + n.to) / 2);
        const range = built.find((r) => (r.from ?? -Infinity) <= year && year <= (r.to ?? Infinity));
        if (range && range.name !== n.name) bad.push(`${qid} ${year}: ${range.name} != ${n.name}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
