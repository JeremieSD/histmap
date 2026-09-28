import { describe, expect, it } from 'vitest';
import { SLIDER_MAX, anchors, eraTicks, normalizeRange, posOf, yearAt } from '../../src/timescale.js';

const NOW = 2026;

describe('time scale', () => {
  it('maps the ends and the anchors', () => {
    expect(yearAt(0, NOW)).toBe(-2999);
    expect(yearAt(SLIDER_MAX, NOW)).toBe(NOW);
    for (const [p, y] of anchors(NOW)) {
      expect(yearAt(p, NOW)).toBe(y);
      expect(posOf(y, NOW)).toBe(p);
    }
  });

  it('gives recent centuries more space', () => {
    const span = (a, b) => posOf(b, NOW) - posOf(a, NOW);
    expect(span(1800, 1900)).toBeGreaterThan(span(-1000, -900));
  });

  it('is monotonic and clamps out-of-range input', () => {
    let last = -Infinity;
    for (let p = 0; p <= SLIDER_MAX; p++) {
      const y = yearAt(p, NOW);
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
    expect(yearAt(-5, NOW)).toBe(-2999);
    expect(yearAt(5000, NOW)).toBe(NOW);
    expect(posOf(-100000, NOW)).toBe(0);
    expect(posOf(9999, NOW)).toBe(SLIDER_MAX);
  });

  it('round-trips positions within one step', () => {
    for (let p = 0; p <= SLIDER_MAX; p += 7) {
      expect(Math.abs(posOf(yearAt(p, NOW), NOW) - p)).toBeLessThanOrEqual(1);
    }
  });
});

describe('normalizeRange orders the handles', () => {
  it('swaps crossed handles', () => {
    expect(normalizeRange(1600, 1500)).toEqual([1500, 1600]);
    expect(normalizeRange(1500, 1600)).toEqual([1500, 1600]);
    expect(normalizeRange(1500, 1500)).toEqual([1500, 1500]);
  });
});

describe('eraTicks', () => {
  it('marks the era boundaries in slider order', () => {
    const t = eraTicks(2026);
    expect(t.map((x) => x.label)).toEqual(['500 BCE', '500 CE', '1000', '1500', '1800', '1900', '1950']);
    expect(t.map((x) => x.pos)).toEqual([...t.map((x) => x.pos)].sort((a, b) => a - b));
    expect(t[3].pos).toBe(600);
  });
});
