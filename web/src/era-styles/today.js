// "Today" era style (2000 on): a strategy map in the manner of Imperator: Rome (Plan H, spec 1).
// Painted land (the Natural Earth II raster at low zoom, the OpenFreeMap land cover above it) with
// relief shading, a deep slate sea with lighter shallows, each state in its identity colour over the
// land (partly transparent, so the terrain shows), thin dark-brown borders, and the local country
// names in spaced Roman capitals. No roads and no base-map place names.
import { DARK_LOOK } from '../items-layer.js';
import { COUNTRIES, countryColourExpr, countryNameExpr, countryOf } from './countries.js';

const OMT = 'openmaptiles';
/** The sea in the OpenMapTiles water layer (its other classes are lake, river, pond, dock, swimming_pool). */
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** AWS Terrain Tiles (public open data, no key), terrarium encoding. */
export const TERRARIUM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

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
  fonts: { names: 'Cinzel Regular', cities: 'Noto Sans Italic' },
  nameCase: 'upper',
  nameField: countryNameExpr(),
  nameSize: NAME_SIZE,
  nameSpacing: 0.2,
  namesFirst: true,
  fillColour: countryColourExpr(),
  fillOpacity: fillOpacityExpr(),
  seaPattern: null,
  borderWidth: 0.5,
  extraSources: (ctx) => ({
    ne2: {
      type: 'raster', url: `pmtiles://${ctx.dataBase}terrain/ne2.pmtiles`, tileSize: 256,
      attribution: 'Natural Earth II',
    },
    relief: {
      type: 'raster-dem', tiles: [TERRARIUM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 12,
      attribution: 'Terrain Tiles: AWS Open Data, Mapzen and sources',
    },
  }),
  landLayers: () => [
    {
      // The painted world with its own baked relief, until it gets too coarse.
      // Fully faded at zoom 7; maxzoom stops its tile loads there too.
      id: 'terrain', type: 'raster', source: 'ne2', maxzoom: 7,
      paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5, 1, 7, 0],
        'raster-saturation': -0.1,
        'raster-contrast': 0.12,
        'raster-fade-duration': 0,
      },
    },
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
  ],
  look: DARK_LOOK,
};
