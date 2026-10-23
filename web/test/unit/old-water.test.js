// Dynamic coasts (Plan I task 8, spec 5a): the dated "old water" areas and their year filter.
import { readFileSync, statSync } from 'node:fs';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { OLD_WATER_NOW, YEAR } from '../../src/era-styles/build.js';

const BUILT_URL = new URL('../../src/era-styles/old-water.json', import.meta.url);
const SOURCE_URL = new URL('../../scripts/coasts/old-water.geojson', import.meta.url);
const built = JSON.parse(readFileSync(BUILT_URL, 'utf8'));
const source = JSON.parse(readFileSync(SOURCE_URL, 'utf8'));
const areas = built.features.filter((f) => f.properties.k === 'water');
const shores = built.features.filter((f) => f.properties.k === 'shore');

/** The built water area with this id. */
const feature = (id) => {
  const f = areas.find((a) => a.properties.id === id);
  if (!f) throw new Error(`no old-water area ${id}`);
  return f;
};

/** Evaluates `expr` (a layer filter, or a value of `type`) for a feature with `props`, with the global state `state`. */
function evaluate(expr, props, state, type = 'boolean') {
  const spec = { type, 'property-type': 'data-driven', expression: { interpolated: false, parameters: ['zoom', 'feature'] } };
  const e = createExpression(expr, 'filter', spec, state);
  if (e.result !== 'success') throw new Error(JSON.stringify(e.value));
  return e.value.evaluate({ zoom: 5 }, { type: 3, properties: props });
}
const at = (year, f) => evaluate(OLD_WATER_NOW, f.properties, { year });

describe('old water areas', () => {
  it('has 20 to 40 dated areas, each with a name and a source, under 80 KB', () => {
    expect(areas.length).toBeGreaterThanOrEqual(20);
    expect(areas.length).toBeLessThanOrEqual(40);
    expect(statSync(BUILT_URL).size).toBeLessThan(80 * 1024);
    const ids = areas.map((f) => f.properties.id);
    expect(new Set(ids).size).toBe(ids.length);
    // The built file has exactly the areas of the source file.
    expect([...ids].sort()).toEqual(source.features.map((f) => f.properties.id).sort());
    for (const f of source.features) {
      const p = f.properties;
      expect(p.name, p.id).toMatch(/\S/);
      expect(p.source.trim().length, p.id).toBeGreaterThanOrEqual(8);
      expect(Number.isInteger(p.to), p.id).toBe(true);
      // why: the today era (from 2000) does not change, so every area is land again by 1999
      expect(p.to, p.id).toBeLessThanOrEqual(1999);
      if (p.from !== null) expect(p.from, p.id).toBeLessThan(p.to);
    }
    for (const f of areas) {
      expect(['Polygon', 'MultiPolygon'], f.properties.id).toContain(f.geometry.type);
      expect(f.properties.name, f.properties.id).toMatch(/\S/);
    }
  });

  it('is water only in its years (from inclusive, to exclusive)', () => {
    const flevo = feature('zuidelijk-flevoland');
    expect(at(1967, flevo)).toBe(true);
    expect(at(1968, flevo)).toBe(false);
    expect(at(-2999, flevo)).toBe(true); // from null: from the start of the map
    const aral = feature('aral-sea');
    expect(at(1989, aral)).toBe(true);
    expect(at(1990, aral)).toBe(false);
    expect(at(-2500, feature('gulf-head-ur'))).toBe(true);
    expect(at(-1999, feature('gulf-head-ur'))).toBe(false);
    // A style without the year yet (global state unset) reads year 0.
    expect(evaluate(YEAR, {}, {}, 'number')).toBe(0);
  });

  it('draws each old shore line only while its area is water', () => {
    expect(shores.length).toBeGreaterThan(0);
    for (const s of shores) {
      const a = feature(s.properties.id);
      expect(['LineString', 'MultiLineString'], s.properties.id).toContain(s.geometry.type);
      expect(s.properties.to).toBe(a.properties.to);
      if (a.properties.from !== null) expect(s.properties.from).toBeGreaterThanOrEqual(a.properties.from);
    }
    // The Knardijk shore of Zuidelijk Flevoland shows only once Oostelijk Flevoland is land (1957).
    const knardijk = shores.find((s) => s.properties.id === 'zuidelijk-flevoland');
    expect(at(1950, knardijk)).toBe(false);
    expect(at(1960, knardijk)).toBe(true);
    // The Aral Sea is a lake: its whole 1960 shore is drawn.
    expect(shores.some((s) => s.properties.id === 'aral-sea')).toBe(true);
  });

  it('rounds the coordinates to 3 decimals', () => {
    const coords = JSON.stringify(built.features.map((f) => f.geometry.coordinates)).match(/-?\d+\.\d+/g);
    for (const c of coords) expect(c.split('.')[1].length, c).toBeLessThanOrEqual(3);
  });
});
