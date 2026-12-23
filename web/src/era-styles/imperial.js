// "Imperial atlas" era style (1800-1899): Victorian and German school atlases (Stieler, Johnston,
// Philips), as a strategy map (Plan I): the painted world in a cool engraved tone with relief
// shading, each state in a pastel tint of its identity colour with a stronger colour band inside
// its border, and over them a pale blue machine-ruled sea with engraved water lines along the coasts,
// a fine blue graticule, and the railways and submarine telegraph cables open in the end year of the range.
import { PROVINCE_LETTERINGS } from '../provinces.js';
import { YEAR } from './build.js';
import { eraTone, identityPaint, seaOpacity } from './identity.js';
import { CABLES, RAILWAYS, lineFeatures } from './imperial-lines.js';
import { graticule } from './lines.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#1f2430';
const PAPER = '#f4efe2';
const COAST = '#2f4a5a';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
const SEA = '#cfe0e6';
/** The sea rule (identity.js eraTone): a light blue at 0.5 (Argentina, Greece) read as the pale blue sea;
 *  such a colour gets 0.75.
 *  why: minDeltaE 8, not 10: with 10, the ink steps of 22 pale colours brought 7 neighbour pairs under ΔE00 8 */
const SEA_RULE = { colour: SEA, opacity: () => 0.5, strongOpacity: 0.75, minDeltaE: 8 };
/** Lines open in the end year. */
const OPEN = ['<=', ['get', 'from'], YEAR];

/** A water line at `offset` px on the sea side of each coast (water rings are clockwise, so + is in the water). */
const waterLine = (n, offset, width, opacity) => ({
  // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
  id: `imperial-waterline-${n}`, type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
  filter: OCEAN,
  layout: { 'line-join': 'round' },
  paint: { 'line-color': COAST, 'line-width': width, 'line-offset': offset, 'line-opacity': opacity },
});

/** The areas with an identity colour (peoples have none). */
const AREA_PAINTED = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

/** Era definition for `buildEraStyle`. */
const DEF = {
  id: 'imperial',
  palette: {
    land: PAPER,
    sea: SEA,
    ink: INK,
    coast: COAST,
    river: '#4a7da0',
    border: '#3a3530',
    label: INK,
    labelHalo: PAPER,
    fills: null,
  },
  fonts: { names: 'Cormorant Garamond SemiBold', cities: 'EB Garamond Regular' },
  // why: 0.3 toward the paper gives the pastel tints of the school atlases
  tone: eraTone({ paper: PAPER, ink: INK, mix: 0.3, sea: SEA_RULE }),
  areaOpacity: seaOpacity(PAPER, SEA_RULE),
  // The sea again over the fills: no colour reaches into the sea.
  seaCover: true,
  nameCase: 'upper',
  seaPattern: 'imperial:sea',
  borderWidth: 0.4,
  archive: terrainArchive,
  landLayers: (ctx) => terrainRaster(ctx, {
    // The painted world in a cool, engraved grey; it fades out before it gets coarse.
    'raster-saturation': -0.75,
    'raster-contrast': 0.25,
    'raster-brightness-min': 0.25,
    // why: brightness-max 0.88: the deserts were white on the paper
    'raster-brightness-max': 0.88,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 7, 0],
  }),
  extraSources: (ctx) => ({
    ...terrainSources(ctx),
    'imperial-graticule': { type: 'geojson', data: graticule() },
    'imperial-railways': { type: 'geojson', data: lineFeatures(RAILWAYS) },
    'imperial-cables': { type: 'geojson', data: lineFeatures(CABLES) },
  }),
  extraLayers: () => [
    // Relief in grey-blue ink over the fills, as the hachures of the atlas plates.
    hillshade({
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.3, 5, 0.45],
      'hillshade-shadow-color': 'rgba(40, 46, 58, 0.75)',
      'hillshade-highlight-color': 'rgba(250, 246, 235, 0.4)',
      'hillshade-accent-color': 'rgba(40, 46, 58, 0.45)',
    }, 2),
    // Engraved water lines (waterlining): thin lines that follow each coast out to sea.
    // The outer lines fade out as the coasts get more detailed: in narrow waters they pile up.
    waterLine(3, 8, 0.4, ['interpolate', ['linear'], ['zoom'], 3, 0.18, 4.5, 0]),
    waterLine(2, 5, 0.45, ['interpolate', ['linear'], ['zoom'], 4, 0.3, 5.5, 0]),
    waterLine(1, 2.5, 0.5, ['interpolate', ['linear'], ['zoom'], 4, 0.5, 7, 0.3]),
    {
      id: 'imperial-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': COAST, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 5, 1.1] },
    },
    {
      // Submarine telegraph cables: fine dashed lines across the sea.
      id: 'imperial-cables', type: 'line', source: 'imperial-cables', above: 'old-water-coast', filter: OPEN,
      paint: { 'line-color': INK, 'line-width': 0.7, 'line-opacity': 0.6, 'line-dasharray': [4, 2.5] },
    },
    {
      // Meridians and parallels every 10 degrees, in fine blue lines over land and sea.
      id: 'imperial-graticule', type: 'line', source: 'imperial-graticule', above: 'old-water-coast',
      paint: { 'line-color': '#4f7590', 'line-width': 0.5, 'line-opacity': 0.4 },
    },
    {
      // The stronger hand-colouring along the inner side of each border, as on Stieler's maps
      // (a positive offset is inside each country; see blaeu.js).
      id: 'imperial-border-band', type: 'line', source: 'borders-areas', above: 'fills',
      filter: AREA_PAINTED,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': PAINT.band,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.6, 5, 3.2],
        'line-offset': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.6],
        'line-opacity': 0.7,
      },
    },
    {
      // Railways: a black line; from zoom 3 the atlas sign, black and white bars.
      id: 'imperial-railways', type: 'line', source: 'imperial-railways', filter: OPEN,
      layout: { 'line-join': 'round', 'line-cap': 'butt' },
      paint: { 'line-color': INK, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 3, 1.2, 6, 2.6] },
    },
    {
      id: 'imperial-railways-bars', type: 'line', source: 'imperial-railways', filter: OPEN, minzoom: 3,
      layout: { 'line-join': 'round', 'line-cap': 'butt' },
      paint: {
        'line-color': PAPER, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.5, 6, 1.4], 'line-dasharray': [3, 3],
      },
    },
  ],
  // The historical provinces (Plan J): the Ottoman eyalets and vilayets, the last imperial circles and the provinces of the Qing,
  // in the lettering of the Mappa era (PROVINCE_LETTERINGS: the build measures the names in it, so no third zoom
  // property is needed).
  provinces: { ...PROVINCE_LETTERINGS.mappa, ink: 'rgba(31, 36, 48, 0.95)', halo: 'rgba(244, 239, 226, 0.92)' },
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER, ring: '#b5352b', quiet: true, labelsBelow: 'city-labels' },
};

const PAINT = identityPaint(DEF);

export default Object.assign(DEF, {
  // The identity colours by the key `ic` (identity.js identityPaint): the era's tone, band and opacity.
  fillColour: PAINT.colour,
  fillOpacity: PAINT.opacity,
  fillFilter: AREA_PAINTED,
});
