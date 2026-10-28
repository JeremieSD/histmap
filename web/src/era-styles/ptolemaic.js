// "Ptolemaic" era style (up to 499): Renaissance copies of Ptolemy's Geography and the Tabula
// Peutingeriana, as a strategy map (Plan I): the painted world in a warm papyrus tone with relief
// shading, each state in a faded tint of its identity colour, and over them a pale faded sea with a
// few pen ripples, a brown pen coast with a faint wash on the sea side, the graticule of meridians and
// parallels, brown-black ink and red-ink Roman capitals.
import { PROVINCE_LETTERINGS } from '../provinces.js';
import { eraTone, identityPaint, seaOpacity } from './identity.js';
import { graticule } from './lines.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#3b2a1a';
const PAPYRUS = '#e8d3a2';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];
const SEA = '#d3d6bd';
/** The sea rule (identity.js eraTone): a blue or grey-green wash at 0.35 on the papyrus read as the pale sea;
 *  such a colour gets 0.6.
 *  why: opacity 0.35, a light tint: the papyrus and its terrain stay the main thing
 *  why: minDeltaE 8, not 10: the bare papyrus is only ΔE00 10.6 from this sea, so a 0.35 wash of any pale
 *  colour sits near 10; with 10, 30% of the colours needed 0.6 and ink steps that brought neighbours together */
const SEA_RULE = { colour: SEA, opacity: () => 0.35, strongOpacity: 0.6, minDeltaE: 8 };

/** The areas with an identity colour (peoples have none). */
const AREA_PAINTED = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

/** Era definition for `buildEraStyle`. */
const DEF = {
  id: 'ptolemaic',
  palette: {
    land: PAPYRUS,
    sea: SEA,
    ink: INK,
    coast: '#6b5032',
    river: '#7f978c',
    border: '#7a5434',
    label: '#9e2a1c',
    labelHalo: PAPYRUS,
    fills: null,
  },
  fonts: { names: 'Cinzel Regular', cities: 'EB Garamond Italic' },
  // why: 0.3 toward the papyrus gives the faded colours of an old copy
  tone: eraTone({ paper: PAPYRUS, ink: INK, mix: 0.3, sea: SEA_RULE }),
  // The opacity of SEA_RULE: 0.35, or 0.6 for a colour that reads as sea at 0.35.
  areaOpacity: seaOpacity(PAPYRUS, SEA_RULE),
  // The sea again over the fills: no colour reaches into the sea.
  seaCover: true,
  nameCase: 'upper',
  seaPattern: 'ptolemaic:sea',
  borderWidth: 0.8,
  archive: terrainArchive,
  landLayers: (ctx) => terrainRaster(ctx, {
    // The painted world in a warm papyrus brown; it fades out before it gets coarse.
    'raster-saturation': -0.7,
    'raster-contrast': 0.2,
    'raster-brightness-min': 0.3,
    // why: brightness-max 0.85: the deserts were white on the papyrus
    'raster-brightness-max': 0.85,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 7, 0],
  }),
  extraSources: (ctx) => ({
    ...terrainSources(ctx),
    'ptolemaic-graticule': { type: 'geojson', data: graticule() },
  }),
  extraLayers: () => [
    // Relief in brown ink over the fills (the same painted terrain as the other eras, not hill symbols).
    hillshade({
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.3, 5, 0.45],
      'hillshade-shadow-color': 'rgba(59, 42, 26, 0.7)',
      'hillshade-highlight-color': 'rgba(248, 236, 205, 0.4)',
      'hillshade-accent-color': 'rgba(59, 42, 26, 0.45)',
    }, 2),
    {
      // Ptolemy's meridians and parallels: thin, faint pen lines over land and sea.
      id: 'ptolemaic-graticule', type: 'line', source: 'ptolemaic-graticule', above: 'old-water-coast',
      paint: { 'line-color': INK, 'line-width': 0.5, 'line-opacity': ['match', ['get', 'm'], 1, 0.22, 0.28] },
    },
    {
      // A faint wash on the sea side of each coast (water rings are clockwise, so a positive
      // offset is inside the water polygon). Only the sea: on lakes it is a smudge.
      id: 'ptolemaic-coast-wash', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#9aa284', 'line-width': 6, 'line-offset': 3, 'line-opacity': 0.45, 'line-blur': 3 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'ptolemaic-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#5a3d22', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 5, 1.2] },
    },
  ],
  // The Roman provinces (Plan J): thin lines and the names in a brown pen ink (not the red of the country
  // names), in spaced Cinzel capitals with a papyrus halo (the lettering of PROVINCE_LETTERINGS, which the
  // province build measures too).
  // why: a dark brown and a full papyrus halo: the first values (ink 90, 61, 34 at 0.85, halo at 0.7) read weakly
  // on the faded purple of Rome (Task 5 screenshots)
  provinces: { ...PROVINCE_LETTERINGS.ptolemaic, ink: 'rgba(56, 37, 20, 0.98)', halo: 'rgba(238, 222, 182, 0.92)' },
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPYRUS, ring: '#9e2a1c', quiet: true, labelsBelow: 'city-labels' },
};

const PAINT = identityPaint(DEF);

export default Object.assign(DEF, {
  // The identity colours by the key `ic` (identity.js identityPaint): the era's tone, band and opacity.
  fillColour: PAINT.colour,
  fillOpacity: PAINT.opacity,
  fillFilter: AREA_PAINTED,
});
