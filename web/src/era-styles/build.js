// Era style builder (era-styles spec 2.2): one MapLibre style from a small era definition.
// Layer order, bottom to top: background, sea, fills, rivers, borders-start, borders-end,
// country-names, drawings, city-labels; the markers go on top (items-layer.js). Higher layers are
// placed first: the city names, then the drawings, then the country names, which move aside
// (text-variable-anchor). The province names of an era with `provinces` (Plan J) go above the city
// names, so they are placed first and the other names give way.
import { ALL_CITY_RANKS_ZOOM } from '../cities.js';
import { OPENMAPTILES } from '../earth-style.js';
import { PROVINCE_FIT_ZOOMS, PROVINCE_LARGE, PROVINCE_NAME_MAX_WIDTH, PROVINCE_SIZE } from '../provinces.js';
import { SKY } from '../tokens.js';
import OLD_WATER_URL from './old-water.json?url';

const OMT = 'openmaptiles';
const EMPTY = { type: 'FeatureCollection', features: [] };
const isKind = (k) => ['==', ['get', 'k'], k];

/** Tiles of an empty border source (main.js answers this protocol with no data): a source shows no
 *  snapshot until main.js sets the tiles of a snapshot archive. */
export const EMPTY_TILES = 'histmap-empty://{z}/{x}/{y}';
/** The border sources and the source layer of the archives (Plan K) each one reads. */
export const BORDER_LAYERS = { 'borders-start': 'lines', 'borders-end': 'lines', 'borders-areas': 'areas' };
/** A border source on `tiles` (default: empty): pre-tiled to zoom 8 (as the GeoJSON sources were), overzoomed above. */
export const borderSource = (tiles = EMPTY_TILES) => ({ type: 'vector', tiles: [tiles], maxzoom: 8 });

/** The end year of the range (main.js sets the `year` global state); 0 before it is set. */
export const YEAR = ['to-number', ['global-state', 'year'], 0];
/**
 * An old-water feature (old-water.json, spec 5a "Dynamic coasts") is shown for years `from <= year < to`;
 * `from` null = from the start of the map.
 */
export const OLD_WATER_NOW = ['all', ['<=', ['coalesce', ['get', 'from'], -1000000], YEAR], ['<', YEAR, ['get', 'to']]];

/** Border line width: minor lines (`p == 1`) are 0.7 times as wide. */
const borderWidth = (w) => ['case', ['==', ['get', 'p'], 1], w * 0.7, w];
/** Border line opacity: minor lines (`p == 1`) are faint. */
const BORDER_OPACITY = ['case', ['==', ['get', 'p'], 1], 0.45, 1];
/** Opacity of the province lines and dots (`provinceLayers`): light, and stronger as the map zooms in.
 *  why: 0.5 to 0.85, not 0.35 to 0.6: on the faded state fill the lines of 0.6 were hard to see (Task 5 screenshots) */
const PROVINCE_LINE_OPACITY = ['interpolate', ['linear'], ['zoom'], 3, 0.5, 5, 0.85];
/**
 * The province names by zoom (Plan J, the room rule of the design spec, section 6.7): a name shows from the zoom in
 * its property `fit` (the lettering's, see PROVINCE_LETTERINGS), which the province build gives it: the first zoom of
 * PROVINCE_FIT_ZOOMS at which its text box in that lettering has room (at most 5 % on the land of another area). At
 * the first of them only the large provinces, as the today provinces at zoom 4. A filter sees the zoom of its tile,
 * so a step holds from its zoom to the next one.
 */
const provinceFits = (fit) => ['step', ['zoom'], false,
  ...PROVINCE_FIT_ZOOMS.flatMap((zoom, i) => {
    const fits = ['<=', ['get', fit], zoom];
    return [zoom, i === 0 ? ['all', PROVINCE_LARGE, fits] : fits];
  })];

/** Country name size by the total area (km²) of the name: 10 px for small states, 18 px for empires. */
const NAME_SIZE = ['interpolate', ['linear'], ['get', 'area'], 0, 10, 50000, 11, 500000, 14, 5000000, 18];

/** Drawing ranks by zoom (era-styles spec 5.3): rank 1 from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4. */
const DRAWING_RANKS = ['step', ['zoom'], ['<=', ['get', 'rank'], 1], 2, ['<=', ['get', 'rank'], 2], 4, true];
/** Drawing size: a 64-unit motif is about 32 px at zoom 0, 44 px at zoom 1 and 64 px from zoom 4, times its `scale`. */
const scaled = (k) => ['*', k, ['get', 'scale']];
const DRAWING_SIZE = ['interpolate', ['linear'], ['zoom'], 0, scaled(0.5), 1, scaled(0.68), 4, scaled(1)];
/**
 * City label ranks by zoom (city-names spec 4.5): rank 1 from zoom 2, 2 from 3.5, 3 from 5, 4 from 6.
 * A filter sees the whole zoom of its tile, so a step at 6.5 showed rank 4 only from zoom 7.
 */
const CITY_RANKS = [
  'step', ['zoom'], false,
  2, ['<=', ['get', 'rank'], 1],
  3.5, ['<=', ['get', 'rank'], 2],
  5, ['<=', ['get', 'rank'], 3],
  ALL_CITY_RANKS_ZOOM, true,
];
/** City names go below their place first, else above or to a side. */
const CITY_ANCHORS = ['top', 'bottom', 'left', 'right'];
/** Country names move aside when a city name or drawing (placed first) takes their place. */
const NAME_ANCHORS = ['center', 'top', 'bottom', 'left', 'right'];

/**
 * The MapLibre style for one era definition (see `<era>.js`); `ctx.glyphs` is the glyphs URL and
 * `ctx.dataBase` the absolute URL of the data folder.
 * Extra layers go just above `rivers`; a layer with `above: '<id>'` goes just above that layer.
 * Optional hooks (the today strategy map): `landLayers(ctx)` go just above `background`, below `sea`;
 * `fillColour` (an expression on the area features) and `fillOpacity` give fills on all areas in place
 * of the `palette.fills` index; `nameField`, `nameSize` and `nameSpacing` replace the country name text, size and letter spacing;
 * `namesFirst` puts the country names on top (placed before the city names and drawings);
 * `fillFilter` replaces the filter of the fills when `fillColour` is set (default: all areas);
 * `seaCover: true` draws the era sea (same paint, ocean only) again just above `borders-end`, as layer `sea-cover`,
 * and above it the dated old water (old-water.json, `old-water`, same paint) and the old shore lines
 * (`old-water-coast`). Extra layers with `above: 'sea-cover'` (the era's coast lines along today's coast) go
 * below the old water, which hides them where the coast was elsewhere; those with `above: 'old-water-coast'`
 * (graticules, rhumb lines) go over it;
 * `drawings: false` leaves out the drawings layer (the source stays, so main.js can fill it as for any era);
 * `provinces: { font, ink, halo, upper = false, spacing = 0.08, fit }` adds the historical provinces (Plan J) from the
 * province features of the lines archives (see `provinceLayers`): the lines and dots just below `borders-start`, the
 * names just above `city-labels` (so they are placed first), in the fontstack `font` and the colour `ink` with a
 * `halo`; `upper` writes the names in capitals, `spacing` is their letter spacing (em), and a name shows from the
 * zoom in its property `fit` (the first zoom at which it has room in this lettering: PROVINCE_LETTERINGS). The
 * layers come after the era's own extra layers.
 */
export function buildEraStyle(def, ctx) {
  const p = def.palette;
  // A ribbon image behind each name (icon-text-fit) replaces the halo; the ribbon names are a little smaller.
  const ribbonImage = def.namesStyle === 'ribbon' && Boolean(def.nameImage);
  const ribbonLayout = ribbonImage ? {
    'icon-image': def.nameImage,
    'icon-text-fit': 'both',
    'icon-text-fit-padding': [0, 2, 0, 2],
    'icon-pitch-alignment': 'map',
  } : {};
  const seaPaint = {
    'fill-color': p.sea,
    'fill-outline-color': p.coast,
    ...(def.seaPattern ? { 'fill-pattern': def.seaPattern } : {}),
  };
  const base = [
    { id: 'background', type: 'background', paint: { 'background-color': p.land } },
    ...(def.landLayers?.(ctx) ?? []),
    {
      // fill-outline draws the coasts; edges clipped at tile borders lie in the tile buffer, so no seams.
      id: 'sea', type: 'fill', source: OMT, 'source-layer': 'water',
      paint: seaPaint,
    },
    ...(def.fillColour ? [{
      id: 'fills', type: 'fill', source: 'borders-areas', filter: def.fillFilter ?? isKind('area'),
      paint: { 'fill-color': def.fillColour, 'fill-opacity': def.fillOpacity ?? 0.35 },
    }] : p.fills ? [{
      id: 'fills', type: 'fill', source: 'borders-areas',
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
    ...(def.seaCover ? [
      {
        // The sea over the colour fills again, so that no colour reaches into the sea.
        id: 'sea-cover', type: 'fill', source: OMT, 'source-layer': 'water',
        filter: ['==', ['get', 'class'], 'ocean'], paint: seaPaint,
      },
      {
        // Water of the end year that is land today (drained polders, the Aral Sea, silted bays), over the
        // fills and over the era's lines along today's coast (the extras above sea-cover).
        id: 'old-water', type: 'fill', source: 'old-water',
        filter: ['all', isKind('water'), OLD_WATER_NOW],
        // why: no antialiased outline, which drew the edges of overlapping areas (polders in the Zuiderzee) as lines in the water
        paint: { ...seaPaint, 'fill-antialias': false },
      },
      {
        // The old shore: only the edges of the old water that lie on today's land (not those in today's sea).
        id: 'old-water-coast', type: 'line', source: 'old-water',
        filter: ['all', isKind('shore'), OLD_WATER_NOW], paint: { 'line-color': p.coast, 'line-width': 0.8 },
      },
    ] : []),
    {
      id: 'country-names', type: 'symbol', source: 'borders-end', filter: isKind('label'),
      layout: {
        'text-field': def.nameField ?? ['get', 'name'],
        'text-font': [def.fonts.names],
        'text-size': def.nameSize ?? (ribbonImage ? ['*', 0.85, NAME_SIZE] : NAME_SIZE),
        'text-transform': def.nameCase === 'upper' ? 'uppercase' : 'none',
        'text-letter-spacing': def.nameSpacing ?? (def.nameCase === 'upper' ? 0.12 : 0.02),
        'text-max-width': 8,
        'text-variable-anchor': NAME_ANCHORS,
        'text-radial-offset': 0.6,
        // The names lie on the globe, so that none hangs out in space past the edge.
        'text-pitch-alignment': 'map',
        ...ribbonLayout,
      },
      paint: {
        'text-color': p.label,
        'text-halo-color': p.labelHalo,
        // A plain name gets a soft paper halo; a ribbon name has none.
        'text-halo-width': ribbonImage ? 0 : 1.2,
        'text-halo-blur': 0.5,
      },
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
    {
      // The era names of cities.json (main.js fills the source for the end year); the larger cities are placed first.
      id: 'city-labels', type: 'symbol', source: 'cities', filter: CITY_RANKS,
      layout: {
        'text-field': ['get', 'name'], 'text-font': [def.fonts.cities], 'text-size': 10, 'symbol-sort-key': ['get', 'rank'],
        // Beside the place (a marker is often on it); the name moves to another side when a marker label is there.
        'text-variable-anchor': CITY_ANCHORS, 'text-radial-offset': 0.7,
      },
      paint: { 'text-color': p.ink, 'text-halo-color': p.land, 'text-halo-width': 1 },
    },
  ];
  const drawn = def.drawings === false ? base.filter((l) => l.id !== 'drawings') : base;
  // The province layers follow the era's own extras, so they lie above the era's layers with the same anchor.
  const placed = insertExtras(drawn, [...(def.extraLayers?.(ctx) ?? []), ...(def.provinces ? provinceLayers(def) : [])]);
  // With `namesFirst` the country names go on top, so they are placed before the city names and drawings.
  const ordered = def.namesFirst
    ? [...placed.filter((l) => l.id !== 'country-names'), placed.find((l) => l.id === 'country-names')]
    : placed;
  // why: one place for the source layer, so that no era file names it
  const layers = ordered.map((l) => (Object.hasOwn(BORDER_LAYERS, l.source) ? { ...l, 'source-layer': BORDER_LAYERS[l.source] } : l));
  return {
    version: 8,
    glyphs: ctx.glyphs,
    projection: { type: 'globe' },
    sky: SKY,
    sources: {
      [OMT]: { ...OPENMAPTILES },
      'borders-start': borderSource(),
      'borders-end': borderSource(),
      // Only a style with a layer on the area features (the fills, a wash, a band) has this source.
      ...(layers.some((l) => l.source === 'borders-areas') ? { 'borders-areas': borderSource() } : {}),
      cities: { type: 'geojson', data: EMPTY },
      drawings: { type: 'geojson', data: EMPTY },
      ...(def.seaCover ? { 'old-water': { type: 'geojson', data: onPage(OLD_WATER_URL, ctx) } } : {}),
      ...(def.extraSources?.(ctx) ?? {}),
    },
    layers,
  };
}

/**
 * The layers of the historical provinces of an era (`def.provinces`, Plan J). They read the province features
 * that the border tiler puts into the lines archive of a snapshot, through the `borders-end` source, so the
 * border swap moves them with the borders: the lines between the provinces of a state (`k: 'pline'`), solid
 * where an open source gives the line and round dots where the line is computed (`a: 1`), and the province
 * names (`k: 'plabel'`). The lines and dots have the default anchor of an extra layer (above `rivers` and the
 * relief, below `borders-start`); the sea cover hides what runs on past the coast. The names go just above
 * `city-labels`, on top of the style (with `namesFirst` the country names stay above them). Higher layers are
 * placed first, so the province names are placed before the city names, the drawings and the country names,
 * which move aside or drop. The marker labels go below `city-labels` (items-layer.js), so they are placed after
 * the province names.
 */
function provinceLayers(def) {
  const { font, ink, halo, upper = false, spacing = 0.08, fit } = def.provinces;
  // why: the build writes one zoom for each lettering of PROVINCE_LETTERINGS; without the property of its own the
  // names layer would show no name
  if (typeof fit !== 'string' || fit === '') throw new Error('era style: provinces needs fit, the property of the zoom of its lettering');
  const pline = isKind('pline');
  return [
    {
      id: 'historical-province-lines', type: 'line', source: 'borders-end', minzoom: 3,
      filter: ['all', pline, ['!', ['has', 'a']]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ink,
        // why: thinner than the solid borders of the era (borderWidth + 0.5: 1.3 px Ptolemaic, 1.7 px Mappa) and solid in
        // ink, not dashed in the border colour, so a province line does not read as a border
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 6, 1.1],
        'line-opacity': PROVINCE_LINE_OPACITY,
      },
    },
    {
      id: 'historical-province-dots', type: 'line', source: 'borders-end', minzoom: 3,
      filter: ['all', pline, ['==', ['get', 'a'], 1]],
      // why: a dash of length 0 with a round cap is a dot; the gap between two dots is 2.5 line widths
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ink,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.3, 6, 1.8],
        'line-opacity': PROVINCE_LINE_OPACITY,
        'line-dasharray': [0, 2.5],
      },
    },
    {
      // From the first zoom of PROVINCE_FIT_ZOOMS; the size and the zoom-4 rule (large provinces) are those of the today
      // provinces, and a name shows only from the zoom at which it has room in this lettering.
      id: 'historical-province-names', above: 'city-labels',
      type: 'symbol', source: 'borders-end', minzoom: PROVINCE_FIT_ZOOMS[0], filter: ['all', isKind('plabel'), provinceFits(fit)],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [font],
        'text-size': PROVINCE_SIZE,
        'text-transform': upper ? 'uppercase' : 'none',
        'text-letter-spacing': spacing,
        'text-max-width': PROVINCE_NAME_MAX_WIDTH,
        'text-padding': 4,
        // The largest provinces are placed first.
        'symbol-sort-key': ['-', ['get', 'area']],
        // The names lie on the globe, so that none hangs out in space past the edge.
        'text-pitch-alignment': 'map',
      },
      // why: halo 1.5 px, not 1.2: the thin capitals need a fuller halo to read on a tinted state fill
      paint: { 'text-color': ink, 'text-halo-color': halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.5 },
    },
  ];
}

/**
 * `path` as an absolute URL on the page's host (the glyphs are there): MapLibre loads GeoJSON in its
 * worker, where a page-relative path does not resolve. Unchanged without a glyphs URL (eraHasAreas).
 */
function onPage(path, ctx) {
  // why: not URL.canParse, which Safari before 17 does not have
  try {
    return new URL(path, ctx.glyphs).href;
  } catch {
    return path;
  }
}

/** `base` with each extra layer just above its `above` layer (default `rivers`), in the given order. */
function insertExtras(base, extras) {
  const anchored = extras.map(({ above = 'rivers', ...layer }) => ({ above, layer }));
  for (const { above } of anchored) {
    if (!base.some((l) => l.id === above)) throw new Error(`era style: no layer "${above}" to put an extra layer above`);
  }
  return base.flatMap((l) => [l, ...anchored.filter((x) => x.above === l.id).map((x) => x.layer)]);
}
