// "Pictorial" era style (1900-1999): "La Carta del Atlantico", MacDonald Gill.
// A strong blue sea, cream land, bright flat country tints, cream names on red ribbons.

const INK = '#1d2433';
const CREAM = '#f4e6c3';

/** Era definition for `buildEraStyle`. */
export default {
  id: 'pictorial',
  palette: {
    land: CREAM,
    sea: '#6fa8c9',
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
  seaPattern: null,
  borderWidth: 0.9,
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: CREAM },
};
