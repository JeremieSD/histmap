// "Today" era style (2000 on): a strategy map in the manner of Imperator: Rome (Plan H, spec 1).
// Painted land (the Natural Earth II raster at low zoom, the OpenFreeMap land cover above it) with
// relief shading, a deep slate sea with lighter shallows, each state in its identity colour over the
// land (partly transparent, so the terrain shows), thin dark-brown borders, and the local country
// names in spaced Roman capitals. No roads and no base-map place names.
import { DARK_LOOK } from '../items-layer.js';
import { PROVINCE_FONT } from '../provinces.js';
import { RELIEF_TILES } from '../relief.js';
import { COUNTRIES, countryColourExpr, countryNameExpr, countryOf } from './countries.js';

const OMT = 'openmaptiles';
const EMPTY = { type: 'FeatureCollection', features: [] };
/** The sea in the OpenMapTiles water layer (its other classes are lake, river, pond, dock, swimming_pool). */
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** The province lines file in the data folder; main.js loads it into `province-lines` from zoom PROVINCE_LINES_FROM. */
export const PROVINCE_LINES_FILE = 'provinces-lines.json';
/** The zoom where the province lines start (their layer's minzoom). */
export const PROVINCE_LINES_FROM = 3;

/** The zoom where the province names start (their layer's minzoom); main.js fills their source only from there. */
export const PROVINCE_NAMES_FROM = 4;

/** The URL of the Natural Earth II raster archive. */
const terrainArchive = (ctx) => `${ctx.dataBase}terrain/ne2.pmtiles`;

/** Land and sea colours, matched by eye to the Natural Earth II raster. */
export const PAINT = {
  land: '#c4b98f', // plain lowland where no land cover is drawn
  sea: '#2e4a5f', // deep sea: slate navy
  shallows: '#5b8796', // near the coasts: lighter and greener
  coast: '#3d5a6b',
  river: '#46697c',
  forest: '#6f8455',
  grass: '#a9ad7a',
  farmland: '#c2bb86',
  sand: '#ddcda0',
  rock: '#a59c88',
  ice: '#eef0ec',
  wetland: '#8b9c78',
  border: '#3a2a1c',
  ink: '#22180e',
  provinceInk: 'rgba(48, 33, 20, 0.75)', // province names: softer than the country and city names
};

/** OpenMapTiles land cover class -> colour. */
const COVER = [
  'match', ['get', 'class'],
  'wood', PAINT.forest,
  'grass', PAINT.grass,
  'farmland', PAINT.farmland,
  'sand', PAINT.sand,
  'rock', PAINT.rock,
  'ice', PAINT.ice,
  'wetland', PAINT.wetland,
  PAINT.land,
];

/** Country name size by the total area (km²) of the state at zoom 5: 12 px for small states, 28 px for the largest. */
const BY_AREA = ['interpolate', ['linear'], ['get', 'area'], 0, 12, 50000, 13, 300000, 16, 1500000, 21, 8000000, 28];
/** The names grow a little as the map zooms in, as names painted on the land would. */
const NAME_SIZE = ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.85, BY_AREA], 5, BY_AREA, 8, ['*', 1.6, BY_AREA]];

/** Province name size by area (km²) at zoom 5: 11 px (a little above the 10 px city names) for small
 *  provinces, 15.5 px for the largest, so below most country names; larger closer in, as the country names. */
const PROVINCE_BY_AREA = ['interpolate', ['linear'], ['get', 'area'], 0, 11, 20000, 11.5, 100000, 13, 500000, 14.5, 1500000, 15.5];
const PROVINCE_SIZE = ['interpolate', ['linear'], ['zoom'], 4, ['*', 0.9, PROVINCE_BY_AREA], 5, PROVINCE_BY_AREA, 8, ['*', 1.4, PROVINCE_BY_AREA]];
/** Large provinces (from 40,000 km²) show from zoom 4, all from zoom 5. */
const PROVINCE_FROM = ['step', ['zoom'], false, 4, ['>=', ['get', 'area'], 40000], 5, true];

/** Shallow band width (px) by zoom; it lies inside the water (offset by half its width). */
const SHALLOW_WIDTH = ['interpolate', ['linear'], ['zoom'], 0, 3, 3, 8, 5, 12, 7, 14];
const SHALLOW_OFFSET = ['interpolate', ['linear'], ['zoom'], 0, 1.5, 3, 4, 5, 6, 7, 7];

/** The red, green and blue channels (0..255) of a hex colour. */
const channels = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Fill opacity of most states: the terrain shows through. */
export const FILL_OPACITY = 0.5;
/** Near-white states (Austria, Finland, ...) are filled more, so that they read as white, not as pale land. */
export const LIGHT_FILL_OPACITY = 0.72;
/** Near-black states (Papua New Guinea) are filled less, so that the land is not muddy. */
export const DARK_FILL_OPACITY = 0.35;

/** Fill opacity by border name: more for near-white identity colours, less for near-black ones. */
export function fillOpacityExpr() {
  const light = [];
  const dark = [];
  for (const name of Object.keys(COUNTRIES)) {
    const rgb = channels(countryOf(name).colour);
    if (Math.min(...rgb) >= 200) light.push(name); // all channels high: near white
    else if (Math.max(...rgb) <= 70) dark.push(name); // all channels low: near black
  }
  return ['match', ['get', 'name'], light, LIGHT_FILL_OPACITY, dark, DARK_FILL_OPACITY, FILL_OPACITY];
}

/** Era definition for `buildEraStyle`. */
export default {
  id: 'today',
  palette: {
    land: PAINT.land,
    sea: PAINT.sea,
    ink: PAINT.ink,
    coast: PAINT.coast,
    river: PAINT.river,
    border: PAINT.border,
    label: PAINT.ink,
    labelHalo: 'rgba(240, 230, 205, 0.3)',
    fills: null,
  },
  // Upright serif city names: unlike the italic province names and the italic sans marker labels.
  fonts: { names: 'Cinzel Regular', cities: 'EB Garamond Regular' },
  nameCase: 'upper',
  nameField: countryNameExpr(),
  nameSize: NAME_SIZE,
  nameSpacing: 0.2,
  namesFirst: true,
  // No drawings: the gilt line art of the old today style does not fit the painted map.
  drawings: false,
  fillColour: countryColourExpr(),
  fillOpacity: fillOpacityExpr(),
  seaPattern: null,
  borderWidth: 0.5,
  // The raster archive is loaded (main.js ensureArchive) before the style is built; when it fails,
  // `ctx.archiveFailed` is true and the style has no raster: the land tone of the background shows.
  archive: terrainArchive,
  extraSources: (ctx) => ({
    ...(ctx.archiveFailed ? {} : {
      // 512 px tiles: a third of the requests of 256 px tiles (scripts/terrain/build.sh).
      ne2: { type: 'raster', url: `pmtiles://${terrainArchive(ctx)}`, tileSize: 512, attribution: 'Natural Earth II' },
    }),
    // Through the relief protocol of relief.js: flat tiles, not one error per tile, when AWS cannot be reached.
    relief: {
      type: 'raster-dem', tiles: [RELIEF_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 12,
      attribution: 'Terrain Tiles: AWS Open Data, Mapzen and sources',
    },
    // The province labels of the end year (main.js fills them from provinces.json, from zoom PROVINCE_NAMES_FROM).
    provinces: { type: 'geojson', data: EMPTY },
    // The lines between provinces do not change with the year. main.js gives the source the file URL
    // (MapLibre then loads it in its worker; full set 2.4 MB, sample 0.5 MB) only from zoom
    // PROVINCE_LINES_FROM, where the lines show, so the globe view does not parse it. A failed load
    // leaves the lines out, with no message.
    'province-lines': { type: 'geojson', data: EMPTY, maxzoom: 8 },
  }),
  landLayers: (ctx) => [
    ...(ctx.archiveFailed ? [] : [{
      // The painted world with its own baked relief, until it gets too coarse.
      // Fully faded at zoom 7; maxzoom stops its tile loads there too.
      id: 'terrain', type: 'raster', source: 'ne2', maxzoom: 7,
      paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5, 1, 7, 0],
        'raster-saturation': -0.1,
        'raster-contrast': 0.12,
        'raster-fade-duration': 0,
      },
    }]),
    {
      id: 'land-cover', type: 'fill', source: OMT, 'source-layer': 'landcover', minzoom: 5,
      paint: {
        'fill-color': COVER,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0, 7, 0.9],
        'fill-antialias': false,
      },
    },
  ],
  extraLayers: () => [
    {
      // Relief shading over the country colours (as in the game), so the hills show through them; it
      // fades in from zoom 4.5, where the raster's own baked relief gets too soft (no relief tiles load below).
      id: 'hillshade', above: 'fills', type: 'hillshade', source: 'relief', minzoom: 4.5,
      paint: {
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 4.5, 0.15, 5, 0.35, 7, 0.55],
        'hillshade-shadow-color': 'rgba(52, 36, 20, 0.85)',
        'hillshade-highlight-color': 'rgba(255, 244, 220, 0.5)',
        'hillshade-accent-color': 'rgba(70, 52, 32, 0.6)',
      },
    },
    {
      // Faint lines between the provinces of a state, over the fills and the relief, below the borders.
      id: 'province-lines', type: 'line', source: 'province-lines', minzoom: PROVINCE_LINES_FROM,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': PAINT.border,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 5, 0.7, 8, 1],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.25, 5, 0.45],
      },
    },
    {
      // The sea again over the fills, the relief and the borders: the coarse border areas end at the coast.
      // Only the sea: borders along rivers and through lakes stay visible.
      id: 'sea-cover', above: 'borders-end', type: 'fill', source: OMT, 'source-layer': 'water', filter: OCEAN,
      paint: { 'fill-color': PAINT.sea, 'fill-outline-color': PAINT.coast },
    },
    {
      // Lighter shallows: a soft band along the coasts, on the water side.
      id: 'sea-shallows', above: 'borders-end', type: 'line', source: OMT, 'source-layer': 'water',
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': PAINT.shallows,
        'line-width': SHALLOW_WIDTH,
        'line-offset': SHALLOW_OFFSET,
        'line-blur': SHALLOW_WIDTH,
        'line-opacity': 0.6,
      },
    },
    {
      // Province names: italic serif in soft brown ink with a light halo. Placed after the country names
      // and before the city names (higher layers are placed first), the largest provinces first.
      id: 'province-names', above: 'city-labels', type: 'symbol', source: 'provinces', minzoom: PROVINCE_NAMES_FROM, filter: PROVINCE_FROM,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [PROVINCE_FONT],
        'text-size': PROVINCE_SIZE,
        'text-letter-spacing': 0.1,
        'text-max-width': 7,
        'text-padding': 4,
        'symbol-sort-key': ['-', ['get', 'area']],
        'text-pitch-alignment': 'map',
      },
      paint: {
        'text-color': PAINT.provinceInk,
        'text-halo-color': 'rgba(240, 230, 205, 0.6)',
        'text-halo-width': 1.3,
        'text-halo-blur': 0.6,
      },
    },
  ],
  // The quiet marker look: the map reads first at low zoom ("map first, markers second"). The marker
  // labels go below the city, province and country names, so those names are placed first; the marker
  // circles stay on top.
  look: { ...DARK_LOOK, quiet: true, labelsBelow: 'city-labels' },
};
