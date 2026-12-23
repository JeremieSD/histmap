import { readFileSync } from 'node:fs';
import { featureFilter, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { rhumbLines } from '../../src/era-styles/blaeu.js';
import { BORDER_LAYERS, EMPTY_TILES, OLD_WATER_NOW, YEAR, buildEraStyle } from '../../src/era-styles/build.js';
import { identityPaint } from '../../src/era-styles/identity.js';
import { countryColourExpr, countryNameExpr } from '../../src/era-styles/countries.js';
import { ERA_DEFS, eraArchiveFor, eraHasAreas, eraStyleFor } from '../../src/era-styles/index.js';
import { CABLES, RAILWAYS, lineFeatures } from '../../src/era-styles/imperial-lines.js';
import { graticule } from '../../src/era-styles/lines.js';
import { ERAS } from '../../src/eras.js';
import { PROVINCE_FROM, PROVINCE_LETTERINGS, PROVINCE_SIZE } from '../../src/provinces.js';
import { RELIEF_TILES } from '../../src/relief.js';
import { CIRCLE_LAYER, DARK_LOOK, LABEL_LAYER, SELECTED_LAYER, withItems } from '../../src/items-layer.js';
import { TOKENS } from '../../src/tokens.js';

const CTX = { glyphs: 'http://x/fonts/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' };
const ORDER = ['background', 'sea', 'fills', 'rivers', 'borders-start', 'borders-end', 'country-names', 'drawings', 'city-labels'];
const FONTSTACKS = [
  'EB Garamond Regular',
  'EB Garamond Italic',
  'Cormorant Garamond SemiBold',
  'Cinzel Regular',
  'UnifrakturMaguntia Regular',
  'Oswald SemiBold',
  'Noto Sans Italic',
];
const GROUPS = [{ index: 0, id: 'settlements', name: 'Settlements', color: '#E8DFC8' }];
const DEFS = Object.values(ERA_DEFS);

/** True when `expr` (any nested array) contains a `class == 'country'` test. */
const filtersCountry = (expr) => Array.isArray(expr)
  && ((expr[0] === '==' && JSON.stringify(expr).includes('"country"')) || expr.some(filtersCountry));

describe('era style definitions', () => {
  it('has one definition per era', () => {
    expect(Object.keys(ERA_DEFS).sort()).toEqual(ERAS.map((e) => e.id).sort());
    for (const [id, def] of Object.entries(ERA_DEFS)) expect(def.id).toBe(id);
  });

  it('eraStyleFor picks the style of the year', () => {
    expect(eraStyleFor(1783, CTX)).toEqual(buildEraStyle(ERA_DEFS.blaeu, CTX));
    expect(eraStyleFor(-500, CTX)).toEqual(buildEraStyle(ERA_DEFS.ptolemaic, CTX));
    expect(eraStyleFor(2026, CTX)).toEqual(buildEraStyle(ERA_DEFS.today, CTX));
  });
});

describe.each(DEFS.map((d) => [d.id, d]))('%s style', (id, def) => {
  const s = buildEraStyle(def, CTX);
  const ids = s.layers.map((l) => l.id);
  const hasAreas = s.layers.some((l) => l.source === 'borders-areas');

  it('is a valid style with the local glyphs', () => {
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.glyphs).toBe(CTX.glyphs);
  });

  it('has the sources and the layers in the common order', () => {
    expect(Object.keys(s.sources).sort()).toEqual(
      ['borders-end', 'borders-start', ...(hasAreas ? ['borders-areas'] : []), 'cities', 'drawings', 'openmaptiles',
        ...(def.seaCover ? ['old-water'] : []), ...Object.keys(def.extraSources?.(CTX) ?? {})].sort(),
    );
    for (const src of ['cities', 'drawings']) {
      expect(s.sources[src]).toEqual({ type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    }
    // The border sources read the pre-tiled archives (Plan K); main.js sets their tiles per snapshot.
    for (const src of ['borders-start', 'borders-end']) expect(s.sources[src]).toEqual({ type: 'vector', tiles: [EMPTY_TILES], maxzoom: 8 });
    if (hasAreas) {
      expect(s.sources['borders-areas']).toEqual({ type: 'vector', tiles: [EMPTY_TILES], maxzoom: 8 });
      if (def.palette.fills) expect(s.layers.find((l) => l.id === 'fills').source).toBe('borders-areas');
    }
    const kept = ORDER.filter((l) => (l !== 'fills' || def.palette.fills || def.fillColour) && (l !== 'drawings' || def.drawings !== false));
    const expected = def.namesFirst ? [...kept.filter((l) => l !== 'country-names'), 'country-names'] : kept;
    const found = ids.filter((l) => ORDER.includes(l));
    expect(found).toEqual(expected);
    expect(ids[0]).toBe('background');
  });

  it('has the areas source exactly when a layer uses it', () => {
    expect(Boolean(s.sources['borders-areas'])).toBe(s.layers.some((l) => l.source === 'borders-areas'));
    expect(Boolean(s.sources['borders-areas'])).toBe(['blaeu', 'imperial'].includes(id) || Boolean(def.palette.fills || def.fillColour));
    // Layers on the area features (kind "area"; the provinces' `area` property is their size, not a kind).
    for (const l of s.layers.filter((x) => JSON.stringify(x.filter ?? '').includes('"k"],"area"'))) expect(l.source).toBe('borders-areas');
  });

  it('reads each border layer from its source layer in the archives', () => {
    expect(EMPTY_TILES).toBe('histmap-empty://{z}/{x}/{y}');
    expect(BORDER_LAYERS).toEqual({ 'borders-start': 'lines', 'borders-end': 'lines', 'borders-areas': 'areas' });
    const on = s.layers.filter((l) => Object.hasOwn(BORDER_LAYERS, l.source));
    expect(on.length).toBeGreaterThanOrEqual(3);
    for (const l of on) expect(l['source-layer'], l.id).toBe(BORDER_LAYERS[l.source]);
    expect(on.map((l) => l.id)).toEqual(expect.arrayContaining(['borders-start', 'borders-end', 'country-names']));
  });

  it('shows no modern borders or country labels', () => {
    for (const l of s.layers) {
      expect(l['source-layer'], l.id).not.toBe('boundary');
      expect(filtersCountry(l.filter), l.id).toBe(false);
    }
  });

  it('uses only the local fontstacks', () => {
    const fonts = s.layers.flatMap((l) => l.layout?.['text-font'] ?? []);
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(FONTSTACKS).toContain(f);
    expect(s.layers.find((l) => l.id === 'country-names').layout['text-font']).toEqual([def.fonts.names]);
  });

  it('places the city names first, then the drawings, then the country names, which move aside', () => {
    const names = s.layers.find((l) => l.id === 'country-names');
    // The today strategy map places its large country names before the city names (namesFirst).
    if (def.namesFirst) expect(ids.at(-1)).toBe('country-names');
    else expect(ids.indexOf('drawings')).toBeGreaterThan(ids.indexOf('country-names'));
    expect(ids.indexOf('city-labels')).toBeGreaterThan(ids.indexOf('drawings'));
    expect(names.layout['text-variable-anchor']).toContain('center');
    expect(names.layout['text-variable-anchor'].length).toBeGreaterThan(1);
    expect(names.layout['text-radial-offset']).toBeGreaterThan(0);
  });

  it('shows the era city names from the cities source, by rank (rank 1 from zoom 2 to rank 4 from 6)', () => {
    const c = s.layers.find((l) => l.id === 'city-labels');
    expect(c.source).toBe('cities');
    expect(c['source-layer']).toBeUndefined();
    expect(c.minzoom).toBeUndefined();
    expect(c.filter).toEqual([
      'step', ['zoom'], false,
      2, ['<=', ['get', 'rank'], 1],
      3.5, ['<=', ['get', 'rank'], 2],
      5, ['<=', ['get', 'rank'], 3],
      6, true,
    ]);
    expect(c.layout['text-field']).toEqual(['get', 'name']);
    expect(c.layout['text-font']).toEqual([def.fonts.cities]);
    expect(c.layout['symbol-sort-key']).toEqual(['get', 'rank']);
    expect(c.layout['text-variable-anchor'].length).toBeGreaterThan(1); // a name moves aside for a marker label
    expect(c.paint['text-color']).toBe(def.palette.ink);
  });

  it('takes no city labels from the OpenFreeMap place layer', () => {
    for (const l of s.layers) expect(l['source-layer'], l.id).not.toBe('place');
  });

  it('draws the drawings by rank, without overlap, rank 2 from zoom 2 and rank 3 from zoom 4', () => {
    const d = s.layers.find((l) => l.id === 'drawings');
    if (def.drawings === false) {
      expect(d).toBeUndefined(); // the today era has no drawings (fix round 1 of Plan H task 8)
      return;
    }
    expect(d.layout['icon-image']).toEqual(['get', 'icon']);
    expect(d.layout['icon-allow-overlap']).toBe(false);
    expect(d.layout['symbol-sort-key']).toEqual(['get', 'sort']);
    expect(d.layout['icon-pitch-alignment']).toBe('map');
    expect(d.filter).toEqual(['step', ['zoom'], ['<=', ['get', 'rank'], 1], 2, ['<=', ['get', 'rank'], 2], 4, true]);
    const size = d.layout['icon-size'];
    expect(size.slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']]);
    expect(JSON.stringify(size)).toContain('["get","scale"]');
  });

  it('uses the sea pattern of the era image cache', () => {
    const sea = s.layers.find((l) => l.id === 'sea');
    if (def.seaPattern) expect(sea.paint['fill-pattern']).toBe(def.seaPattern);
    else expect(sea.paint['fill-pattern']).toBeUndefined();
  });

  it('keeps markers above the names and city labels', () => {
    const w = withItems(s, 'http://x/e.pmtiles', GROUPS, ['==', ['get', 'g'], 0], def.look);
    expect(validateStyleMin(w)).toEqual([]);
    const at = (l) => w.layers.findIndex((x) => x.id === l);
    expect(at(CIRCLE_LAYER)).toBeGreaterThan(at('country-names'));
    expect(at(CIRCLE_LAYER)).toBeGreaterThan(at('city-labels'));
    expect(at(CIRCLE_LAYER)).toBeGreaterThan(at('drawings'));
    const circles = w.layers[at(CIRCLE_LAYER)];
    expect(circles.paint['circle-stroke-color']).toBe(def.look.stroke);
    expect(circles.paint['circle-stroke-width']).toBe(def.look.strokeWidth);
    expect(w.layers[at(LABEL_LAYER)].paint['text-color']).toBe(def.look.label);
    expect(w.layers[at(LABEL_LAYER)].paint['text-halo-color']).toBe(def.look.halo);
  });
});

describe('name ribbons', () => {
  const names = (def) => buildEraStyle(def, CTX).layers.find((l) => l.id === 'country-names');

  it('puts the ribbon image behind the Pictorial names, on the globe surface', () => {
    const l = names(ERA_DEFS.pictorial);
    expect(l.layout['icon-image']).toBe(ERA_DEFS.pictorial.nameImage);
    expect(l.layout['icon-text-fit']).toBe('both');
    expect(l.layout['text-pitch-alignment']).toBe('map');
    expect(l.layout['icon-pitch-alignment']).toBe('map');
    expect(l.paint['text-halo-width']).toBe(0);
  });

  it('lays the names of every era on the globe surface, so that none hangs past the edge', () => {
    for (const def of DEFS) expect(names(def).layout['text-pitch-alignment'], def.id).toBe('map');
  });

  it('gives the names of the other eras no image', () => {
    for (const def of DEFS.filter((d) => !d.nameImage)) {
      expect(names(def).layout['icon-image'], def.id).toBeUndefined();
      expect(names(def).paint['text-halo-width'], def.id).toBeGreaterThan(0);
    }
  });
});

describe('extra layers', () => {
  const ids = (def) => buildEraStyle(def, CTX).layers.map((l) => l.id);
  const after = (list, id) => list[list.indexOf(id) + 1];

  it('go just above rivers, or above the layer they name', () => {
    expect(after(ids(ERA_DEFS.blaeu), 'rivers')).toBe('blaeu-wash');
    expect(after(ids(ERA_DEFS.imperial), 'sea-cover')).toBe('imperial-waterline-3');
    expect(after(ids(ERA_DEFS.imperial), 'old-water-coast')).toBe('imperial-cables');
    expect(after(ids(ERA_DEFS.imperial), 'fills')).toBe('hillshade');
    expect(after(ids(ERA_DEFS.mappa), 'borders-end')).toBe('mappa-border-rule');
    expect(after(ids(ERA_DEFS.mappa), 'sea-cover')).toBe('mappa-coast-band');
    expect(after(ids(ERA_DEFS.ptolemaic), 'sea-cover')).toBe('ptolemaic-coast-wash');
    expect(after(ids(ERA_DEFS.ptolemaic), 'old-water-coast')).toBe('ptolemaic-graticule');
    expect(buildEraStyle(ERA_DEFS.today, CTX).layers.some((l) => 'above' in l)).toBe(false);
  });

  it('must name a layer of the style', () => {
    const def = { ...ERA_DEFS.ptolemaic, extraLayers: () => [{ id: 'x', type: 'background', above: 'no-such-layer' }] };
    expect(() => buildEraStyle(def, CTX)).toThrow(/no-such-layer/);
  });
});

describe('marker look default', () => {
  it('is the dark Celestial atlas look', () => {
    expect(DARK_LOOK).toEqual({ stroke: TOKENS.space, strokeWidth: 0.8, label: TOKENS.parchment, halo: TOKENS.space });
  });

  it('is quiet (map first, markers second) in every era', () => {
    expect(ERA_DEFS.today.look).toEqual({ ...DARK_LOOK, quiet: true, labelsBelow: 'city-labels' });
    for (const def of DEFS) {
      expect(def.look.quiet, def.id).toBe(true);
      expect(def.look.labelsBelow, def.id).toBe('city-labels');
    }
    // The older eras keep their own marker colours.
    for (const def of DEFS.filter((d) => d.id !== 'today')) {
      for (const key of ['stroke', 'label', 'halo', 'ring']) {
        expect(def.look[key], `${def.id} ${key}`).toMatch(/^#[0-9a-f]{6}$/i);
        expect(def.look[key], `${def.id} ${key}`).not.toBe(DARK_LOOK[key]);
      }
    }
  });
});

describe('selection ring', () => {
  const ring = (look) => withItems(buildEraStyle(ERA_DEFS.blaeu, CTX), 'http://x/e.pmtiles', GROUPS, true, look)
    .layers.find((l) => l.id === SELECTED_LAYER).paint['circle-stroke-color'];

  it('takes the colour of the look, or gilt', () => {
    expect(ring(ERA_DEFS.blaeu.look)).toBe(ERA_DEFS.blaeu.look.ring);
    expect(ring(DARK_LOOK)).toBe(TOKENS.gilt);
  });
});

describe('Blaeu rhumb lines', () => {
  const rose = { subject: 'compass_rose', lon: -38, lat: 30, from: 1500, to: 1799, rank: 1 };

  it('draws 32 winds from each compass rose of the era', () => {
    const fc = rhumbLines([rose, { ...rose, lon: 80 }, { ...rose, from: 1800, to: 1900 }, { ...rose, subject: 'galleon' }]);
    expect(fc.features).toHaveLength(64);
    for (const f of fc.features.slice(0, 32)) expect(f.geometry.coordinates[0]).toEqual([-38, 30]);
    expect(fc.features.slice(0, 32).map((f) => f.properties.w).filter((w) => w === 0)).toHaveLength(8);
    expect(fc.features.slice(0, 32).map((f) => f.properties.w).filter((w) => w === 1)).toHaveLength(8);
  });

  it('keeps the bearing of each wind and stops before the poles', () => {
    const [north, , , , , , , , east] = rhumbLines([rose]).features;
    const last = (f) => f.geometry.coordinates.at(-1);
    expect(last(north)[0]).toBeCloseTo(-38, 6);
    expect(last(north)[1]).toBeGreaterThan(55);
    expect(last(east)[1]).toBeCloseTo(30, 6);
    expect(last(east)[0]).toBeGreaterThan(0);
    const far = rhumbLines([{ ...rose, lat: 70 }]).features[0];
    expect(Math.max(...far.geometry.coordinates.map((c) => c[1]))).toBeLessThan(76);
  });

  it('is a line source with line metrics for the fading gradient', () => {
    const s = buildEraStyle(ERA_DEFS.blaeu, CTX);
    expect(s.sources['blaeu-rhumbs']).toMatchObject({ type: 'geojson', lineMetrics: true });
    expect(s.layers.find((l) => l.id === 'blaeu-rhumbs').paint['line-gradient']).toBeTruthy();
  });
});

describe('graticule', () => {
  it('has a meridian and a parallel every 10 degrees, from 80 S to 80 N', () => {
    const { features } = graticule();
    const meridians = features.filter((f) => f.properties.m === 1);
    const parallels = features.filter((f) => f.properties.m === 0);
    expect(meridians).toHaveLength(36);
    expect(parallels).toHaveLength(17);
    for (const f of meridians) {
      const lats = f.geometry.coordinates.map((c) => c[1]);
      expect([Math.min(...lats), Math.max(...lats)]).toEqual([-80, 80]);
    }
    expect(parallels.map((f) => f.geometry.coordinates[0][1])).toContain(0);
  });

  it('is a source of the Ptolemaic style', () => {
    const s = buildEraStyle(ERA_DEFS.ptolemaic, CTX);
    expect(s.sources['ptolemaic-graticule'].type).toBe('geojson');
    expect(ERA_DEFS.ptolemaic.seaPattern).toBe('ptolemaic:sea');
  });
});

describe('Imperial railways and cables', () => {
  const s = buildEraStyle(ERA_DEFS.imperial, CTX);
  const layer = (id) => s.layers.find((l) => l.id === id);

  it.each([...RAILWAYS.map((r) => ['railway', ...r]), ...CABLES.map((c) => ['cable', ...c])])(
    '%s %i %s… has a year in the era and valid points',
    (kind, from, coords) => {
      expect(from).toBeGreaterThanOrEqual(kind === 'railway' ? 1825 : 1850);
      expect(from).toBeLessThanOrEqual(1899);
      expect(coords.length).toBeGreaterThanOrEqual(2);
      for (const [lon, lat] of coords) {
        expect(Math.abs(lon)).toBeLessThanOrEqual(180);
        expect(Math.abs(lat)).toBeLessThanOrEqual(85);
      }
    },
  );

  it('are line sources with the opening year', () => {
    expect(lineFeatures(RAILWAYS).features[0]).toMatchObject({ properties: { from: 1830 }, geometry: { type: 'LineString' } });
    expect(s.sources['imperial-railways'].data.features).toHaveLength(RAILWAYS.length);
    expect(s.sources['imperial-cables'].data.features).toHaveLength(CABLES.length);
  });

  it('show only the lines open in the end year (the `year` global state)', () => {
    for (const id of ['imperial-railways', 'imperial-railways-bars', 'imperial-cables']) {
      expect(JSON.stringify(layer(id).filter)).toBe(JSON.stringify(['<=', ['get', 'from'], ['to-number', ['global-state', 'year'], 0]]));
    }
  });

  it('draw the railways above the rivers and below the borders, and the cables on the sea', () => {
    const ids = s.layers.map((l) => l.id);
    expect(ids.indexOf('imperial-railways')).toBeGreaterThan(ids.indexOf('rivers'));
    expect(ids.indexOf('imperial-railways-bars')).toBe(ids.indexOf('imperial-railways') + 1);
    expect(ids.indexOf('imperial-railways-bars')).toBeLessThan(ids.indexOf('borders-start'));
    expect(ids.indexOf('imperial-cables')).toBeGreaterThan(ids.indexOf('sea-cover'));
    expect(ids.indexOf('imperial-cables')).toBeLessThan(ids.indexOf('country-names'));
    expect(ERA_DEFS.imperial.seaPattern).toBe('imperial:sea');
  });
});

describe('optional era hooks', () => {
  // The Mappa era without its strategy-map hooks: no fills, no sea cover, no terrain of its own, no provinces.
  const plain = {
    ...ERA_DEFS.mappa,
    fillColour: undefined, fillOpacity: undefined, fillFilter: undefined, seaCover: undefined,
    landLayers: undefined, extraLayers: undefined, extraSources: undefined, archive: undefined, provinces: undefined,
  };
  const layer = (s, id) => s.layers.find((l) => l.id === id);

  it('fillColour and fillOpacity give fills on all areas, with the areas source', () => {
    const s = buildEraStyle({ ...plain, fillColour: ['literal', '#ff0000'], fillOpacity: 0.5 }, CTX);
    const fills = layer(s, 'fills');
    expect(fills.source).toBe('borders-areas');
    expect(fills.filter).toEqual(['==', ['get', 'k'], 'area']);
    expect(fills.paint).toEqual({ 'fill-color': ['literal', '#ff0000'], 'fill-opacity': 0.5 });
    expect(s.sources['borders-areas']).toBeDefined();
    const ids = s.layers.map((l) => l.id);
    expect(ids.indexOf('fills')).toBeGreaterThan(ids.indexOf('sea'));
    expect(ids.indexOf('fills')).toBeLessThan(ids.indexOf('rivers'));
    expect(validateStyleMin(s)).toEqual([]);
  });

  it('nameField and nameSize replace the name text and size', () => {
    const s = buildEraStyle({ ...plain, nameField: ['get', 'x'], nameSize: 20 }, CTX);
    expect(layer(s, 'country-names').layout['text-field']).toEqual(['get', 'x']);
    expect(layer(s, 'country-names').layout['text-size']).toBe(20);
    expect(layer(buildEraStyle(plain, CTX), 'country-names').layout['text-field']).toEqual(['get', 'name']);
  });

  it('namesFirst puts the country names on top, so they are placed before the city names', () => {
    const ids = buildEraStyle({ ...plain, namesFirst: true }, CTX).layers.map((l) => l.id);
    expect(ids.slice(-2)).toEqual(['city-labels', 'country-names']);
    expect(buildEraStyle(plain, CTX).layers.at(-1).id).toBe('city-labels');
  });

  it('seaCover draws the era sea (with its pattern) again just above borders-end, ocean only', () => {
    const s = buildEraStyle({ ...plain, extraLayers: undefined, seaPattern: 'x:sea', seaCover: true }, CTX);
    const ids = s.layers.map((l) => l.id);
    // The old water and its shore lines follow it (dynamic coasts).
    expect(ids.slice(ids.indexOf('borders-end'), ids.indexOf('borders-end') + 4)).toEqual(['borders-end', 'sea-cover', 'old-water', 'old-water-coast']);
    const cover = layer(s, 'sea-cover');
    expect(cover.filter).toEqual(['==', ['get', 'class'], 'ocean']);
    expect(cover.paint).toEqual(layer(s, 'sea').paint);
    expect(cover.paint['fill-pattern']).toBe('x:sea');
    expect(buildEraStyle(plain, CTX).layers.some((l) => l.id === 'sea-cover')).toBe(false);
  });

  it('extra layers can go above sea-cover (below the old water) or above the old shore lines', () => {
    const extra = () => [
      { id: 'x1', above: 'sea-cover', type: 'background', paint: {} },
      { id: 'x2', above: 'old-water-coast', type: 'background', paint: {} },
    ];
    const ids = buildEraStyle({ ...plain, seaCover: true, extraLayers: extra }, CTX).layers.map((l) => l.id);
    expect(ids.slice(ids.indexOf('sea-cover'), ids.indexOf('sea-cover') + 5)).toEqual(['sea-cover', 'x1', 'old-water', 'old-water-coast', 'x2']);
  });

  it('seaCover adds the dated old water: in sea paint over sea-cover, its old shore just above it', () => {
    const def = { ...plain, extraLayers: undefined, seaPattern: 'x:sea', seaCover: true };
    const s = buildEraStyle(def, CTX);
    const ids = s.layers.map((l) => l.id);
    expect(ids.indexOf('old-water')).toBe(ids.indexOf('sea-cover') + 1);
    expect(ids.indexOf('old-water-coast')).toBe(ids.indexOf('old-water') + 1);
    expect(s.sources['old-water'].type).toBe('geojson');
    // An absolute URL: MapLibre loads GeoJSON in its worker, where a page-relative path does not resolve.
    expect(s.sources['old-water'].data).toMatch(/^http:\/\/x\/.*old-water.*\.json$/);
    const water = layer(s, 'old-water');
    expect(water).toMatchObject({ type: 'fill', source: 'old-water' });
    // The sea paint, without the antialiased outline (it drew the edges of overlapping areas in the water).
    expect(water.paint).toEqual({ ...layer(s, 'sea').paint, 'fill-antialias': false });
    expect(water.filter).toEqual(['all', ['==', ['get', 'k'], 'water'], OLD_WATER_NOW]);
    const coast = layer(s, 'old-water-coast');
    expect(coast).toMatchObject({ type: 'line', source: 'old-water' });
    expect(coast.paint).toEqual({ 'line-color': def.palette.coast, 'line-width': 0.8 });
    expect(coast.filter).toEqual(['all', ['==', ['get', 'k'], 'shore'], OLD_WATER_NOW]);
    expect(validateStyleMin(s)).toEqual([]);
    expect(buildEraStyle(plain, CTX).sources['old-water']).toBeUndefined();
  });

  it('the year filter is the end year of the range (global state), water from `from` up to `to`', () => {
    expect(YEAR).toEqual(['to-number', ['global-state', 'year'], 0]);
    expect(OLD_WATER_NOW).toEqual(['all', ['<=', ['coalesce', ['get', 'from'], -1000000], YEAR], ['<', YEAR, ['get', 'to']]]);
  });

  it('fillFilter replaces the filter of the fills', () => {
    const s = buildEraStyle({ ...plain, fillColour: ['get', 'fc'], fillFilter: ['has', 'fc'] }, CTX);
    expect(layer(s, 'fills').filter).toEqual(['has', 'fc']);
  });

  it('landLayers go just above the background, below the sea, and get the context', () => {
    let seen = null;
    const land = (ctx) => {
      seen = ctx;
      return [{ id: 'l1', type: 'background', paint: {} }, { id: 'l2', type: 'background', paint: {} }];
    };
    const ids = buildEraStyle({ ...plain, landLayers: land }, CTX).layers.map((l) => l.id);
    expect(ids.slice(0, 4)).toEqual(['background', 'l1', 'l2', 'sea']);
    expect(seen).toBe(CTX);
  });

  describe('provinces (the historical provinces of Plan J)', () => {
    const provinces = { font: 'Cinzel Regular', ink: '#111111', halo: '#eeeeee', fit: 'fz_test' };
    const idsOf = (def) => buildEraStyle(def, CTX).layers.map((l) => l.id);
    /** The ids from `id` on, `n` of them. */
    const from = (ids, id, n) => ids.slice(ids.indexOf(id), ids.indexOf(id) + n);

    it('puts the lines above rivers and the names just above city-labels, with or without a sea cover', () => {
      for (const seaCover of [true, undefined]) {
        const s = buildEraStyle({ ...plain, seaCover, provinces }, CTX);
        const ids = s.layers.map((l) => l.id);
        expect(from(ids, 'rivers', 4), `seaCover ${seaCover}`).toEqual(['rivers', 'historical-province-lines', 'historical-province-dots', 'borders-start']);
        // The top of the style (a third layer would show in the list): placed before the city names, the drawings and the country names.
        expect(from(ids, 'city-labels', 3), `seaCover ${seaCover}`).toEqual(['city-labels', 'historical-province-names']);
        expect(validateStyleMin(s), `seaCover ${seaCover}`).toEqual([]);
      }
    });

    it('comes after the extra layers of the era that have the same anchor', () => {
      const extra = () => [
        { id: 'x1', type: 'background', paint: {} },
        { id: 'x2', above: 'city-labels', type: 'background', paint: {} },
      ];
      const ids = idsOf({ ...plain, extraLayers: extra, provinces });
      expect(from(ids, 'rivers', 5)).toEqual(['rivers', 'x1', 'historical-province-lines', 'historical-province-dots', 'borders-start']);
      expect(from(ids, 'city-labels', 4)).toEqual(['city-labels', 'x2', 'historical-province-names']);
    });

    it('with namesFirst the country names stay on top, so they are placed before the province names', () => {
      const ids = idsOf({ ...plain, namesFirst: true, provinces });
      expect(ids.slice(-3)).toEqual(['city-labels', 'historical-province-names', 'country-names']);
    });

    it('takes the font, ink and halo of the option; capitals off and letter spacing 0.08 unless it says otherwise', () => {
      const names = (p) => buildEraStyle({ ...plain, provinces: p }, CTX).layers.find((l) => l.id === 'historical-province-names');
      const plainNames = names(provinces);
      expect(plainNames.layout['text-font']).toEqual(['Cinzel Regular']);
      expect(plainNames.layout['text-transform']).not.toBe('uppercase');
      expect(plainNames.layout['text-letter-spacing']).toBe(0.08);
      expect(plainNames.paint['text-color']).toBe('#111111');
      expect(plainNames.paint['text-halo-color']).toBe('#eeeeee');
      const spaced = names({ ...provinces, upper: true, spacing: 0.2 });
      expect(spaced.layout['text-transform']).toBe('uppercase');
      expect(spaced.layout['text-letter-spacing']).toBe(0.2);
    });

    it('shows a name from the zoom in the property `fit`, and needs that property', () => {
      const names = (p) => buildEraStyle({ ...plain, provinces: p }, CTX).layers.find((l) => l.id === 'historical-province-names');
      const filter = featureFilter(names(provinces).filter, 'layers[0].filter');
      const shown = (properties) => filter.filter({ zoom: 6 }, { type: 1, properties: { k: 'plabel', area: 50000, ...properties } });
      expect(shown({ fz_test: 6 })).toBe(true);
      expect(shown({ fz_test: 7 })).toBe(false);
      // without the property the build would write nothing that the names layer can read
      expect(() => names({ font: 'Cinzel Regular', ink: '#111111', halo: '#eeeeee' })).toThrow(/fit/);
    });

    it('adds nothing without the option', () => {
      expect(idsOf(plain).some((id) => id.startsWith('historical-province'))).toBe(false);
    });
  });
});

describe('today strategy-map style', () => {
  it('stays exactly as after Plan H (spec 5a: the today style does not change)', () => {
    // why: the fixture was captured with this context, not the file's CTX (its glyphs URL differs)
    const ctx = { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' };
    const want = JSON.parse(readFileSync(new URL('../fixtures/era-styles/today-style.json', import.meta.url), 'utf8'));
    expect(JSON.parse(JSON.stringify(eraStyleFor(2024, ctx)))).toEqual(want.ok);
    expect(JSON.parse(JSON.stringify(eraStyleFor(2024, { ...ctx, archiveFailed: true })))).toEqual(want.archiveFailed);
  });

  it('differs from the GeoJSON-era fixture (git 9a8181b) only in the border sources and source-layer keys', () => {
    // why: Plan K changes the today style only there (spec 5: a documented change of the guard fixture)
    const read = (f) => JSON.parse(readFileSync(new URL(`../fixtures/era-styles/${f}`, import.meta.url), 'utf8'));
    const [old, now] = [read('today-style-geojson.json'), read('today-style.json')];
    const borders = Object.keys(BORDER_LAYERS);
    /** The style without the border sources and without `source-layer` on the border layers. */
    const strip = (style) => ({
      ...style,
      sources: Object.fromEntries(Object.entries(style.sources).filter(([k]) => !borders.includes(k))),
      layers: style.layers.map(({ 'source-layer': sl, ...l }) => (borders.includes(l.source) ? l : { ...l, ...(sl ? { 'source-layer': sl } : {}) })),
    });
    for (const key of ['ok', 'archiveFailed']) {
      expect(strip(now[key]), key).toEqual(strip(old[key]));
      expect(Object.keys(now[key].sources).sort(), key).toEqual(Object.keys(old[key].sources).sort());
      for (const b of borders) {
        expect(old[key].sources[b].type, `${key} ${b}`).toBe('geojson');
        expect(now[key].sources[b], `${key} ${b}`).toEqual({ type: 'vector', tiles: [EMPTY_TILES], maxzoom: 8 });
      }
      // The layers keep their order and ids; only the border layers gain a source layer.
      expect(now[key].layers.map((l) => l.id)).toEqual(old[key].layers.map((l) => l.id));
      now[key].layers.forEach((l, i) => {
        if (borders.includes(l.source)) expect(l['source-layer'], l.id).toBe(BORDER_LAYERS[l.source]);
        else expect(l['source-layer'], l.id).toBe(old[key].layers[i]['source-layer']);
      });
    }
  });

  const s = buildEraStyle(ERA_DEFS.today, CTX);
  const ids = s.layers.map((l) => l.id);
  const layer = (id) => s.layers.find((l) => l.id === id);
  const land = ERA_DEFS.today.landLayers(CTX).map((l) => l.id);

  it('has the terrain raster, the relief and the areas sources', () => {
    expect(s.sources.ne2).toMatchObject({ type: 'raster', url: 'pmtiles://http://x/data/terrain/ne2.pmtiles', tileSize: 512 });
    expect(s.sources.relief).toMatchObject({ type: 'raster-dem', encoding: 'terrarium' });
    // Through the relief protocol (relief.js), which fetches the AWS Terrain Tiles.
    expect(s.sources.relief.tiles[0]).toBe('relief://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png');
    expect(s.sources['borders-areas']).toBeDefined();
    expect(validateStyleMin(s)).toEqual([]);
  });

  it('names its raster archive, and leaves the raster out when the archive failed', () => {
    expect(ERA_DEFS.today.archive(CTX)).toBe('http://x/data/terrain/ne2.pmtiles');
    const without = buildEraStyle(ERA_DEFS.today, { ...CTX, archiveFailed: true });
    expect(without.sources.ne2).toBeUndefined();
    expect(without.layers.map((l) => l.id)).not.toContain('terrain');
    expect(without.layers[0]).toMatchObject({ id: 'background', paint: { 'background-color': '#c4b98f' } }); // the land tone
    expect(validateStyleMin(without)).toEqual([]);
  });

  it('eraHasAreas: the eras whose style has the areas source', () => {
    for (const e of ERAS) {
      const year = e.until === null ? 2024 : e.until - 1;
      expect(eraHasAreas(year)).toBe('borders-areas' in eraStyleFor(year, CTX).sources);
    }
    for (const year of [100, 1200, 1650, 1880, 1938, 2024]) expect(eraHasAreas(year), String(year)).toBe(true);
  });

  it('every era names the terrain archive', () => {
    for (const def of DEFS) expect(def.archive?.(CTX), def.id).toBe('http://x/data/terrain/ne2.pmtiles');
  });

  it('orders background < land layers < sea < fills < borders < names', () => {
    expect(land).toEqual(['terrain', 'land-cover']);
    const at = (id) => ids.indexOf(id);
    expect(ids.slice(0, land.length + 1)).toEqual(['background', ...land]);
    expect(at('sea')).toBe(land.length + 1);
    expect(at('fills')).toBeGreaterThan(at('sea'));
    expect(at('borders-start')).toBeGreaterThan(at('fills'));
    expect(at('country-names')).toBeGreaterThan(at('borders-end'));
    expect(layer('terrain').source).toBe('ne2');
  });

  it('fades the raster out by zoom 7 and the hillshade in from zoom 4.5, loading no tiles where they are invisible', () => {
    const op = layer('terrain').paint['raster-opacity'];
    expect(op.slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']]);
    expect(op.slice(3)).toEqual(expect.arrayContaining([5, 1, 7, 0]));
    expect(layer('terrain').maxzoom).toBe(7);
    expect(layer('hillshade').minzoom).toBe(4.5);
    expect(layer('hillshade').paint['hillshade-exaggeration'].slice(3, 5)).toEqual([4.5, 0.15]);
    expect(layer('land-cover').minzoom).toBe(5);
  });

  it('fills every area with the country colours, partly transparent', () => {
    expect(layer('fills').paint['fill-color']).toEqual(countryColourExpr());
    const o = layer('fills').paint['fill-opacity'];
    expect(o.slice(0, 2)).toEqual(['match', ['get', 'name']]);
    expect(o.at(-1)).toBeGreaterThanOrEqual(0.45);
    expect(o.at(-1)).toBeLessThanOrEqual(0.55);
    // Near-white states are filled more (they read as white, not as pale land), near-black ones less.
    expect(o[2]).toEqual(expect.arrayContaining(['Second Republic of Austria', 'Republic of Finland']));
    expect(o[3]).toBeGreaterThan(o.at(-1));
    expect(o[4]).toContain('Papua New Guinea');
    expect(o[5]).toBeLessThan(o.at(-1));
  });

  it('puts the relief over the fills and the sea over both, so the colours stop at the coast', () => {
    const at = (id) => ids.indexOf(id);
    expect(layer('hillshade')).toMatchObject({ type: 'hillshade', source: 'relief' });
    expect(at('hillshade')).toBe(at('fills') + 1);
    // Only the sea: borders along rivers and through lakes stay visible.
    expect(layer('sea-cover')).toMatchObject({ type: 'fill', 'source-layer': 'water', filter: ['==', ['get', 'class'], 'ocean'] });
    expect(at('sea-cover')).toBeGreaterThan(at('borders-end'));
    expect(at('sea-cover')).toBeLessThan(at('country-names'));
    // The lighter shallows lie along the sea coasts only, not around lakes and rivers.
    expect(at('sea-shallows')).toBe(at('sea-cover') + 1);
    expect(layer('sea-shallows').filter).toEqual(['==', ['get', 'class'], 'ocean']);
  });

  it('writes the local country names in Cinzel capitals, 12 to 28 px by area at zoom 5, larger closer in', () => {
    const n = layer('country-names');
    expect(n.layout['text-field']).toEqual(countryNameExpr());
    expect(n.layout['text-font']).toEqual(['Cinzel Regular']);
    expect(n.layout['text-transform']).toBe('uppercase');
    expect(n.layout['text-letter-spacing']).toBeGreaterThanOrEqual(0.15);
    const size = n.layout['text-size'];
    expect(size.slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']]);
    const byArea = size[size.indexOf(5) + 1];
    const sizes = byArea.slice(3).filter((_, i) => i % 2 === 1);
    expect([Math.min(...sizes), Math.max(...sizes)]).toEqual([12, 28]);
    expect(ERA_DEFS.today.namesFirst).toBe(true);
  });

  it('shows no roads and no base-map place names', () => {
    for (const l of s.layers) expect(['transportation', 'transportation_name', 'place'], l.id).not.toContain(l['source-layer']);
  });
});

/** The older eras drawn as strategy maps (Plan I): painted terrain, relief, identity fills. */
const STRATEGY = ['ptolemaic', 'mappa', 'blaeu', 'imperial', 'pictorial'];
/** The eras that keep a border band (on the area features) over the full fill. */
const BAND = { blaeu: 'blaeu-wash', imperial: 'imperial-border-band' };
/** A year in each era. */
const ERAS_YEAR = { ptolemaic: 100, mappa: 1200, blaeu: 1650, imperial: 1880, pictorial: 1938 };
const AREA_FILL = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

describe('older eras as strategy maps', () => {
  for (const id of STRATEGY) {
    it(`${id}: terrain raster, relief, fills from the identity key ic, sea over them, decoration over the sea`, () => {
      const s = buildEraStyle(ERA_DEFS[id], CTX);
      const ids = s.layers.map((l) => l.id);
      expect(s.sources.ne2.url).toBe(`pmtiles://${CTX.dataBase}terrain/ne2.pmtiles`);
      expect(s.sources.relief.tiles).toEqual([RELIEF_TILES]);
      expect(ids.indexOf('background')).toBeLessThan(ids.indexOf('terrain'));
      expect(ids.indexOf('terrain')).toBeLessThan(ids.indexOf('sea'));
      expect(ids.indexOf('fills')).toBeLessThan(ids.indexOf('hillshade'));
      expect(ids.indexOf('borders-end')).toBeLessThan(ids.indexOf('sea-cover'));
      const fills = s.layers.find((l) => l.id === 'fills');
      expect(fills.paint['fill-color']).toEqual(identityPaint(ERA_DEFS[id]).colour);
      expect(JSON.stringify(s.layers.filter((l) => l.source === 'borders-areas'))).not.toMatch(/"(fc|fb|fo)"/);
      expect(fills.filter).toEqual(AREA_FILL);
      for (const l of s.layers.filter((x) => x['source-layer'] === 'water' && x.id !== 'sea' && x.id !== 'sea-cover')) {
        expect(ids.indexOf(l.id), l.id).toBeGreaterThan(ids.indexOf('sea-cover'));
      }
      expect(eraArchiveFor(ERAS_YEAR[id], CTX)).toBe(`${CTX.dataBase}terrain/ne2.pmtiles`);
      expect(buildEraStyle(ERA_DEFS[id], { ...CTX, archiveFailed: true }).sources.ne2).toBeUndefined();
    });

    it(`${id}: the fill opacity, the tone and the border band come from ic`, () => {
      const def = ERA_DEFS[id];
      const s = buildEraStyle(def, CTX);
      expect(s.layers.find((l) => l.id === 'fills').paint['fill-opacity']).toEqual(identityPaint(def).opacity);
      if (BAND[id]) {
        const band = s.layers.find((l) => l.id === BAND[id]);
        expect(band.paint['line-color']).toEqual(identityPaint(def).band);
        expect(band.filter).toEqual(AREA_FILL);
      }
      expect(def.palette.fills).toBeNull();
      expect(def.tone('#3f63b5')).toMatch(/^#[0-9a-f]{6}$/);
      expect(def.areaOpacity('#808080')).toBeGreaterThan(0.3);
      expect(validateStyleMin(s)).toEqual([]);
      expect(validateStyleMin(buildEraStyle(def, { ...CTX, archiveFailed: true }))).toEqual([]);
    });
  }

  it('Blaeu: near-white colours are filled more; the rhumbs and the coast lie over the sea cover', () => {
    expect(ERA_DEFS.blaeu.areaOpacity('#e0d0c8')).toBe(0.6);
    expect(ERA_DEFS.blaeu.areaOpacity('#3f63b5')).toBe(0.45);
    const ids = buildEraStyle(ERA_DEFS.blaeu, CTX).layers.map((l) => l.id);
    for (const id of ['blaeu-rhumbs', 'blaeu-coast-wash', 'blaeu-coast-ripple', 'blaeu-coast']) {
      expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('sea-cover'));
    }
  });

  it('Imperial: the graticule and the cables show over the sea cover', () => {
    const ids = buildEraStyle(ERA_DEFS.imperial, CTX).layers.map((l) => l.id);
    for (const id of ['imperial-graticule', 'imperial-cables']) expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('sea-cover'));
  });

  it('Ptolemaic: the graticule, the coast wash and the coast show over the sea cover', () => {
    const ids = buildEraStyle(ERA_DEFS.ptolemaic, CTX).layers.map((l) => l.id);
    for (const id of ['ptolemaic-graticule', 'ptolemaic-coast-wash', 'ptolemaic-coast']) {
      expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('sea-cover'));
    }
    expect(ERA_DEFS.ptolemaic.areaOpacity('#3f63b5')).toBe(0.35);
  });

  it('Mappa mundi: the gold borders and the red rule lie over the fills; the coast band over the sea cover', () => {
    const ids = buildEraStyle(ERA_DEFS.mappa, CTX).layers.map((l) => l.id);
    for (const id of ['borders-start', 'borders-end', 'mappa-border-rule']) expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('hillshade'));
    for (const id of ['mappa-coast-band', 'mappa-coast']) expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('sea-cover'));
    expect(ERA_DEFS.mappa.palette.border).toBe('#b08a2e');
    expect(ERA_DEFS.mappa.areaOpacity('#3f63b5')).toBe(0.4);
  });

  it('Pictorial: flat poster tints (no tone toward the paper), the red name ribbons stay, surf over the sea cover', () => {
    const def = ERA_DEFS.pictorial;
    expect(def.tone('#b5523f')).toBe('#b5523f');
    expect(def.areaOpacity('#b5523f')).toBe(0.6);
    // A blue that would read as sea at 0.6 keeps its colour and gets the full poster tint (France).
    expect(def.tone('#2a5db0')).toBe('#2a5db0');
    expect(def.areaOpacity('#2a5db0')).toBe(1);
    // A mid blue near the sea's own lightness stands farther from the sea at 0.6: it keeps 0.6.
    expect(def.areaOpacity('#5b8dd4')).toBe(0.6);
    expect(def.palette.sea).toBe('#5f97c2');
    const s = buildEraStyle(def, CTX);
    const names = s.layers.find((l) => l.id === 'country-names');
    expect(names.layout['icon-image']).toBe('pictorial:ribbon');
    expect(names.paint['text-color']).toBe('#fdf6e3');
    const ids = s.layers.map((l) => l.id);
    for (const id of ['pictorial-surf', 'pictorial-coast']) expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf('sea-cover'));
  });
});

describe('dynamic coasts (old water)', () => {
  // Today's coast lines of an era (its extras on the water tiles) lie below the old water, so that no
  // coast of today shows in the old water; graticules and rhumb lines cross it.
  const OVER_OLD_WATER = ['ptolemaic-graticule', 'blaeu-rhumbs', 'imperial-cables', 'imperial-graticule'];
  for (const id of STRATEGY) {
    it(`${id}: old-water over sea-cover and today's coast lines, old-water-coast just above it`, () => {
      const s = buildEraStyle(ERA_DEFS[id], CTX);
      const ids = s.layers.map((l) => l.id);
      const coastLines = s.layers.filter((l) => l['source-layer'] === 'water' && ids.indexOf(l.id) > ids.indexOf('sea-cover'));
      expect(coastLines.length, id).toBeGreaterThan(0);
      for (const l of coastLines) expect(ids.indexOf(l.id), l.id).toBeLessThan(ids.indexOf('old-water'));
      expect(ids.indexOf('old-water'), id).toBe(ids.indexOf('sea-cover') + 1 + coastLines.length);
      expect(ids.indexOf('old-water-coast'), id).toBe(ids.indexOf('old-water') + 1);
      for (const o of OVER_OLD_WATER.filter((x) => ids.includes(x))) expect(ids.indexOf(o), o).toBeGreaterThan(ids.indexOf('old-water-coast'));
      expect(s.layers.find((l) => l.id === 'old-water-coast').paint['line-color']).toBe(ERA_DEFS[id].palette.coast);
      expect(s.sources['old-water'].type).toBe('geojson');
    });
  }

  it('the today style has no old water', () => {
    const s = eraStyleFor(2024, CTX);
    expect(s.sources['old-water']).toBeUndefined();
    expect(s.layers.some((l) => l.id.startsWith('old-water'))).toBe(false);
  });
});

/** The historical provinces (Plan J): in every era but today, which has its own provinces. */
describe('historical province layers', () => {
  const WITH = ['ptolemaic', 'mappa', 'blaeu', 'imperial', 'pictorial'];
  const WITHOUT = ['today'];
  const PROVINCE_IDS = ['historical-province-lines', 'historical-province-dots', 'historical-province-names'];
  const styleOf = (era) => buildEraStyle(ERA_DEFS[era], CTX);
  const layerOf = (s, id) => s.layers.find((l) => l.id === id);
  /** The three layers of a style: lines, dots, names. */
  const threeOf = (era) => {
    const s = styleOf(era);
    return PROVINCE_IDS.map((id) => layerOf(s, id));
  };
  const ZOOM = ['interpolate', ['linear'], ['zoom']];

  it('every old era has the three province layers', () => {
    for (const era of WITH) {
      const s = styleOf(era);
      const [lines, dots, names] = threeOf(era);
      expect(s.layers.filter((l) => l.id.startsWith('historical-province')).map((l) => l.id).sort(), era).toEqual([...PROVINCE_IDS].sort());
      // The archives of the border snapshots carry the province features in their `lines` layer (Plan J).
      for (const l of [lines, dots, names]) expect(l, `${era} ${l?.id}`).toMatchObject({ source: 'borders-end', 'source-layer': 'lines' });
      expect(lines, era).toMatchObject({ type: 'line', minzoom: 3, filter: ['all', ['==', ['get', 'k'], 'pline'], ['!', ['has', 'a']]] });
      expect(dots, era).toMatchObject({ type: 'line', minzoom: 3, filter: ['all', ['==', ['get', 'k'], 'pline'], ['==', ['get', 'a'], 1]] });
      expect(names, era).toMatchObject({ type: 'symbol', minzoom: 4 });
      expect(names.filter.slice(0, 2), era).toEqual(['all', ['==', ['get', 'k'], 'plabel']]);
      expect(names.layout['text-font'], era).toEqual([ERA_DEFS[era].provinces.font]);
      expect(validateStyleMin(s), era).toEqual([]);
    }
    // The capitals: Ptolemaic only (its country names are capitals too).
    expect(threeOf('ptolemaic')[2].layout['text-transform']).toBe('uppercase');
    for (const era of WITH.slice(1)) expect(threeOf(era)[2].layout['text-transform'], era).not.toBe('uppercase');
  });

  it('the era options: the lettering of each era', () => {
    expect(ERA_DEFS.ptolemaic.provinces).toEqual({
      font: 'Cinzel Regular', ink: 'rgba(56, 37, 20, 0.98)', halo: 'rgba(238, 222, 182, 0.92)', upper: true, spacing: 0.18,
      fit: 'fz_ptolemaic',
    });
    expect(ERA_DEFS.mappa.provinces).toEqual({
      font: 'EB Garamond Italic', ink: 'rgba(34, 22, 14, 0.95)', halo: 'rgba(242, 230, 204, 0.92)', upper: false, spacing: 0.06,
      fit: 'fz_mappa',
    });
    // The later eras have the lettering of the Mappa era in their own ink: the build measures the names in it.
    for (const era of ['blaeu', 'imperial', 'pictorial']) {
      const { ink, halo, ...lettering } = ERA_DEFS[era].provinces;
      expect(lettering, era).toEqual(PROVINCE_LETTERINGS.mappa);
      expect([ink, halo], era).not.toContain(undefined);
    }
    // The fonts are fontstacks that the era draws already (no new glyph files).
    expect(ERA_DEFS.ptolemaic.provinces.font).toBe(ERA_DEFS.ptolemaic.fonts.names);
    expect(ERA_DEFS.mappa.provinces.font).toBe(ERA_DEFS.mappa.fonts.cities);
  });

  it.each(WITH)('%s: solid lines where a source gives the line, faint and thin, from zoom 3', (era) => {
    const [lines] = threeOf(era);
    expect(lines.paint['line-color']).toBe(ERA_DEFS[era].provinces.ink);
    expect(lines.paint['line-width']).toEqual([...ZOOM, 3, 0.6, 6, 1.1]);
    expect(lines.paint['line-opacity']).toEqual([...ZOOM, 3, 0.5, 5, 0.85]);
    expect(lines.paint['line-dasharray']).toBeUndefined();
    expect(lines.layout['line-cap']).not.toBe('round');
  });

  it.each(WITH)('%s: computed lines are round dots (zero-length dashes with round caps), from zoom 3', (era) => {
    const [lines, dots] = threeOf(era);
    expect(dots.layout['line-cap']).toBe('round');
    expect(dots.paint['line-dasharray']).toEqual([0, 2.5]);
    expect(dots.paint['line-color']).toBe(ERA_DEFS[era].provinces.ink);
    expect(dots.paint['line-width']).toEqual([...ZOOM, 3, 1.3, 6, 1.8]);
    expect(dots.paint['line-opacity']).toEqual(lines.paint['line-opacity']);
  });

  it.each(WITH)('%s: the names go by area as the today provinces (size, the zoom they start at), the largest first', (era) => {
    const [, , names] = threeOf(era);
    const { provinces } = ERA_DEFS[era];
    expect(names.layout['text-field']).toEqual(['get', 'name']);
    expect(names.layout['text-size']).toEqual(PROVINCE_SIZE);
    expect(names.layout['symbol-sort-key']).toEqual(['-', ['get', 'area']]);
    expect(names.layout['text-letter-spacing']).toBe(provinces.spacing);
    expect(names.layout['text-max-width']).toBe(7);
    expect(names.layout['text-padding']).toBe(4);
    // The names lie on the globe, so that none hangs out in space past the edge.
    expect(names.layout['text-pitch-alignment']).toBe('map');
    expect(names.paint).toEqual({
      'text-color': provinces.ink, 'text-halo-color': provinces.halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.5,
    });
    // The today era draws its provinces with the same size; its show rule is by area alone (PROVINCE_FROM).
    const today = layerOf(styleOf('today'), 'province-names');
    expect(names.layout['text-size']).toEqual(today.layout['text-size']);
    expect(today.filter).toEqual(PROVINCE_FROM);
  });

  it.each(WITH)('%s: a name shows from the first zoom with room in its lettering; at zoom 4 only a large province', (era) => {
    const [, , names] = threeOf(era);
    // The layer starts at the first step of its filter, so a name with room at zoom 4 shows there.
    expect(names.minzoom).toBeLessThanOrEqual(4);
    const filter = featureFilter(names.filter, 'layers[0].filter');
    const ZOOMS = [4, 4.5, 5, 6, 6.9, 7, 8, 12];
    const shownAt = (properties, type = 1) => ZOOMS.filter((zoom) => filter.filter({ zoom }, { type, properties }));
    // the zoom of the lettering of this era (the build writes one for each lettering)
    const name = (fz, area) => ({ k: 'plabel', name: 'Asia', area, [ERA_DEFS[era].provinces.fit]: fz });
    expect(shownAt(name(4, 40000))).toEqual(ZOOMS);
    // the 40,000 km² rule of the today provinces holds at zoom 4
    expect(shownAt(name(4, 39999))).toEqual([5, 6, 6.9, 7, 8, 12]);
    expect(shownAt(name(5, 500000))).toEqual([5, 6, 6.9, 7, 8, 12]);
    expect(shownAt(name(6, 500000))).toEqual([6, 6.9, 7, 8, 12]);
    expect(shownAt(name(7, 3000))).toEqual([7, 8, 12]);
    expect(shownAt(name(8, 3000))).toEqual([8, 12]);
    // 99: no room up to zoom 8, so never (the tiles end at zoom 8 and are only scaled above it)
    expect(shownAt(name(99, 500000))).toEqual([]);
    // a province line is not a name
    expect(shownAt({ k: 'pline', [ERA_DEFS[era].provinces.fit]: 4, area: 500000 }, 2)).toEqual([]);
  });

  it('today has none', () => {
    for (const era of WITHOUT) {
      const s = styleOf(era);
      expect(ERA_DEFS[era].provinces, era).toBeUndefined();
      expect(s.layers.filter((l) => l.id.startsWith('historical-province')).map((l) => l.id), era).toEqual([]);
      expect(JSON.stringify(s.layers), era).not.toMatch(/pline|plabel/);
    }
  });

  it('province lines lie above the relief and below borders-start', () => {
    for (const era of WITH) {
      const ids = styleOf(era).layers.map((l) => l.id);
      const at = (id) => ids.indexOf(id);
      expect(at('historical-province-lines'), era).toBeGreaterThan(at('hillshade'));
      // Just below borders-start (the default anchor of an extra layer is rivers), the solid lines first: the dots over them.
      expect(ids.slice(at('rivers'), at('borders-start') + 1).filter((id) => !id.startsWith(`${era}-`)), era).toEqual(['rivers', 'historical-province-lines', 'historical-province-dots', 'borders-start']);
      expect(ids[at('borders-start') - 1], era).toBe('historical-province-dots');
      // The sea cover and the old water hide the lines that run on past the coast.
      expect(at('historical-province-dots'), era).toBeLessThan(at('sea-cover'));
    }
  });

  it('names layer right above city-labels, so that it is placed first', () => {
    for (const era of WITH) {
      const def = ERA_DEFS[era];
      const s = styleOf(era);
      const ids = s.layers.map((l) => l.id);
      const at = (id) => ids.indexOf(id);
      // Higher layers are placed first: the province names, then the city names, the drawings and the country names,
      // which move aside or drop. The top of the style, over the sea cover, the old water and the graticule.
      expect(at('historical-province-names'), era).toBe(at('city-labels') + 1);
      expect(ids.at(-1), era).toBe('historical-province-names');
      expect(at('historical-province-names'), era).toBeGreaterThan(at('country-names'));
      expect(at('historical-province-names'), era).toBeGreaterThan(at('drawings'));
      // The line layers keep their place: above the relief, below borders-start.
      expect(ids.slice(at('rivers'), at('borders-start') + 1).filter((id) => !id.startsWith(`${era}-`)), era).toEqual(['rivers', 'historical-province-lines', 'historical-province-dots', 'borders-start']);
      expect(ids[at('borders-start') - 1], era).toBe('historical-province-dots');
      expect(at('historical-province-lines'), era).toBeGreaterThan(at('hillshade'));
      // The marker labels go below city-labels, so they are placed after the province names; the circles stay on top.
      const w = withItems(s, 'http://x/e.pmtiles', GROUPS, ['==', ['get', 'g'], 0], def.look);
      const order = w.layers.map((l) => l.id);
      expect(order.indexOf(LABEL_LAYER), era).toBeLessThan(order.indexOf('city-labels'));
      expect(order.indexOf(CIRCLE_LAYER), era).toBeGreaterThan(order.indexOf('historical-province-names'));
    }
  });
});
