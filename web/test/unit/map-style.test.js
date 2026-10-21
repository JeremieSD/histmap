import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { baseStyle, fallbackStyle, graticule, rasterStyle } from '../../src/basemap.js';
import { mergeGlobes } from '../../src/globes.js';
import { CIRCLE_LAYER, LABEL_LAYER, SELECTED_LAYER, SELECTED_SOURCE, SOURCE_ID, colorExpression, withItems } from '../../src/items-layer.js';
import { SKY, TOKENS } from '../../src/tokens.js';

const ENTRIES = [
  { qid: 2, slug: 'earth', name: 'Earth', count: 40, file: 'earth.pmtiles' },
  { qid: 111, slug: 'mars', name: 'Mars', count: 10, file: 'mars.pmtiles' },
];
const CONFIG = { earth: { basemap: { kind: 'style', url: 'https://example.test/style.json' } } };
const GROUPS = [
  { index: 0, id: 'settlements', name: 'Settlements', color: '#E8DFC8' },
  { index: 1, id: 'military', name: 'Battles & Military', color: '#E34234' },
];

describe('mergeGlobes', () => {
  it('keeps the order of globes.json and makes absolute URLs', () => {
    const g = mergeGlobes(ENTRIES, 'http://site.test/app/index.html', CONFIG, './sample/');
    expect(g.map((x) => x.slug)).toEqual(['earth', 'mars']);
    expect(g[0].url).toBe('http://site.test/app/sample/earth.pmtiles');
    expect(g[0].basemap).toEqual(CONFIG.earth.basemap);
    expect(g[1].basemap).toEqual({ kind: 'fallback' });
  });

  it('accepts an absolute data base', () => {
    const g = mergeGlobes(ENTRIES, 'http://site.test/', CONFIG, 'https://tiles.test/v1/');
    expect(g[1].url).toBe('https://tiles.test/v1/mars.pmtiles');
  });

  it('always has Earth, even without data', () => {
    const g = mergeGlobes([], 'http://site.test/', CONFIG, './sample/');
    expect(g).toEqual([{ slug: 'earth', name: 'Earth', qid: 2, count: 0, url: null, basemap: CONFIG.earth.basemap }]);
  });

  it('style url "none" means fallback', () => {
    const g = mergeGlobes(ENTRIES, 'http://site.test/', { earth: { basemap: { kind: 'style', url: 'none' } } }, './');
    expect(g[0].basemap).toEqual({ kind: 'fallback' });
  });
});

describe('fallback base map', () => {
  it('is a valid globe style', () => {
    const s = fallbackStyle();
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.projection).toEqual({ type: 'globe' });
  });

  it('has meridians and parallels', () => {
    const g = graticule(30);
    const lines = g.features.map((f) => f.geometry.coordinates);
    expect(lines.length).toBe(12 + 5); // meridians -180..150, parallels -60..60
    expect(lines.every((c) => c.length >= 2)).toBe(true);
  });
});

describe('baseStyle', () => {
  const earth = { slug: 'earth', basemap: { kind: 'style', url: 'https://example.test/style.json' } };

  it('loads a configured style and sets the globe projection', async () => {
    const fetchOk = async () => ({ ok: true, json: async () => ({ version: 8, sources: {}, layers: [] }) });
    const r = await baseStyle(earth, fetchOk);
    expect(r.usedFallback).toBe(false);
    expect(r.style.projection).toEqual({ type: 'globe' });
  });

  it('uses the fallback when the style fails', async () => {
    const fetch404 = async () => ({ ok: false, status: 404, json: async () => ({}) });
    const fetchThrows = async () => { throw new Error('offline'); };
    expect((await baseStyle(earth, fetch404)).usedFallback).toBe(true);
    expect((await baseStyle(earth, fetchThrows)).usedFallback).toBe(true);
    const r = await baseStyle({ slug: 'mars', basemap: { kind: 'fallback' } }, fetchThrows);
    expect(r.usedFallback).toBe(false);
    expect(r.style.layers[0].id).toBe('background');
  });
});

describe('withItems', () => {
  it('adds the source and two layers with the filter, and stays valid', () => {
    const filter = ['in', ['get', 'g'], ['literal', [0, 1]]];
    const base = fallbackStyle();
    const s = withItems(base, 'http://site.test/sample/earth.pmtiles', GROUPS, filter);
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources[SOURCE_ID]).toEqual({ type: 'vector', url: 'pmtiles://http://site.test/sample/earth.pmtiles' });
    const ids = s.layers.map((l) => l.id);
    expect(ids).toContain(CIRCLE_LAYER);
    expect(ids.at(-1)).toBe(LABEL_LAYER);
    expect(s.layers.find((l) => l.id === CIRCLE_LAYER).filter).toEqual(filter);
    expect(s.layers.at(-1).filter).toEqual(filter);
    expect(base.sources[SOURCE_ID]).toBeUndefined(); // input not changed
  });

  it('gives the label layer its own filter when one is given', () => {
    const filter = ['==', ['get', 'g'], 0];
    const labels = ['all', filter, ['!=', ['get', 'qid'], 406]];
    const s = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, filter, undefined, labels);
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.layers.find((l) => l.id === CIRCLE_LAYER).filter).toEqual(filter);
    expect(s.layers.find((l) => l.id === LABEL_LAYER).filter).toEqual(labels);
  });

  it('colours by group index', () => {
    expect(colorExpression(GROUPS)).toEqual(['match', ['get', 'g'], 0, '#E8DFC8', 1, '#E34234', '#888888']);
  });
});

describe('baseStyle timeout', () => {
  it('gives up on a hanging style request', async () => {
    const earth = { slug: 'earth', basemap: { kind: 'style', url: 'https://example.test/style.json' } };
    const hanging = (url, options) => new Promise((_, reject) => {
      options?.signal?.addEventListener('abort', () => reject(options.signal.reason));
    });
    const r = await baseStyle(earth, hanging, 20);
    expect(r.usedFallback).toBe(true);
  }, 1000);
});

describe('raster base maps', () => {
  const moon = { slug: 'moon', basemap: { kind: 'raster', url: 'http://site.test/b/moon.pmtiles', attribution: 'Moon: X' } };

  it('rasterStyle is valid and uses the pmtiles protocol', () => {
    const s = rasterStyle('http://site.test/b/moon.pmtiles', 'Moon: X');
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources.basemap).toMatchObject({ type: 'raster', url: 'pmtiles://http://site.test/b/moon.pmtiles', tileSize: 256, attribution: 'Moon: X' });
    expect(s.layers.map((l) => l.id)).toEqual(['background', 'basemap', 'tint']);
    expect(s.sky).toEqual(SKY);
  });

  it('baseStyle checks the archive and uses it', async () => {
    const asked = [];
    const r = await baseStyle(moon, undefined, 10000, async (url) => { asked.push(url); });
    expect(asked).toEqual(['http://site.test/b/moon.pmtiles']);
    expect(r.usedFallback).toBe(false);
    expect(r.style.sources.basemap.type).toBe('raster');
  });

  it('raster base map falls back when its archive fails', async () => {
    const r = await baseStyle(moon, undefined, 10000, async () => { throw new Error('404'); });
    expect(r.usedFallback).toBe(true);
    expect(r.style.layers.map((l) => l.id)).toContain('graticule');
  });

  it('atlas kind needs no network', async () => {
    const r = await baseStyle({ slug: 'earth', basemap: { kind: 'atlas' } }, async () => { throw new Error('no fetch'); });
    expect(r.usedFallback).toBe(false);
    expect(r.style.sources.openmaptiles).toBeDefined();
  });

  it('atlas kind gets the era style of the end year with local glyphs', async () => {
    const atlas = { slug: 'earth', basemap: { kind: 'atlas' } };
    const r = await baseStyle(atlas, undefined, 10000, undefined, { endYear: 1600, baseHref: 'http://site.test/app/' });
    expect(r.style.glyphs).toBe('http://site.test/app/fonts/{fontstack}/{range}.pbf');
    expect(r.style.layers.find((l) => l.id === 'background').paint['background-color']).toBe('#f3e9d2'); // Blaeu paper
    expect(r.style.sources['borders-end']).toBeDefined();
    const today = await baseStyle(atlas, undefined, 10000, undefined, { baseHref: 'http://site.test/' });
    expect(today.style.layers.map((l) => l.id)).toContain('hillshade'); // the "Today" era by default
    expect(today.style.sources.ne2.url).toBe('pmtiles://http://site.test/sample/terrain/ne2.pmtiles');
  });

  it('every base style has the sky', async () => {
    expect(fallbackStyle().sky).toEqual(SKY);
  });
});

describe('mergeGlobes with raster base maps', () => {
  it('resolves raster URLs against the base map base', () => {
    const cfg = { mars: { basemap: { kind: 'raster', file: 'mars.pmtiles', attribution: 'Mars: X' } } };
    const g = mergeGlobes(ENTRIES, 'http://site.test/app/', cfg, './sample/', './sample/basemaps/');
    expect(g[1].basemap).toEqual({ kind: 'raster', file: 'mars.pmtiles', attribution: 'Mars: X', url: 'http://site.test/app/sample/basemaps/mars.pmtiles' });
  });
});

describe('marker look', () => {
  it('uses the tokens and the italic label font', () => {
    const s = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', 1, 1]);
    const circles = s.layers.find((l) => l.id === CIRCLE_LAYER);
    const labels = s.layers.at(-1);
    expect(circles.paint['circle-stroke-color']).toBe(TOKENS.space);
    expect(circles.paint['circle-stroke-width']).toBe(0.8);
    expect(labels.paint['text-color']).toBe(TOKENS.parchment);
    expect(labels.paint['text-halo-color']).toBe(TOKENS.space);
    expect(labels.layout['text-font']).toEqual(['Noto Sans Italic']);
  });
});

describe('marker size', () => {
  it('is smaller at middle zoom levels', () => {
    const s = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', 1, 1]);
    expect(s.layers.find((l) => l.id === CIRCLE_LAYER).paint['circle-radius']).toEqual([
      'interpolate', ['linear'], ['zoom'],
      0, ['interpolate', ['linear'], ['get', 'i'], 0, 1.2, 50, 3],
      6, ['interpolate', ['linear'], ['get', 'i'], 0, 2.5, 50, 5],
      12, ['interpolate', ['linear'], ['get', 'i'], 0, 4, 50, 9],
    ]);
  });
});

describe('selection ring', () => {
  it('has an empty selection source and a ring layer between circles and labels', () => {
    const s = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', ['get', 'g'], 1]);
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources[SELECTED_SOURCE]).toEqual({ type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    expect(s.layers.slice(-3).map((l) => l.id)).toEqual([CIRCLE_LAYER, SELECTED_LAYER, LABEL_LAYER]);
    expect(s.layers.at(-2).paint['circle-stroke-color']).toBe(TOKENS.gilt);
  });
});
