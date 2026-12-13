import { createPropertyExpression, latest, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { baseStyle, fallbackStyle, graticule, rasterStyle } from '../../src/basemap.js';
import { mergeGlobes } from '../../src/globes.js';
import { CIRCLE_LAYER, LABEL_LAYER, PLANET_LOOK, SELECTED_LAYER, SELECTED_SOURCE, SOURCE_ID, colorExpression, labelText, parseQids, withItems } from '../../src/items-layer.js';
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

  it('atlas kind adds the today raster archive first, and leaves the raster out if it fails', async () => {
    const atlas = { slug: 'earth', basemap: { kind: 'atlas' } };
    const asked = [];
    const ok = await baseStyle(atlas, undefined, 10000, async (url) => { asked.push(url); }, { baseHref: 'http://site.test/' });
    expect(asked).toEqual(['http://site.test/sample/terrain/ne2.pmtiles']);
    expect(ok.style.sources.ne2).toBeDefined();
    const failed = await baseStyle(atlas, undefined, 10000, async () => { throw new Error('HTTP 404'); }, { baseHref: 'http://site.test/' });
    expect(failed.usedFallback).toBe(false);
    expect(failed.style.sources.ne2).toBeUndefined();
    expect(failed.style.layers.map((l) => l.id)).not.toContain('terrain');
    expect(failed.style.layers.map((l) => l.id)).toContain('hillshade');
    // The older eras (Blaeu 1600, Mappa 1200) read the same archive.
    for (const endYear of [1600, 1200]) {
      asked.length = 0;
      await baseStyle(atlas, undefined, 10000, async (url) => { asked.push(url); }, { endYear, baseHref: 'http://site.test/' });
      expect(asked, String(endYear)).toEqual(['http://site.test/sample/terrain/ne2.pmtiles']);
    }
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
    expect(labels.minzoom).toBe(5);
  });

  it('uses low-zoom labels for PLANET_LOOK', () => {
    const s = withItems(fallbackStyle(), 'http://x/mars.pmtiles', GROUPS, ['==', ['get', 'g'], 1], PLANET_LOOK);
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.layers.find((l) => l.id === LABEL_LAYER).minzoom).toBe(2);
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

describe('quiet marker look (map first, markers second)', () => {
  const QUIET = { stroke: TOKENS.space, strokeWidth: 0.8, label: TOKENS.parchment, halo: TOKENS.space, quiet: true };
  const layer = (s, id) => s.layers.find((l) => l.id === id);
  /** Evaluates the style property `name` of `l` at `zoom` for a feature with `props`. */
  const at = (l, part, name, zoom, props = {}) => {
    const spec = latest[`${part}_${l.type}`][name];
    const e = createPropertyExpression(l[part][name], name, spec);
    if (e.result !== 'success') throw new Error(JSON.stringify(e.value));
    return e.value.evaluate({ zoom }, { type: 1, properties: props });
  };
  const quiet = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', ['get', 'g'], 1], QUIET, ['==', ['get', 'g'], 1], [7, 159]);
  const plain = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', 1, 1]);

  it('stays valid', () => {
    expect(validateStyleMin(quiet)).toEqual([]);
  });

  it('makes the markers smaller and fainter at low zoom, as now from zoom 7', () => {
    const c = layer(quiet, CIRCLE_LAYER);
    const p = layer(plain, CIRCLE_LAYER);
    for (const i of [0, 25, 50]) {
      expect(at(c, 'paint', 'circle-radius', 2, { i })).toBeCloseTo(0.6 * at(p, 'paint', 'circle-radius', 2, { i }), 1);
      expect(at(c, 'paint', 'circle-radius', 7, { i })).toBeCloseTo(at(p, 'paint', 'circle-radius', 7, { i }), 1);
      expect(at(c, 'paint', 'circle-radius', 10, { i })).toBeCloseTo(at(p, 'paint', 'circle-radius', 10, { i }), 1);
    }
    expect(at(c, 'paint', 'circle-opacity', 2)).toBeCloseTo(0.6);
    expect(at(c, 'paint', 'circle-opacity', 7)).toBe(1);
    expect(at(c, 'paint', 'circle-stroke-opacity', 2)).toBeLessThan(1);
  });

  it('shows the labels by importance: from zoom 5 i >= 150, from 6 i >= 65, from 7 all', () => {
    const l = layer(quiet, LABEL_LAYER);
    const text = (zoom, i) => String(at(l, 'layout', 'text-field', zoom, { i, qid: 1, title: 'T' }));
    expect(text(5, 150)).toBe('T');
    expect(text(5, 149)).toBe('');
    expect(text(6, 65)).toBe('T');
    expect(text(6, 64)).toBe('');
    expect(text(7, 0)).toBe('T');
    expect(String(at(l, 'layout', 'text-field', 7, { i: 0, qid: 1, title: 'T', label: 'L' }))).toBe('L');
  });

  it('gives no label to the listed items (states); their markers stay', () => {
    const l = layer(quiet, LABEL_LAYER);
    expect(String(at(l, 'layout', 'text-field', 9, { i: 50, qid: 159, title: 'Russia' }))).toBe('');
    expect(String(at(l, 'layout', 'text-field', 9, { i: 50, qid: 160, title: 'X' }))).toBe('X');
    expect(layer(quiet, CIRCLE_LAYER).filter).toEqual(['==', ['get', 'g'], 1]);
  });

  it('draws the labels smaller than the province names until zoom 7, the important ones first', () => {
    const l = layer(quiet, LABEL_LAYER);
    expect(at(l, 'layout', 'text-size', 5)).toBeLessThan(10);
    expect(at(l, 'layout', 'text-size', 7)).toBe(11);
    expect(at(l, 'layout', 'symbol-sort-key', 7, { i: 40 })).toBeLessThan(at(l, 'layout', 'symbol-sort-key', 7, { i: 10 }));
    expect(at(l, 'paint', 'text-opacity', 5)).toBeLessThan(1);
    expect(at(l, 'paint', 'text-opacity', 7)).toBe(1);
  });

  it('gives no label below zoom 7 to the low list (languages); from zoom 7 they have one', () => {
    const s2 = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', ['get', 'g'], 1], QUIET, ['==', ['get', 'g'], 1], [159], [7913]);
    expect(validateStyleMin(s2)).toEqual([]);
    const l = layer(s2, LABEL_LAYER);
    const text = (zoom, qid) => String(at(l, 'layout', 'text-field', zoom, { i: 300, qid, title: 'T' }));
    expect(text(5, 7913)).toBe('');
    expect(text(6.5, 7913)).toBe('');
    expect(text(7, 7913)).toBe('T');
    expect(text(5, 1)).toBe('T');
    expect(text(5, 159)).toBe('');
    expect(text(9, 159)).toBe('');
    expect(labelText(QUIET, [159], [7913])).toEqual(l.layout['text-field']);
    // Without a low list the expression is as before.
    expect(labelText(QUIET, [7, 159], [])).toEqual(labelText(QUIET, [7, 159]));
  });

  it('puts the labels just below the layer of `labelsBelow`; the circles stay on top', () => {
    const base = fallbackStyle();
    const below = base.layers[1].id;
    const s2 = withItems(base, 'http://x/e.pmtiles', GROUPS, ['==', 1, 1], { ...QUIET, labelsBelow: below });
    const ids = s2.layers.map((l) => l.id);
    expect(ids.indexOf(LABEL_LAYER)).toBe(ids.indexOf(below) - 1);
    expect(ids.at(-2)).toBe(CIRCLE_LAYER);
    // A missing layer puts them on top, as without the option.
    const s3 = withItems(base, 'http://x/e.pmtiles', GROUPS, ['==', 1, 1], { ...QUIET, labelsBelow: 'no-such-layer' });
    expect(s3.layers.at(-1).id).toBe(LABEL_LAYER);
  });

  it('labelText matches the label layer of the style', () => {
    expect(labelText(QUIET, [7, 159])).toEqual(layer(quiet, LABEL_LAYER).layout['text-field']);
  });

  it('leaves the plain look as it was', () => {
    const l = layer(plain, LABEL_LAYER);
    expect(l.layout['text-field']).toEqual(['coalesce', ['get', 'label'], ['get', 'title']]);
    expect(l.layout['text-size']).toBe(11);
    expect(l.layout['symbol-sort-key']).toBeUndefined();
    expect(l.paint['text-opacity']).toBeUndefined();
    expect(layer(plain, CIRCLE_LAYER).paint['circle-opacity']).toBeUndefined();
    // A list without the quiet look changes nothing either.
    const listed = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', 1, 1], undefined, undefined, [159]);
    expect(listed).toEqual(plain);
  });
});

describe('parseQids', () => {
  it('keeps the whole numbers of a list, each once; anything else gives none', () => {
    expect(parseQids([159, 7, 'Q1', 2.5, null, 159])).toEqual([159, 7]);
    expect(parseQids({ a: 1 })).toEqual([]);
    expect(parseQids(null)).toEqual([]);
  });
});
