import { describe, expect, it } from 'vitest';
import {
  borderLines,
  buildSnapshot,
  colourIndexes,
  labelPoints,
  landMask,
  pendingSplit,
  snapVertices,
  splitEntry,
  splitSnapshot,
  yearFromFile,
} from '../../scripts/borders/lib.mjs';

/** A square polygon feature with its lower left corner at (x, y). */
function square(x, y, props, size = 1) {
  const ring = [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
  return { type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } };
}

/** A w x h rectangle polygon feature. */
function rect(x, y, w, h) {
  const ring = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

function multi(parts, props) {
  return {
    type: 'Feature',
    properties: props,
    geometry: { type: 'MultiPolygon', coordinates: parts.map((p) => p.geometry.coordinates) },
  };
}

/** Land mask with one big land square, so the test squares lie far inland. */
const inland = () => landMask({ type: 'FeatureCollection', features: [square(-50, -50, {}, 100)] });

describe('yearFromFile', () => {
  it('reads historical years and gives astronomical years', () => {
    expect(yearFromFile('world_bc1000.geojson')).toBe(-999);
    expect(yearFromFile('world_1500.geojson')).toBe(1500);
    expect(yearFromFile('world_bc1.geojson')).toBe(0);
  });
});

describe('borderLines', () => {
  const a = square(0, 0, { name: 'A', p: 3 });
  const b = square(1, 0, { name: 'B', p: 2 });
  const lone = square(10, 10, { name: 'C', p: 3 });

  it('keeps only the shared edge when there is no land mask', () => {
    const lines = borderLines([a, b, lone]);
    expect(lines).toHaveLength(1);
    const coords = lines[0].geometry.coordinates.map((c) => c.join(',')).sort();
    expect(coords).toEqual(['1,0', '1,1']);
    expect(lines[0].properties).toEqual({ k: 'line', p: 2 });
  });

  it('drops edges along the coast but keeps outer edges far inland', () => {
    // Land: only the 2x1 strip of A and B, so all outer edges are coast.
    const coast = landMask({ type: 'FeatureCollection', features: [rect(0, 0, 2, 1)] });
    expect(borderLines([a, b], coast)).toHaveLength(1);
    // A lone square deep inland (no neighbour polygon there): its edges are kept.
    const lines = borderLines([lone], inland());
    const n = lines.reduce((s, l) => s + l.geometry.coordinates.length - 1, 0);
    expect(n).toBe(4);
  });

  it('does not draw the shore of a lake hole', () => {
    const outer = [[0, 0], [9, 0], [9, 9], [0, 9], [0, 0]];
    const lake = [[3, 3], [3, 6], [6, 6], [6, 3], [3, 3]];
    const withLake = { type: 'Feature', properties: { name: 'L' }, geometry: { type: 'Polygon', coordinates: [outer, lake] } };
    const lines = borderLines([withLake], inland());
    const xs = lines.flatMap((l) => l.geometry.coordinates.map((c) => c[0]));
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) expect([0, 9]).toContain(x);
  });

  it('does not draw a coast that two overlapping polygons share', () => {
    const big = square(0, 0, { name: 'Big' }, 2);
    const part = square(0, 0, { name: 'Part' });
    const coast = landMask({ type: 'FeatureCollection', features: [square(0, 0, {}, 2)] });
    // The two squares share the edges (0,0)-(1,0) and (0,0)-(0,1), in the same direction (overlap).
    const lines = borderLines([big, part], coast);
    const segs = lines.flatMap((l) =>
      l.geometry.coordinates.slice(1).map((c, i) => [l.geometry.coordinates[i], c]),
    );
    for (const [p, q] of segs) {
      expect(p[0] === 0 && q[0] === 0).toBe(false);
      expect(p[1] === 0 && q[1] === 0).toBe(false);
    }
  });

  it('gives missing precision the value 1', () => {
    const c = square(0, 0, { name: 'C' });
    expect(borderLines([c, b])[0].properties.p).toBe(1);
  });

  it('merges joined segments into one line', () => {
    const ring = [[0, 1], [1, 1], [2, 1], [2, 2], [0, 2], [0, 1]];
    const top = { type: 'Feature', properties: { name: 'T', p: 3 }, geometry: { type: 'Polygon', coordinates: [ring] } };
    const left = square(0, 0, { name: 'L', p: 3 });
    const right = square(1, 0, { name: 'R', p: 3 });
    // Edges L|T, R|T along y=1 meet L|R at (1,1): three lines meet there, so 3 lines.
    expect(borderLines([top, left, right])).toHaveLength(3);
    // Two squares next to a 2-wide one: the y=1 edge (0..2) is one line.
    const lines = borderLines([top, multi([left, right], { name: 'LR', p: 3 })]);
    expect(lines).toHaveLength(1);
    expect(lines[0].geometry.coordinates).toHaveLength(3);
  });
});

describe('snapVertices', () => {
  const poly = (ring, name) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [ring] } });
  const length = (lines) =>
    lines.reduce((s, l) => s + l.geometry.coordinates.slice(1).reduce((t, c, i) => t + Math.hypot(c[0] - l.geometry.coordinates[i][0], c[1] - l.geometry.coordinates[i][1]), 0), 0);

  it('makes an edge with a vertex in its middle on one side only two-sided', () => {
    const a = poly([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], 'A');
    const b = poly([[1, 0], [2, 0], [2, 1], [1, 1], [1, 0.5], [1, 0]], 'B');
    expect(borderLines([a, b])).toHaveLength(0); // no segment is shared
    expect(length(borderLines(snapVertices([a, b])))).toBeCloseTo(1, 6);
  });

  it('snaps vertices that lie within the tolerance', () => {
    const a = poly([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], 'A');
    const b = poly([[1.0004, 0], [2, 0], [2, 1], [1.0004, 1], [1.0004, 0]], 'B');
    expect(borderLines([a, b])).toHaveLength(0);
    expect(length(borderLines(snapVertices([a, b])))).toBeCloseTo(1, 6);
    // Farther apart than the tolerance: no change.
    const c = poly([[1.01, 0], [2, 0], [2, 1], [1.01, 1], [1.01, 0]], 'C');
    expect(borderLines(snapVertices([a, c]))).toHaveLength(0);
  });

  it('draws no line between polygons of the same name', () => {
    const a = poly([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], 'A');
    const a2 = poly([[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]], 'A');
    expect(borderLines([a, a2])).toHaveLength(0);
  });
});

describe('labelPoints', () => {
  function inside([x, y], ring) {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  it('puts the point inside the polygon', () => {
    const l = { type: 'Feature', properties: { name: 'L', ruler: 'R' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 2], [2, 2], [2, 10], [0, 10], [0, 0]]] } };
    const [pt] = labelPoints([l]);
    expect(inside(pt.geometry.coordinates, l.geometry.coordinates[0])).toBe(true);
    expect(pt.properties).toMatchObject({ k: 'label', name: 'L', ruler: 'R' });
    expect(pt.properties.area).toBeGreaterThan(0);
  });

  it('puts the point inside a small concave polygon', () => {
    // A 0.5° wide hook; its bbox corner and centre lie outside it.
    const ring = [[0, 8], [0, 10], [10, 10], [10, 0], [8, 0], [8, 8], [0, 8]].map(([x, y]) => [8 + x / 20, 50 + y / 20]);
    const l = { type: 'Feature', properties: { name: 'S' }, geometry: { type: 'Polygon', coordinates: [ring] } };
    const [pt] = labelPoints([l]);
    expect(inside(pt.geometry.coordinates, ring)).toBe(true);
  });

  it('gives one label per name, on the larger polygon', () => {
    const small = square(0, 0, { name: 'X' });
    const big = square(20, 20, { name: 'X' }, 5);
    const pts = labelPoints([small, big]);
    expect(pts).toHaveLength(1);
    const [x, y] = pts[0].geometry.coordinates;
    expect(x).toBeGreaterThan(20);
    expect(y).toBeGreaterThan(20);
  });

  it('gives no label to unnamed polygons', () => {
    expect(labelPoints([square(0, 0, { name: null }), square(2, 0, { name: '   ' })])).toHaveLength(0);
  });
});

describe('colourIndexes', () => {
  const row = () => [
    square(0, 0, { name: 'A', ruler: 'A' }, 3),
    square(3, 0, { name: 'B', ruler: 'B' }, 3),
    square(6, 0, { name: 'C', ruler: 'C' }, 3),
  ];

  it('gives touching rulers different indexes', () => {
    const c = colourIndexes(row());
    expect(c.get('A')).not.toBe(c.get('B'));
    expect(c.get('B')).not.toBe(c.get('C'));
    for (const v of c.values()) expect(v).toBeGreaterThanOrEqual(0);
    for (const v of c.values()) expect(v).toBeLessThan(7);
  });

  it('gives the same result for the same input', () => {
    expect([...colourIndexes(row())]).toEqual([...colourIndexes(row())]);
  });

  it('works with only 2 colours on a row of 3', () => {
    const c = colourIndexes(row(), 2);
    expect(c.get('A')).not.toBe(c.get('B'));
    expect(c.get('B')).not.toBe(c.get('C'));
  });
});

describe('buildSnapshot', () => {
  it('gives area, line and label features with rounded coordinates', () => {
    const a = square(0.123456, 0, { name: 'A', ruler: 'Q', p: 3 });
    const b = square(1.123456, 0, { name: 'B', ruler: 'B', p: 3 });
    const fc = buildSnapshot({ type: 'FeatureCollection', features: [a, b] }, inland());
    const kinds = fc.features.map((f) => f.properties.k);
    expect(kinds.filter((k) => k === 'area')).toHaveLength(2);
    expect(kinds.filter((k) => k === 'label')).toHaveLength(2);
    expect(kinds).toContain('line');
    const area = fc.features.find((f) => f.properties.k === 'area' && f.properties.name === 'A');
    expect(area.properties).toEqual({ k: 'area', name: 'A', ruler: 'Q', c: expect.any(Number) });
    expect(area.geometry.coordinates[0][0][0][0]).toBe(0.1235);
  });

  it('drops empty and broken geometries', () => {
    const bad = { type: 'Feature', properties: { name: 'Z' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [0, 0]]] } };
    const none = { type: 'Feature', properties: { name: 'N' }, geometry: null };
    expect(buildSnapshot({ type: 'FeatureCollection', features: [bad, none] }).features).toEqual([]);
  });

  it('turns outer rings counter-clockwise', () => {
    const cw = { type: 'Feature', properties: { name: 'W' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]] } };
    const fc = buildSnapshot({ type: 'FeatureCollection', features: [cw] });
    const ring = fc.features.find((f) => f.properties.k === 'area').geometry.coordinates[0][0];
    let s = 0;
    for (let i = 0; i + 1 < ring.length; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    expect(s).toBeGreaterThan(0);
  });
});

describe('splitSnapshot', () => {
  const feat = (k, name) => ({ type: 'Feature', properties: { k, name }, geometry: null });

  it('puts areas in one collection and lines and labels, in order, in the other', () => {
    const fc = {
      type: 'FeatureCollection',
      name: 'extra',
      features: [feat('line', 'l1'), feat('area', 'a1'), feat('label', 'b1'), feat('area', 'a2'), feat('line', 'l2')],
    };
    const { lines, areas } = splitSnapshot(fc);
    expect(lines).toEqual({ type: 'FeatureCollection', features: [fc.features[0], fc.features[2], fc.features[4]] });
    expect(areas).toEqual({ type: 'FeatureCollection', features: [fc.features[1], fc.features[3]] });
  });

  it('gives two empty collections for an empty collection', () => {
    const { lines, areas } = splitSnapshot({ type: 'FeatureCollection', features: [] });
    expect(lines).toEqual({ type: 'FeatureCollection', features: [] });
    expect(areas).toEqual({ type: 'FeatureCollection', features: [] });
  });
});

describe('splitEntry', () => {
  it('turns an old index entry into the new form', () => {
    expect(splitEntry({ year: -499, file: '-499.geojson' })).toEqual({
      year: -499,
      lines: '-499.lines.json',
      areas: '-499.areas.json',
    });
  });

  it('returns null for an entry that is already in the new form', () => {
    expect(splitEntry({ year: 1500, lines: '1500.lines.json', areas: '1500.areas.json' })).toBeNull();
  });
});

describe('pendingSplit', () => {
  const old = { year: 1500, file: '1500.geojson' };
  const names = (list) => (name) => list.includes(name);

  it('needs work for an old entry whose file is still there', () => {
    expect(pendingSplit(old, names(['1500.geojson']))).toEqual({ year: 1500, lines: '1500.lines.json', areas: '1500.areas.json' });
  });

  it('treats an old entry as done when its file is gone and both new files exist', () => {
    expect(pendingSplit(old, names(['1500.lines.json', '1500.areas.json']))).toBeNull();
  });

  it('still needs work when the old file is gone but a new file is missing', () => {
    expect(pendingSplit(old, names(['1500.lines.json']))).not.toBeNull();
  });

  it('returns null for an entry in the new form', () => {
    expect(pendingSplit({ year: 1500, lines: 'a', areas: 'b' }, () => false)).toBeNull();
  });
});
