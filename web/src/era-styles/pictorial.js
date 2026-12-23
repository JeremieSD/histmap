// "Pictorial" era style (1900-1999): "La Carta del Atlantico", MacDonald Gill, as a strategy map
// (Plan I): the painted world toned light under bright flat poster tints of the identity colours,
// soft relief, a strong blue sea with wave strokes over them, cream names on red ribbons, and a pale
// band of surf along each coast.
import { PROVINCE_LETTERINGS } from '../provinces.js';
import { eraTone, identityPaint, seaOpacity } from './identity.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#1d2433';
const CREAM = '#f4e6c3';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
const SEA = '#5f97c2';
/** The sea rule (identity.js eraTone): the strong poster sea is a mid blue, and a blue state (France, the
 *  French colonies in Africa) at the common opacity 0.6 read as sea, and at 0.85 still did by eye. A colour
 *  closer than ΔE00 15 to the sea at 0.6 gets the full poster tint 1 (or keeps 0.6 when that stands farther
 *  from the sea: a mid blue near the sea's own lightness); only while it is still closer than 11 does it go
 *  toward the ink (more ink steps bring the blue states together; tested in identity.test.js). */
const SEA_RULE = { colour: SEA, opacity: () => 0.6, strongOpacity: 1, minDeltaE: 15, inkDeltaE: 11 };

/** The areas with an identity colour (peoples have none). */
const AREA_PAINTED = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

/** Era definition for `buildEraStyle`. */
const DEF = {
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
  // why: mix 0, the full colours of a poster; only a pale colour is lifted off the cream
  tone: eraTone({ paper: CREAM, ink: INK, mix: 0, sea: SEA_RULE }),
  // 1 for a toned colour that reads as sea at 0.6 (unless 0.6 stands farther from it), else 0.6: no fill is
  // closer than ΔE00 11 to the sea at its opacity, and the blue states stand out (tested).
  areaOpacity: seaOpacity(CREAM, SEA_RULE),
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
  // The historical provinces (Plan J): the last Ottoman vilayets and Chinese provinces, up to 1918,
  // in the lettering of the Mappa era (PROVINCE_LETTERINGS: the build measures the names in it, so no third zoom
  // property is needed).
  provinces: { ...PROVINCE_LETTERINGS.mappa, ink: 'rgba(29, 36, 51, 0.95)', halo: 'rgba(244, 230, 195, 0.92)' },
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: CREAM, ring: '#b3261e', quiet: true, labelsBelow: 'city-labels' },
};

const PAINT = identityPaint(DEF);

export default Object.assign(DEF, {
  // The identity colours by the key `ic` (identity.js identityPaint): the era's tone, band and opacity.
  fillColour: PAINT.colour,
  fillOpacity: PAINT.opacity,
  fillFilter: AREA_PAINTED,
});
