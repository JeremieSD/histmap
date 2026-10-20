// "Mappa mundi" era style (500-1499): Hereford and Ebstorf maps, the Catalan Atlas.
// Vellum land, a green-blue sea with the regular wave lines of the Catalan Atlas, an inked coast
// with an azure band on the sea side (as on the portolan charts), gold borders with a red rule,
// rubric (red) blackletter names, no fills.

const INK = '#2a1c14';
const VELLUM = '#eedfc0';
const RUBRIC = '#a3201b';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** Era definition for `buildEraStyle`. */
export default {
  id: 'mappa',
  palette: {
    land: VELLUM,
    sea: '#5f8f86',
    ink: INK,
    coast: '#7a5a22',
    river: '#4f7f78',
    border: '#b08a2e',
    label: RUBRIC,
    labelHalo: VELLUM,
    fills: null,
  },
  fonts: { names: 'UnifrakturMaguntia Regular', cities: 'EB Garamond Italic' },
  nameCase: 'none',
  seaPattern: 'mappa:sea',
  borderWidth: 1.2,
  extraLayers: () => [
    {
      // Gold leaf touch: a thin red rule on the main gold border lines, as on illuminated maps.
      id: 'mappa-border-rule', above: 'borders-end', type: 'line', source: 'borders-end',
      filter: ['all', ['==', ['get', 'k'], 'line'], ['>', ['get', 'p'], 1]],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': RUBRIC, 'line-width': 0.5, 'line-opacity': 0.8 },
    },
    {
      // An azure band on the sea side of each coast (water rings are clockwise, so a positive
      // offset is inside the water polygon). Only the sea: on lakes it is a smudge.
      id: 'mappa-coast-band', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#27509a', 'line-width': 4, 'line-offset': 2, 'line-opacity': 0.45, 'line-blur': 1 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'mappa-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': INK, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.4] },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: VELLUM, ring: RUBRIC },
};
