// "Imperial atlas" era style (1800-1899): Victorian and German school atlases (Stieler, Johnston).
// Pale pastel fills per ruler, fine steel-engraved lines, hachured coasts, a pale blue sea.

const INK = '#1f2430';
const PAPER = '#f4efe2';
const COAST = '#2f4a5a';

/** Era definition for `buildEraStyle`. */
export default {
  id: 'imperial',
  palette: {
    land: PAPER,
    sea: '#cadde3',
    ink: INK,
    coast: COAST,
    river: '#4a7da0',
    border: '#3a3530',
    label: INK,
    labelHalo: PAPER,
    // Pink, yellow, green, apricot, lilac, blue, buff.
    fills: ['#f0a8a0', '#f3d27a', '#b4d69a', '#f2b98a', '#c9b0dc', '#a9c8e8', '#dcc79a'],
  },
  fonts: { names: 'Cormorant Garamond SemiBold', cities: 'EB Garamond Regular' },
  nameCase: 'upper',
  seaPattern: null,
  borderWidth: 0.5,
  extraLayers: () => [
    {
      // Hachured coast: short engraved ticks on the sea side of each coast.
      id: 'imperial-coast-hachure', above: 'sea', type: 'line', source: 'openmaptiles', 'source-layer': 'water',
      paint: { 'line-color': COAST, 'line-width': 3, 'line-offset': 1.5, 'line-dasharray': [0.15, 0.6], 'line-opacity': 0.55 },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER },
};
