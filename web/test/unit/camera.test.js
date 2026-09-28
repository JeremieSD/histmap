import { describe, expect, it } from 'vitest';
import { globeChangeCamera } from '../../src/camera.js';

describe('globeChangeCamera', () => {
  it('turns the globe slowly by 60 degrees', () => {
    const c = globeChangeCamera(false);
    expect(c.start).toEqual({ center: [-60, 20], zoom: 1.5, bearing: 0, pitch: 0 });
    expect(c.end).toMatchObject({ center: [0, 20], zoom: 1.5, duration: 2500 });
  });

  it('reduced motion jumps without animation', () => {
    expect(globeChangeCamera(true)).toEqual({ start: { center: [0, 20], zoom: 1.5, bearing: 0, pitch: 0 }, end: null });
  });
});
