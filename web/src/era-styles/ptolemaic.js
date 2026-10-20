// "Ptolemaic" era style (up to 499): Renaissance copies of Ptolemy's Geography and the Tabula
// Peutingeriana. Warm papyrus, a pale faded sea with a few pen ripples, a brown pen coast with a
// faint wash on the sea side, the graticule of meridians and parallels, brown-black ink, red-ink
// Roman capitals, no fills.
import { graticule } from './lines.js';

const INK = '#3b2a1a';
const PAPYRUS = '#e8d3a2';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];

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
  seaPattern: 'ptolemaic:sea',
  borderWidth: 0.8,
  extraSources: () => ({ 'ptolemaic-graticule': { type: 'geojson', data: graticule() } }),
  extraLayers: () => [
    {
      // Ptolemy's meridians and parallels: thin, faint pen lines over land and sea.
      id: 'ptolemaic-graticule', type: 'line', source: 'ptolemaic-graticule', above: 'sea',
      paint: { 'line-color': INK, 'line-width': 0.5, 'line-opacity': ['match', ['get', 'm'], 1, 0.22, 0.28] },
    },
    {
      // A faint wash on the sea side of each coast (water rings are clockwise, so a positive
      // offset is inside the water polygon). Only the sea: on lakes it is a smudge.
      id: 'ptolemaic-coast-wash', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#9aa284', 'line-width': 6, 'line-offset': 3, 'line-opacity': 0.45, 'line-blur': 3 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'ptolemaic-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#5a3d22', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 5, 1.2] },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPYRUS, ring: '#9e2a1c' },
};
