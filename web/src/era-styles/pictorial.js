// "Pictorial" era style (1900-1999): "La Carta del Atlantico", MacDonald Gill, as a strategy map
// (Plan I): the painted world toned light under bright flat poster tints of the identity colours,
// soft relief, a strong blue sea with wave strokes over them, cream names on red ribbons, and a pale
// band of surf along each coast.
import { deltaE2000 } from './countries.js';
import { eraTone, mixHex } from './identity.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#1d2433';
const CREAM = '#f4e6c3';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
const SEA = '#5f97c2';
/** Fill opacity of most states: the toned painted world shows a little through the poster tints. */
const OPACITY = 0.6;
/** Fill opacity of a colour that reads as sea at OPACITY (a mid blue: France): the full poster colour. */
const STRONG_OPACITY = 0.85;
/** Least CIEDE2000 distance between a fill (at its opacity over the cream) and the sea: the same as
 *  eraTone's distance to the paper, a step a reader sees at once as another colour. */
const SEA_DELTA_E = 10;
/** Most steps toward the ink that `tone` takes to lift a blue off the sea. */
const SEA_STEPS = 6;

/** True when `colour` at `opacity` over the cream is closer than SEA_DELTA_E to the sea. */
const readsAsSea = (colour, opacity) => deltaE2000(mixHex(CREAM, colour, opacity), SEA) < SEA_DELTA_E;

// why: mix 0, the full colours of a poster; only a pale colour is lifted off the cream
const posterTone = eraTone({ paper: CREAM, ink: INK, mix: 0 });

/** The poster tone; a colour that reads as sea at OPACITY gets STRONG_OPACITY (areaOpacity), and, while it
 *  still reads as sea at that, 0.1 more toward the ink (spec 5a: the hue stays, only the lightness moves). */
function tone(hex) {
  let c = posterTone(hex);
  if (!readsAsSea(c, OPACITY)) return c;
  for (let step = 0; step < SEA_STEPS && readsAsSea(c, STRONG_OPACITY); step++) c = mixHex(c, INK, 0.1);
  return c;
}

/** Era definition for `buildEraStyle`. */
export default {
  id: 'pictorial',
  palette: {
    land: CREAM,
    sea: SEA,
    ink: INK,
    coast: '#24405a',
    river: '#3f7fb0',
    border: '#3a2e2a',
    label: '#fdf6e3',
    labelHalo: '#b3261e',
    fills: null,
  },
  fonts: { names: 'Oswald SemiBold', cities: 'Noto Sans Italic' },
  // The identity colours (main.js paintAreas): `fc` the fill, `fo` the opacity; peoples have none.
  fillColour: ['get', 'fc'],
  fillOpacity: ['get', 'fo'],
  fillFilter: ['all', ['==', ['get', 'k'], 'area'], ['has', 'fc']],
  tone,
  // A blue toned off the sea reads as land at either opacity (tested); the others keep OPACITY.
  areaOpacity: (fc) => (readsAsSea(fc, OPACITY) ? STRONG_OPACITY : OPACITY),
  // The sea again over the fills: no colour reaches into the sea.
  seaCover: true,
  nameCase: 'upper',
  namesStyle: 'ribbon',
  nameImage: 'pictorial:ribbon',
  seaPattern: 'pictorial:sea',
  borderWidth: 0.9,
  archive: terrainArchive,
  landLayers: (ctx) => terrainRaster(ctx, {
    // The painted world toned light, so that the tints stay flat; it fades out before it gets coarse.
    'raster-saturation': -0.5,
    'raster-brightness-min': 0.35,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 7, 0],
  }),
  extraSources: (ctx) => terrainSources(ctx),
  extraLayers: () => [
    // Soft relief over the fills: the poster tints stay flat.
    hillshade({
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.25, 5, 0.35],
      'hillshade-shadow-color': 'rgba(29, 36, 51, 0.6)',
      'hillshade-highlight-color': 'rgba(255, 248, 230, 0.35)',
      'hillshade-accent-color': 'rgba(29, 36, 51, 0.35)',
    }, 2),
    {
      // A pale band of surf on the sea side of each coast (water rings are clockwise, so a
      // positive offset is inside the water polygon). Only the sea: on lakes it is a smudge.
      id: 'pictorial-surf', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#cfe4f0', 'line-width': 5, 'line-offset': 2.5, 'line-opacity': 0.6, 'line-blur': 1.5 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'pictorial-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#1f3c5c', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.4] },
    },
  ],
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: CREAM, ring: '#b3261e', quiet: true, labelsBelow: 'city-labels' },
};
