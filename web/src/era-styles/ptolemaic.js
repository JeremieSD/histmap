// "Ptolemaic" era style (up to 499): Renaissance copies of Ptolemy's Geography and the Tabula
// Peutingeriana. Warm papyrus, a pale faded sea, brown-black ink, red-ink Roman capitals, no fills.

const INK = '#3b2a1a';
const PAPYRUS = '#e8d3a2';

/** Era definition for `buildEraStyle`. */
export default {
  id: 'ptolemaic',
  palette: {
    land: PAPYRUS,
    sea: '#d3d6bd',
    ink: INK,
    coast: '#6b5032',
    river: '#7f978c',
    border: '#7a5434',
    label: '#9e2a1c',
    labelHalo: PAPYRUS,
    fills: null,
  },
  fonts: { names: 'Cinzel Regular', cities: 'EB Garamond Italic' },
  nameCase: 'upper',
  seaPattern: null,
  borderWidth: 0.8,
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPYRUS },
};
