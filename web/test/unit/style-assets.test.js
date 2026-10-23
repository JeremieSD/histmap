// The glyphs, web fonts and data files that an era style needs (Plan K task 8: prefetch for the next eras).
import { describe, expect, it } from 'vitest';
import { localGlyphsUrl } from '../../src/basemap.js';
import { ERA_DEFS } from '../../src/era-styles/index.js';
import { buildEraStyle } from '../../src/era-styles/build.js';
import {
  GLYPH_RANGES, cssRules, eraFontFaces, glyphUrls, layerShownAt, styleDataUrls, styleFontstacks,
} from '../../src/style-assets.js';

const ctx = { glyphs: localGlyphsUrl('http://host/'), dataBase: 'http://host/data/' };
const style = (era) => buildEraStyle(ERA_DEFS[era], ctx);

describe('layers shown at a zoom', () => {
  it('reads minzoom, maxzoom, visibility and a filter that is a zoom step', () => {
    expect(layerShownAt({ minzoom: 4 }, 3.9)).toBe(false);
    expect(layerShownAt({ minzoom: 4 }, 4)).toBe(true);
    expect(layerShownAt({ maxzoom: 4 }, 4)).toBe(false);
    expect(layerShownAt({ layout: { visibility: 'none' } }, 4)).toBe(false);
    const step = ['step', ['zoom'], false, 2, ['<=', ['get', 'rank'], 1], 5, true];
    expect(layerShownAt({ filter: step }, 1.5)).toBe(false);
    expect(layerShownAt({ filter: step }, 2)).toBe(true);
    expect(layerShownAt({ filter: ['==', ['get', 'k'], 'label'] }, 0)).toBe(true);
  });
});

describe('fontstacks and glyphs of a style', () => {
  it('the fontstacks of the text layers shown at the zoom, from the built style', () => {
    expect(styleFontstacks(style('mappa'), 1.5)).toEqual([ERA_DEFS.mappa.fonts.names]);
    expect(styleFontstacks(style('mappa'), 3).sort()).toEqual([ERA_DEFS.mappa.fonts.names, ERA_DEFS.mappa.fonts.cities].sort());
    expect(styleFontstacks({ layers: [{ type: 'symbol', layout: { 'text-font': ['A', 'B'] } }] }, 1)).toEqual(['A,B']);
  });

  it('the glyph URLs: range 0-255 of every fontstack first, then the other ranges', () => {
    const urls = glyphUrls(style('mappa'), 3);
    const stacks = styleFontstacks(style('mappa'), 3);
    expect(urls.length).toBe(stacks.length * GLYPH_RANGES.length);
    expect(urls.slice(0, stacks.length)).toEqual(stacks.map((s) => `http://host/fonts/${s}/0-255.pbf`));
    expect(new Set(urls).size).toBe(urls.length);
    expect(GLYPH_RANGES[0]).toBe('0-255');
  });

  it('a style without glyphs has no glyph URLs', () => {
    expect(glyphUrls({ layers: [{ type: 'symbol', layout: { 'text-font': ['A'] } }] }, 1)).toEqual([]);
  });
});

describe('data files of a style', () => {
  it('the URLs of its GeoJSON sources that load a file', () => {
    const urls = styleDataUrls(style('blaeu'));
    expect(urls.length).toBe(1);
    expect(urls[0]).toMatch(/old-water.*\.json$/);
    expect(styleDataUrls(style('today'))).toEqual([]);
  });
});

describe('web fonts of an era', () => {
  const rules = [
    { selectorText: '#cartouche', style: { fontFamily: 'var(--display)', fontWeight: '600', fontStyle: 'italic' } },
    { selectorText: 'body[data-era="mappa"] #cartouche', style: { fontFamily: '"UnifrakturMaguntia", serif', fontWeight: '400', fontStyle: 'normal' } },
    { selectorText: 'body[data-era="mappa"] #cartouche::first-letter', style: { fontFamily: '', fontWeight: '', fontStyle: '' } },
    { selectorText: "body[data-era='imperial'] #cartouche", style: { fontFamily: 'var(--display)', fontWeight: '600', fontStyle: '' } },
    { selectorText: 'body[data-era="blaeu"] #cartouche', style: { fontFamily: '', fontWeight: '', fontStyle: 'normal' } },
  ];
  const vars = { '--display': "'Cormorant Garamond', Georgia, serif" };

  it('the font of each era rule with a family, with its weight and style', () => {
    expect(eraFontFaces('mappa', rules, (v) => vars[v])).toEqual(['normal 400 16px "UnifrakturMaguntia"']);
    expect(eraFontFaces('imperial', rules, (v) => vars[v])).toEqual(['normal 600 16px "Cormorant Garamond"']);
    expect(eraFontFaces('blaeu', rules, (v) => vars[v])).toEqual([]);
    expect(eraFontFaces('today', rules, (v) => vars[v])).toEqual([]);
  });

  it('reads the rules of the style sheets, also inside media rules and with an empty nested list, and skips a sheet it may not read', () => {
    const inner = { selectorText: 'a', style: {} };
    const sheets = [
      // why: a style rule has cssRules too (CSS nesting): an empty list
      { cssRules: [{ selectorText: 'b', style: {}, cssRules: [] }, { cssRules: [inner] }] },
      { get cssRules() { throw new Error('cross-origin'); } },
    ];
    expect(cssRules(sheets).map((r) => r.selectorText)).toEqual(['b', 'a']);
  });
});
