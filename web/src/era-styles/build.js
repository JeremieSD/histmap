// Era style builder (era-styles spec 2.2): one MapLibre style from a small era definition.
// Layer order, bottom to top: background, sea, fills, rivers, borders-start, borders-end,
// country-names, city-labels, drawings; the markers go on top (items-layer.js). The drawings are
// above the names so that they are placed first; the names move aside (text-variable-anchor).
import { OPENMAPTILES } from '../earth-style.js';
import { SKY } from '../tokens.js';

const OMT = 'openmaptiles';
const EMPTY = { type: 'FeatureCollection', features: [] };
const cityName = ['coalesce', ['get', 'name:en'], ['get', 'name']];
const isKind = (k) => ['==', ['get', 'k'], k];

/** Border line width: minor lines (`p == 1`) are 0.7 times as wide. */
const borderWidth = (w) => ['case', ['==', ['get', 'p'], 1], w * 0.7, w];
/** Border line opacity: minor lines (`p == 1`) are faint. */
const BORDER_OPACITY = ['case', ['==', ['get', 'p'], 1], 0.45, 1];

/** Country name size by the total area (km²) of the name: 10 px for small states, 18 px for empires. */
const NAME_SIZE = ['interpolate', ['linear'], ['get', 'area'], 0, 10, 50000, 11, 500000, 14, 5000000, 18];

/** Drawing ranks by zoom (era-styles spec 5.3): rank 1 from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4. */
const DRAWING_RANKS = ['step', ['zoom'], ['<=', ['get', 'rank'], 1], 2, ['<=', ['get', 'rank'], 2], 4, true];
/** Drawing size: a 64-unit motif is about 32 px at zoom 0, 44 px at zoom 1 and 64 px from zoom 4, times its `scale`. */
const scaled = (k) => ['*', k, ['get', 'scale']];
const DRAWING_SIZE = ['interpolate', ['linear'], ['zoom'], 0, scaled(0.5), 1, scaled(0.68), 4, scaled(1)];
/** Country names move aside when a drawing (placed first) takes their place. */
const NAME_ANCHORS = ['center', 'top', 'bottom', 'left', 'right'];

/**
 * The MapLibre style for one era definition (see `<era>.js`); `ctx.glyphs` is the glyphs URL.
 * Extra layers go just above `rivers`; a layer with `above: '<id>'` goes just above that layer.
 */
export function buildEraStyle(def, ctx) {
  const p = def.palette;
  const ribbon = def.namesStyle === 'ribbon';
  // A ribbon image behind each name (icon-text-fit) replaces the wide halo of a plain ribbon. The
  // ribbon names are a little smaller and lie on the globe, so that none hangs out past the edge.
  const ribbonImage = ribbon && Boolean(def.nameImage);
  const ribbonLayout = ribbonImage ? {
    'icon-image': def.nameImage,
    'icon-text-fit': 'both',
    'icon-text-fit-padding': [0, 2, 0, 2],
    'icon-pitch-alignment': 'map',
    'text-pitch-alignment': 'map',
  } : {};
  const base = [
    { id: 'background', type: 'background', paint: { 'background-color': p.land } },
    {
      // fill-outline draws the coasts; edges clipped at tile borders lie in the tile buffer, so no seams.
      id: 'sea', type: 'fill', source: OMT, 'source-layer': 'water',
      paint: {
        'fill-color': p.sea,
        'fill-outline-color': p.coast,
        ...(def.seaPattern ? { 'fill-pattern': def.seaPattern } : {}),
      },
    },
    ...(p.fills ? [{
      id: 'fills', type: 'fill', source: 'borders-end',
      filter: ['all', isKind('area'), ['!=', ['get', 'c'], null]],
      paint: { 'fill-color': ['to-color', ['at', ['get', 'c'], ['literal', p.fills]]], 'fill-opacity': 0.35 },
    }] : []),
    {
      id: 'rivers', type: 'line', source: OMT, 'source-layer': 'waterway', minzoom: 4,
      paint: { 'line-color': p.river, 'line-width': 0.8 },
    },
    {
      id: 'borders-start', type: 'line', source: 'borders-start', filter: isKind('line'),
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': p.border, 'line-width': borderWidth(def.borderWidth),
        'line-opacity': BORDER_OPACITY, 'line-dasharray': [3, 2],
      },
    },
    {
      id: 'borders-end', type: 'line', source: 'borders-end', filter: isKind('line'),
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': p.border, 'line-width': borderWidth(def.borderWidth + 0.5), 'line-opacity': BORDER_OPACITY },
    },
    {
      id: 'country-names', type: 'symbol', source: 'borders-end', filter: isKind('label'),
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [def.fonts.names],
        'text-size': ribbonImage ? ['*', 0.85, NAME_SIZE] : NAME_SIZE,
        'text-transform': def.nameCase === 'upper' ? 'uppercase' : 'none',
        'text-letter-spacing': def.nameCase === 'upper' ? 0.12 : 0.02,
        'text-max-width': 8,
        'text-variable-anchor': NAME_ANCHORS,
        'text-radial-offset': 0.6,
        ...ribbonLayout,
      },
      paint: {
        'text-color': p.label,
        'text-halo-color': p.labelHalo,
        // A ribbon is a wide hard halo in the ribbon colour; a plain name gets a soft paper halo.
        'text-halo-width': ribbonImage ? 0 : ribbon ? 3 : 1.2,
        'text-halo-blur': ribbon ? 0 : 0.5,
      },
    },
    {
      id: 'city-labels', type: 'symbol', source: OMT, 'source-layer': 'place', minzoom: 6,
      filter: ['==', ['get', 'class'], 'city'],
      layout: { 'text-field': cityName, 'text-font': [def.fonts.cities], 'text-size': 10 },
      paint: { 'text-color': p.ink, 'text-halo-color': p.land, 'text-halo-width': 1 },
    },
    {
      id: 'drawings', type: 'symbol', source: 'drawings', filter: DRAWING_RANKS,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-size': DRAWING_SIZE,
        'icon-allow-overlap': false,
        'symbol-sort-key': ['get', 'sort'],
        // Drawn on the globe surface, so that drawings near the horizon stay on the globe.
        'icon-pitch-alignment': 'map',
        'icon-rotation-alignment': 'map',
      },
    },
  ];
  const layers = insertExtras(base, def.extraLayers?.(ctx) ?? []);
  return {
    version: 8,
    glyphs: ctx.glyphs,
    projection: { type: 'globe' },
    sky: SKY,
    sources: {
      [OMT]: { ...OPENMAPTILES },
      'borders-start': { type: 'geojson', data: EMPTY },
      'borders-end': { type: 'geojson', data: EMPTY },
      drawings: { type: 'geojson', data: EMPTY },
      ...(def.extraSources?.(ctx) ?? {}),
    },
    layers,
  };
}

/** `base` with each extra layer just above its `above` layer (default `rivers`), in the given order. */
function insertExtras(base, extras) {
  const anchored = extras.map(({ above = 'rivers', ...layer }) => ({ above, layer }));
  for (const { above } of anchored) {
    if (!base.some((l) => l.id === above)) throw new Error(`era style: no layer "${above}" to put an extra layer above`);
  }
  return base.flatMap((l) => [l, ...anchored.filter((x) => x.above === l.id).map((x) => x.layer)]);
}
