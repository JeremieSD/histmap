// "Mappa mundi" era style (500-1499): Hereford and Ebstorf maps, the Catalan Atlas.
// Vellum land, a green-blue sea, gold borders with a red rule, rubric (red) blackletter names, no fills.

const INK = '#2a1c14';
const VELLUM = '#eedfc0';
const RUBRIC = '#a3201b';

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
  seaPattern: null,
  borderWidth: 1.2,
  extraLayers: () => [
    {
      // Gold leaf touch: a thin red rule on the main gold border lines, as on illuminated maps.
      id: 'mappa-border-rule', above: 'borders-end', type: 'line', source: 'borders-end',
      filter: ['all', ['==', ['get', 'k'], 'line'], ['>', ['get', 'p'], 1]],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': RUBRIC, 'line-width': 0.5, 'line-opacity': 0.8 },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: VELLUM },
};
