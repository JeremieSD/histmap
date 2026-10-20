// "Pictorial" era style (1900-1999): "La Carta del Atlantico", MacDonald Gill.
// A strong blue sea with wave strokes, cream land, bright flat country tints, cream names on red
// ribbons, and a pale band of surf along each coast.

const INK = '#1d2433';
const CREAM = '#f4e6c3';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** Era definition for `buildEraStyle`. */
export default {
  id: 'pictorial',
  palette: {
    land: CREAM,
    sea: '#5f97c2',
    ink: INK,
    coast: '#24405a',
    river: '#3f7fb0',
    border: '#3a2e2a',
    label: '#fdf6e3',
    labelHalo: '#b3261e',
    // Mustard, coral, sage, orange, lavender, sky, sand.
    fills: ['#f2c14e', '#e98a6b', '#9cc58a', '#f4a259', '#c3a6d8', '#8ecae6', '#e9d8a6'],
  },
  fonts: { names: 'Oswald SemiBold', cities: 'Noto Sans Italic' },
  nameCase: 'upper',
  namesStyle: 'ribbon',
  nameImage: 'pictorial:ribbon',
  seaPattern: 'pictorial:sea',
  borderWidth: 0.9,
  extraLayers: () => [
    {
      // A pale band of surf on the sea side of each coast (water rings are clockwise, so a
      // positive offset is inside the water polygon). Only the sea: on lakes it is a smudge.
      id: 'pictorial-surf', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#cfe4f0', 'line-width': 5, 'line-offset': 2.5, 'line-opacity': 0.6, 'line-blur': 1.5 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'pictorial-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#1f3c5c', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.4] },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: CREAM, ring: '#b3261e' },
};
