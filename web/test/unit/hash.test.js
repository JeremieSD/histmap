import { describe, expect, it } from 'vitest';
import { CURRENT_YEAR } from '../../src/config.js';
import { defaultState, formatHash, parseHash } from '../../src/hash.js';

const GLOBES = ['earth', 'mars', 'moon'];
const D = defaultState(11);

describe('defaultState', () => {
  it('selects everything', () => {
    expect(D).toEqual({
      globe: 'earth', lat: 20, lon: 0, z: 1.5, from: -2999, to: CURRENT_YEAR,
      groups: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], undated: true,
    });
  });
});

describe('parseHash', () => {
  it('reads a full hash', () => {
    const s = parseHash('#globe=mars&lat=4.5&lon=137.4&z=5&y=1500,1600&g=1,2,3&u=0', D, GLOBES, 11);
    expect(s).toEqual({ globe: 'mars', lat: 4.5, lon: 137.4, z: 5, from: 1500, to: 1600, groups: [1, 2, 3], undated: false });
  });

  it('empty hash gives the defaults', () => {
    expect(parseHash('', D, GLOBES, 11)).toEqual(D);
    expect(parseHash('#', D, GLOBES, 11)).toEqual(D);
  });

  it('bad values fall back one by one', () => {
    const s = parseHash('#globe=pluto9&lat=999&lon=10&z=abc&y=1600,1500&g=1,99&u=7', D, GLOBES, 11);
    expect(s).toEqual({ ...D, lon: 10 });
    const t = parseHash('#lat=-12.5&y=-5000,1600', D, GLOBES, 11);
    expect(t).toEqual({ ...D, lat: -12.5 });
  });

  it('an empty group list is valid (nothing selected)', () => {
    expect(parseHash('#g=', D, GLOBES, 11).groups).toEqual([]);
  });
});

describe('the future option', () => {
  it('is in the hash only when on', () => {
    expect(formatHash(D)).not.toContain('f=');
    const h = formatHash({ ...D, future: true });
    expect(h).toContain('&f=1');
    expect(parseHash(h, D, GLOBES, 11).future).toBe(true);
    expect(parseHash('#f=7', D, GLOBES, 11)).toEqual(D);
  });
});

describe('the item link', () => {
  it('reads item=Q42 and item=42 as 42', () => {
    expect(parseHash('#item=Q42', D, GLOBES, 11).item).toBe(42);
    expect(parseHash('#item=42', D, GLOBES, 11).item).toBe(42);
  });

  it('ignores a bad value', () => {
    expect(parseHash('#item=Qx', D, GLOBES, 11)).toEqual(D);
    expect(parseHash('#item=Qx', D, GLOBES, 11)).not.toHaveProperty('item');
    expect(parseHash('#item=', D, GLOBES, 11)).not.toHaveProperty('item');
    expect(parseHash('#item=Q0', D, GLOBES, 11)).not.toHaveProperty('item');
  });

  it('is in the hash only when set, and round-trips', () => {
    expect(formatHash(D)).not.toContain('item=');
    expect(formatHash({ ...D, item: undefined })).not.toContain('item=');
    const h = formatHash({ ...D, item: 42 });
    expect(h).toContain('&item=Q42');
    expect(parseHash(h, D, GLOBES, 11)).toEqual({ ...D, lat: 20, item: 42 });
  });
});

describe('formatHash', () => {
  it('round-trips', () => {
    const s = { globe: 'moon', lat: -10.123456, lon: 20.5, z: 3.25, from: -489, to: 1600, groups: [0, 4], undated: false };
    const h = formatHash(s);
    expect(h).toBe('#globe=moon&lat=-10.1235&lon=20.5000&z=3.25&y=-489,1600&g=0,4&u=0');
    expect(parseHash(h, D, GLOBES, 11)).toEqual({ ...s, lat: -10.1235 });
  });
});
