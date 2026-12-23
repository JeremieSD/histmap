// "Blaeu" era style (1500-1799): Dutch and French atlases (Blaeu, Visscher, Danckerts).
// A strategy map in the atlas look (Plan I): the painted world as a brown ink-and-wash drawing on the
// cream paper, relief shading, each state in its identity colour (toned to the paper) with a stronger
// watercolour band along the inner side of its border, and over all of that the light stippled sea with
// an engraved coast and the rhumb lines from the compass roses.
import { PLACEMENTS } from '../drawings/placements.js';
import { PROVINCE_LETTERINGS } from '../provinces.js';
import { eraTone, identityPaint, seaOpacity } from './identity.js';
import { hillshade, terrainArchive, terrainRaster, terrainSources } from './terrain.js';

const INK = '#2b2118';
const PAPER = '#f3e9d2';
const SEA = '#dfe4d6';
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** Rhumb lines run this far (degrees of arc) from each compass rose. */
const RHUMB_LENGTH = 34;

/** Fill opacity of most states: the brown terrain shows through the watercolour. */
const AREA_OPACITY = 0.45;
/** Near-white colours (all channels from 200) are filled more, so that they read as a colour, not as paper. */
const LIGHT_AREA_OPACITY = 0.6;
const isLight = (hex) => [1, 3, 5].every((i) => parseInt(hex.slice(i, i + 2), 16) >= 200);
/** The sea rule (identity.js eraTone): a fill must stand off the pale hatched sea about as far as the bare
 *  paper does (ΔE00 7.1); a colour nearer the sea gets 0.65.
 *  why: minDeltaE 7, not 10: the bare paper itself is only ΔE00 7.1 from this sea */
const SEA_RULE = {
  colour: SEA,
  opacity: (fc) => (isLight(fc) ? LIGHT_AREA_OPACITY : AREA_OPACITY),
  strongOpacity: 0.65,
  minDeltaE: 7,
};

/**
 * The 32 rhumb lines (loxodromes) of each Blaeu-era compass rose, as GeoJSON. Property `w` is 0 for
 * the 8 main winds, 1 for the 8 half winds and 2 for the 16 quarter winds.
 */
export function rhumbLines(placements = PLACEMENTS) {
  const roses = placements.filter((p) => p.subject === 'compass_rose' && p.to >= 1500 && p.from < 1800);
  const features = [];
  for (const { lon, lat } of roses) {
    for (let i = 0; i < 32; i++) {
      const b = (i * 11.25 * Math.PI) / 180;
      const coords = [[lon, lat]];
      let [x, y] = [lon, lat];
      for (let s = 0; s < RHUMB_LENGTH && Math.abs(y) < 75; s += 1) {
        y += Math.cos(b);
        x += Math.sin(b) / Math.cos((y * Math.PI) / 180);
        coords.push([Number(x.toFixed(3)), Number(y.toFixed(3))]);
      }
      features.push({
        type: 'Feature',
        properties: { w: i % 4 === 0 ? 0 : i % 2 === 0 ? 1 : 2 },
        geometry: { type: 'LineString', coordinates: coords },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

/** The areas with an identity colour (peoples have none). */
const AREA_PAINTED = ['all', ['==', ['get', 'k'], 'area'], ['has', 'ic']];

/** Era definition for `buildEraStyle`. */
const DEF = {
  id: 'blaeu',
  palette: {
    land: PAPER,
    sea: SEA,
    ink: INK,
    coast: '#3d3022',
    river: '#5f8193',
    border: '#4a3a2a',
    label: INK,
    labelHalo: PAPER,
    fills: null,
  },
  fonts: { names: 'Cormorant Garamond SemiBold', cities: 'EB Garamond Italic' },
  // why: 0.15 toward the paper keeps the colours strong, as the hand-coloured atlases were
  tone: eraTone({ paper: PAPER, ink: INK, mix: 0.15, sea: SEA_RULE }),
  areaOpacity: seaOpacity(PAPER, SEA_RULE),
  // The sea again over the fills: no colour reaches into the sea.
  seaCover: true,
  nameCase: 'upper',
  seaPattern: 'blaeu:sea',
  borderWidth: 0.6,
  archive: terrainArchive,
  landLayers: (ctx) => terrainRaster(ctx, {
    // The painted world as a brown ink-and-wash drawing on the paper; it fades out before it gets coarse.
    // why: brightness-max 0.85 and opacity 0.65 (not the spike's 1 and 0.85): the deserts were white on the cream paper
    'raster-saturation': -0.5,
    'raster-contrast': 0.35,
    'raster-brightness-min': 0.2,
    'raster-brightness-max': 0.85,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.65, 7, 0],
  }),
  extraSources: (ctx) => ({
    ...terrainSources(ctx),
    'blaeu-rhumbs': { type: 'geojson', data: rhumbLines(), lineMetrics: true },
  }),
  extraLayers: () => [
    // Relief in brown ink over the fills, so the hills show through the colours.
    hillshade({
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 2, 0.35, 5, 0.5],
      'hillshade-shadow-color': 'rgba(60, 42, 24, 0.8)',
      'hillshade-highlight-color': 'rgba(250, 240, 215, 0.4)',
      'hillshade-accent-color': 'rgba(60, 42, 24, 0.5)',
    }, 2),
    {
      // MapLibre's GeoJSON tiler winds outer rings clockwise on screen, so a positive offset
      // (to the right of the ring) puts the band inside each country (checked in a render).
      id: 'blaeu-wash', type: 'line', source: 'borders-areas',
      filter: AREA_PAINTED,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': PAINT.band, 'line-width': 6, 'line-offset': 3, 'line-opacity': 0.75, 'line-blur': 1.5 },
    },
    {
      // Rhumb lines fade out from the rose, like the faint ruled lines of a sea chart.
      id: 'blaeu-rhumbs', type: 'line', source: 'blaeu-rhumbs', above: 'old-water-coast',
      paint: {
        'line-width': ['match', ['get', 'w'], 0, 0.8, 0.5],
        'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(43, 33, 24, 0.55)', 1, 'rgba(43, 33, 24, 0)'],
      },
    },
    {
      // A hand-coloured green-blue band on the sea side of each coast (vector tile rings are
      // clockwise too, so a positive offset is inside the water polygon). Only the sea: on small
      // lakes the band is a dark smudge.
      id: 'blaeu-coast-wash', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#7fa39a', 'line-width': 7, 'line-offset': 3.5, 'line-opacity': 0.45, 'line-blur': 3 },
    },
    {
      // Engraved water lines that follow the coast (the plain coast outline is lost with fill-pattern).
      id: 'blaeu-coast-ripple', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 2,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': INK, 'line-width': 0.4, 'line-offset': 3.5, 'line-opacity': 0.35 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'blaeu-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea-cover', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#3d3022', 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 5, 1.1] },
    },
  ],
  // The historical provinces (Plan J): the Ottoman eyalets, the circles of the Holy Roman Empire and the provinces of the Ming and Qing,
  // in the lettering of the Mappa era (PROVINCE_LETTERINGS: the build measures the names in it, so no third zoom
  // property is needed).
  provinces: { ...PROVINCE_LETTERINGS.mappa, ink: 'rgba(43, 33, 24, 0.95)', halo: 'rgba(243, 233, 210, 0.92)' },
  // The quiet marker look of the today era ("map first, markers second"), in the colours of this era:
  // the marker labels go below the city and country names, so those names are placed first.
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER, ring: '#a3262a', quiet: true, labelsBelow: 'city-labels' },
};

const PAINT = identityPaint(DEF);

export default Object.assign(DEF, {
  // The identity colours by the key `ic` (identity.js identityPaint): the era's tone, band and opacity.
  fillColour: PAINT.colour,
  fillOpacity: PAINT.opacity,
  fillFilter: AREA_PAINTED,
});
