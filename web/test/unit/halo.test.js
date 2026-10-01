import { describe, expect, it } from 'vitest';
import { haloVisible, isOnGlobe, limbPoint } from '../../src/halo.js';

describe('limbPoint', () => {
  it('is on the equator, 90 degrees east of the view centre', () => {
    expect(limbPoint([10, 20])).toEqual([100, 0]);
    expect(limbPoint([-60, 20])).toEqual([30, 0]);
  });
  it('wraps past the antimeridian', () => {
    expect(limbPoint([120, -5])).toEqual([-150, 0]);
  });
});

describe('haloVisible', () => {
  it('shows the halo only when the whole globe is in view and not tilted', () => {
    expect(haloVisible(1.5, 0)).toBe(true);
    expect(haloVisible(4.5, 0)).toBe(false);
    expect(haloVisible(1.5, 30)).toBe(false);
  });
});

describe('isOnGlobe', () => {
  const center = { x: 640, y: 360 };
  const limb = { x: 840, y: 360 }; // radius 200
  it('is true inside the disc and false outside', () => {
    expect(isOnGlobe({ x: 640, y: 360 }, center, limb, 0)).toBe(true);
    expect(isOnGlobe({ x: 640, y: 559 }, center, limb, 0)).toBe(true);
    expect(isOnGlobe({ x: 5, y: 400 }, center, limb, 0)).toBe(false);
  });
  it('does not limit a tilted view (the disc is not known there)', () => {
    expect(isOnGlobe({ x: 5, y: 400 }, center, limb, 30)).toBe(true);
  });
});
