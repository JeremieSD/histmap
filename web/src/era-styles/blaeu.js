// "Blaeu" era style (1500-1799): Dutch and French atlases (Blaeu, Visscher, Danckerts).
// Cream paper, a light sea, fine engraved lines, and a hand-coloured watercolour band
// along the inner side of each border instead of a flat fill.

const INK = '#2b2118';
const PAPER = '#f3e9d2';
/** Hand-colouring washes (rose, gold, green, blue, orange, violet, olive), one per colour index `c`. */
const WASH = ['#d77f7f', '#e0b84a', '#86ad6c', '#7fa6c4', '#e0955a', '#ad86b5', '#adad5c'];

/** Era definition for `buildEraStyle`. */
export default {
  id: 'blaeu',
  palette: {
    land: PAPER,
    sea: '#dde2d6',
    ink: INK,
    coast: '#3d3022',
    river: '#5f8193',
    border: '#4a3a2a',
    label: INK,
    labelHalo: PAPER,
    fills: null,
  },
  fonts: { names: 'Cormorant Garamond SemiBold', cities: 'EB Garamond Italic' },
  nameCase: 'upper',
  seaPattern: null,
  borderWidth: 0.6,
  extraLayers: () => [
    {
      // MapLibre's GeoJSON tiler winds outer rings clockwise on screen, so a positive offset
      // (to the right of the ring) puts the band inside each country (checked in a render).
      id: 'blaeu-wash', type: 'line', source: 'borders-end',
      filter: ['all', ['==', ['get', 'k'], 'area'], ['!=', ['get', 'c'], null]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['to-color', ['at', ['get', 'c'], ['literal', WASH]]],
        'line-width': 6, 'line-offset': 3, 'line-opacity': 0.5, 'line-blur': 1.5,
      },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER },
};
