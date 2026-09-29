import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atlasEarthStyle } from '../../src/earth-style.js';
import { SKY, TOKENS } from '../../src/tokens.js';

describe('tokens', () => {
  it('has the spec colours', () => {
    expect(TOKENS).toMatchObject({
      space: '#070b1a', lapis: '#101a3a', land: '#4a3a2a', water: '#162347',
      ice: '#5d5f6b', gilt: '#c9a54a', parchment: '#efe3c4', ink: '#d8ccb0',
    });
  });

  it('CSS uses the same values', () => {
    const css = readFileSync(new URL('../../src/style.css', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(css).toContain(`--${name}: ${value};`);
    }
  });

  it('sky is valid in a style', () => {
    const s = { version: 8, sky: SKY, sources: {}, layers: [] };
    expect(validateStyleMin(s)).toEqual([]);
  });
});

describe('atlas Earth style', () => {
  it('is valid, uses OpenFreeMap vector tiles and the tokens', () => {
    const s = atlasEarthStyle();
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources.openmaptiles.url).toBe('https://tiles.openfreemap.org/planet');
    const byId = Object.fromEntries(s.layers.map((l) => [l.id, l]));
    expect(byId.background.paint['background-color']).toBe(TOKENS.land);
    expect(byId.water.paint['fill-color']).toBe(TOKENS.water);
    expect(byId.water.paint['fill-outline-color']).toBe(TOKENS.gilt); // coasts
    expect(byId.borders.paint['line-color']).toBe(TOKENS.gilt);
    expect(byId['country-labels'].layout['text-font']).toEqual(['Noto Sans Italic']);
    expect(s.sky).toEqual(SKY);
    expect(s.projection).toEqual({ type: 'globe' });
  });
});
