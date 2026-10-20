// "Imperial atlas" era style (1800-1899): Victorian and German school atlases (Stieler, Johnston,
// Philips). Pale pastel fills per ruler with a stronger colour band inside each border, a pale
// blue machine-ruled sea with engraved water lines along the coasts, a fine blue graticule, and
// the railways and submarine telegraph cables open in the end year of the range.
import { CABLES, RAILWAYS, lineFeatures } from './imperial-lines.js';
import { graticule } from './ptolemaic.js';

const INK = '#1f2430';
const PAPER = '#f4efe2';
const COAST = '#2f4a5a';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
/** Pink, yellow, green, apricot, lilac, blue, buff: the fills, one per colour index `c`. */
const FILLS = ['#f0a8a0', '#f3d27a', '#b4d69a', '#f2b98a', '#c9b0dc', '#a9c8e8', '#dcc79a'];
/** The same colours, stronger: the hand-coloured band inside each border. */
const BANDS = ['#d9695c', '#d9a52c', '#6fa452', '#de8640', '#9a72bd', '#5f93c8', '#b39a5a'];
/** The end year of the range (main.js sets the `year` global state); 0 before it is set. */
const YEAR = ['to-number', ['global-state', 'year'], 0];
/** Lines open in the end year. */
const OPEN = ['<=', ['get', 'from'], YEAR];

/** A water line at `offset` px on the sea side of each coast (water rings are clockwise, so + is in the water). */
const waterLine = (n, offset, width, opacity) => ({
  // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
  id: `imperial-waterline-${n}`, type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
  filter: OCEAN,
  layout: { 'line-join': 'round' },
  paint: { 'line-color': COAST, 'line-width': width, 'line-offset': offset, 'line-opacity': opacity },
});

/** Era definition for `buildEraStyle`. */
export default {
  id: 'imperial',
  palette: {
    land: PAPER,
    sea: '#cfe0e6',
    ink: INK,
    coast: COAST,
    river: '#4a7da0',
    border: '#3a3530',
    label: INK,
    labelHalo: PAPER,
    fills: FILLS,
  },
  fonts: { names: 'Cormorant Garamond SemiBold', cities: 'EB Garamond Regular' },
  nameCase: 'upper',
  seaPattern: 'imperial:sea',
  borderWidth: 0.4,
  extraSources: () => ({
    'imperial-graticule': { type: 'geojson', data: graticule() },
    'imperial-railways': { type: 'geojson', data: lineFeatures(RAILWAYS) },
    'imperial-cables': { type: 'geojson', data: lineFeatures(CABLES) },
  }),
  extraLayers: () => [
    // Engraved water lines (waterlining): thin lines that follow each coast out to sea.
    // The outer lines fade out as the coasts get more detailed: in narrow waters they pile up.
    waterLine(3, 8, 0.4, ['interpolate', ['linear'], ['zoom'], 3, 0.18, 4.5, 0]),
    waterLine(2, 5, 0.45, ['interpolate', ['linear'], ['zoom'], 4, 0.3, 5.5, 0]),
    waterLine(1, 2.5, 0.5, ['interpolate', ['linear'], ['zoom'], 4, 0.5, 7, 0.3]),
    {
      id: 'imperial-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': COAST, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 5, 1.1] },
    },
    {
      // Submarine telegraph cables: fine dashed lines across the sea.
      id: 'imperial-cables', type: 'line', source: 'imperial-cables', above: 'sea', filter: OPEN,
      paint: { 'line-color': INK, 'line-width': 0.7, 'line-opacity': 0.6, 'line-dasharray': [4, 2.5] },
    },
    {
      // Meridians and parallels every 10 degrees, in fine blue lines over land and sea.
      id: 'imperial-graticule', type: 'line', source: 'imperial-graticule', above: 'fills',
      paint: { 'line-color': '#4f7590', 'line-width': 0.5, 'line-opacity': 0.4 },
    },
    {
      // The stronger hand-colouring along the inner side of each border, as on Stieler's maps
      // (a positive offset is inside each country; see blaeu.js).
      id: 'imperial-border-band', type: 'line', source: 'borders-end', above: 'fills',
      filter: ['all', ['==', ['get', 'k'], 'area'], ['!=', ['get', 'c'], null]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['to-color', ['at', ['get', 'c'], ['literal', BANDS]]],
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
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER, ring: '#b5352b' },
};
