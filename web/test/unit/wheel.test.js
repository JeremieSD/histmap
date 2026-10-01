import { describe, expect, it } from 'vitest';
import { MIN_GAP, MIN_RADIUS, WHEEL_MAX, pickWheelItems, wheelLayout } from '../../src/wheel.js';

const f = (qid, i) => ({ properties: { qid, i, title: `T${qid}` } });

describe('pickWheelItems', () => {
  it('removes duplicates and sorts by importance, then qid', () => {
    const { items, more } = pickWheelItems([f(3, 1), f(1, 5), f(3, 1), f(2, 5)]);
    expect(items.map((x) => x.properties.qid)).toEqual([1, 2, 3]);
    expect(more).toBe(0);
  });

  it('keeps at most WHEEL_MAX and counts the rest', () => {
    const many = Array.from({ length: 40 }, (_, k) => f(k + 1, k));
    const { items, more } = pickWheelItems(many);
    expect(WHEEL_MAX).toBe(32);
    expect(items).toHaveLength(32);
    expect(items[0].properties.qid).toBe(40); // most important first
    expect(more).toBe(8);
  });

  it('ignores features without a qid', () => {
    expect(pickWheelItems([{ properties: {} }, f(1, 1)]).items).toHaveLength(1);
  });
});

describe('wheelLayout', () => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  for (const n of [2, 3, 7, 12, 13, 20, 32]) {
    it(`places ${n} items at least MIN_GAP apart and not closer than MIN_RADIUS to the centre`, () => {
      const pts = wheelLayout(n);
      expect(pts).toHaveLength(n);
      for (let i = 0; i < n; i++) {
        expect(Math.hypot(pts[i].x, pts[i].y)).toBeGreaterThanOrEqual(MIN_RADIUS - 1e-9);
        for (let j = i + 1; j < n; j++) expect(dist(pts[i], pts[j])).toBeGreaterThanOrEqual(MIN_GAP - 1e-9);
      }
    });
  }

  it('uses one ring up to 12 items and two rings above', () => {
    expect(new Set(wheelLayout(12).map((p) => p.ring))).toEqual(new Set([0]));
    const two = wheelLayout(13);
    expect(two.filter((p) => p.ring === 0)).toHaveLength(12);
    expect(two.filter((p) => p.ring === 1)).toHaveLength(1);
  });

  it('starts at the top', () => {
    const [first] = wheelLayout(4);
    expect(first.x).toBeCloseTo(0);
    expect(first.y).toBeLessThan(0);
  });
});
