// "Mappa mundi" era style (500-1499): Hereford and Ebstorf maps, the Catalan Atlas, as a strategy map
// (Plan I): the painted world in a vellum tone with relief shading, each state in a tint of its identity
// colour, gold borders with a red rule over the colours, and over them a green-blue sea with the regular
// wave lines of the Catalan Atlas, an inked coast with an azure band on the sea side (as on the portolan
// charts), and rubric (red) blackletter names.
import { PROVINCE_LETTERINGS } from '../provinces.js';
import { eraTone, identityPaint, seaOpacity } from './identity.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#2a1c14';
const VELLUM = '#eedfc0';
const RUBRIC = '#a3201b';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
const SEA = '#5f8f86';
/** The sea rule (identity.js eraTone): no colour reads as this dark green sea today; the rule keeps it so. */
const SEA_RULE = { colour: SEA, opacity: () => 0.4, strongOpacity: 0.6, minDeltaE: 10 };

/** The areas with an identity colour (peoples have none). */
const AREA_PAINTED = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

/** Era definition for `buildEraStyle`. */
const DEF = {
  id: 'mappa',
  palette: {
    land: VELLUM,
    sea: SEA,
    ink: INK,
    coast: '#7a5a22',
    river: '#4f7f78',
    border: '#b08a2e',
    label: RUBRIC,
    labelHalo: VELLUM,
    fills: null,
  },
  fonts: { names: 'UnifrakturMaguntia Regular', cities: 'EB Garamond Italic' },
  // why: 0.2 toward the vellum keeps the strong colours of the illuminators
  tone: eraTone({ paper: VELLUM, ink: INK, mix: 0.2, sea: SEA_RULE }),
  areaOpacity: seaOpacity(VELLUM, SEA_RULE),
  // The sea again over the fills: no colour reaches into the sea.
  seaCover: true,
  nameCase: 'none',
  seaPattern: 'mappa:sea',
  borderWidth: 1.2,
  archive: terrainArchive,
  landLayers: (ctx) => terrainRaster(ctx, {
    // The painted world in a vellum tone; it fades out before it gets coarse.
    'raster-saturation': -0.55,
    'raster-contrast': 0.25,
    'raster-brightness-min': 0.25,
    // why: brightness-max 0.85: the deserts and the ice were white on the vellum
    'raster-brightness-max': 0.85,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.75, 7, 0],
  }),
  extraSources: (ctx) => terrainSources(ctx),
  extraLayers: () => [
    // Relief in brown ink over the fills (the same painted terrain as the other eras, not hill symbols).
    hillshade({
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.3, 5, 0.45],
      'hillshade-shadow-color': 'rgba(42, 28, 20, 0.7)',
      'hillshade-highlight-color': 'rgba(250, 242, 222, 0.4)',
      'hillshade-accent-color': 'rgba(42, 28, 20, 0.45)',
    }, 2),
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
      id: 'mappa-coast-band', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#27509a', 'line-width': 4, 'line-offset': 2, 'line-opacity': 0.45, 'line-blur': 1 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'mappa-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': INK, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.4] },
    },
  ],
  // The Roman provinces (Plan J): thin lines and the names in dark ink, in the italic of the city names (not
  // the rubric blackletter of the country names), with a vellum halo (the lettering of PROVINCE_LETTERINGS,
  // which the province build measures too).
  // why: as in the Ptolemaic era, a darker ink and a fuller halo than the first values (0.8 and 0.7)
  provinces: { ...PROVINCE_LETTERINGS.mappa, ink: 'rgba(34, 22, 14, 0.95)', halo: 'rgba(242, 230, 204, 0.92)' },
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: VELLUM, ring: RUBRIC, quiet: true, labelsBelow: 'city-labels' },
};

const PAINT = identityPaint(DEF);

export default Object.assign(DEF, {
  // The identity colours by the key `ic` (identity.js identityPaint): the era's tone, band and opacity.
  fillColour: PAINT.colour,
  fillOpacity: PAINT.opacity,
  fillFilter: AREA_PAINTED,
});
