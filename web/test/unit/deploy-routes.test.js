import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routesFor } from '../../scripts/deploy/routes.mjs';
import { R2_FILES } from '../../scripts/deploy/r2-files.mjs';
import { isR2Key } from '../../functions/_lib/r2-keys.js';

let dir;
const put = (rel, text = 'x') => {
  const file = join(dir, ...rel.split('/'));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'histmap-routes-'));
  for (const f of ['moon.pmtiles', 'earth.pmtiles', 'globes.json', 'cities.json', 'basemaps/moon.pmtiles',
    'basemaps/mars.pmtiles', 'terrain/ne2.pmtiles', 'borders/index.json', 'borders/-109.areas.json',
    'borders/tiles/-109.lines.pmtiles', 'borders/tiles/2024.areas.pmtiles']) put(f);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('routesFor', () => {
  it('API, the three folders and one rule for each root .pmtiles file', () => {
    expect(routesFor(dir)).toEqual({
      version: 1,
      include: ['/api/*', '/data/basemaps/*', '/data/terrain/*', '/data/borders/tiles/*',
        '/data/earth.pmtiles', '/data/moon.pmtiles'],
      exclude: [],
    });
  });

  it('100 rules is the limit; 101 fails', () => {
    for (let i = 0; i < 94; i++) put(`g${i}.pmtiles`);
    expect(routesFor(dir).include.length).toBe(100);
    put('g94.pmtiles');
    expect(() => routesFor(dir)).toThrow(/101 rules.*100/);
  });

  it('a rule above 100 characters fails', () => {
    put(`${'a'.repeat(87)}.pmtiles`);
    expect(() => routesFor(dir)).toThrow(/100 characters/);
  });

  it('a stray .json file in basemaps/ fails with its name', () => {
    put('basemaps/moon.json');
    expect(() => routesFor(dir)).toThrow(/basemaps\/moon\.json/);
  });

  it('a stray file in borders/tiles/ or terrain/ fails', () => {
    put('terrain/readme.txt');
    expect(() => routesFor(dir)).toThrow(/terrain\/readme\.txt/);
  });


  it('a .pmtiles file that no rule covers fails', () => {
    put('borders/x.pmtiles');
    expect(() => routesFor(dir)).toThrow(/borders\/x\.pmtiles/);
  });
});

describe('R2_FILES', () => {
  it('every .pmtiles file under the data folder, sorted, forward slashes', () => {
    expect(R2_FILES(dir)).toEqual([
      'basemaps/mars.pmtiles',
      'basemaps/moon.pmtiles',
      'borders/tiles/-109.lines.pmtiles',
      'borders/tiles/2024.areas.pmtiles',
      'earth.pmtiles',
      'moon.pmtiles',
      'terrain/ne2.pmtiles',
    ]);
  });

  it('fails on a .pmtiles key that the Function would refuse', () => {
    put('a/b/c/d/e.pmtiles');
    expect(() => R2_FILES(dir)).toThrow(/a\/b\/c\/d\/e\.pmtiles/);
  });
});

// The committed _routes.json is the output for the full data set (public/data); Task 7 regenerates it into dist/.
const DATA = fileURLToPath(new URL('../../public/data', import.meta.url));
describe.skipIf(!existsSync(new URL('../../public/data/basemaps', import.meta.url)))('full data set', () => {
  it('committed _routes.json equals routesFor(public/data)', () => {
    const committed = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
    expect(committed).toEqual(routesFor(DATA));
  });

  it('every R2 key passes the Function allowlist', () => {
    const keys = R2_FILES(DATA);
    expect(keys.length).toBeGreaterThan(500);
    expect(keys.filter((k) => !isR2Key(k.split('/')))).toEqual([]);
  });
});
