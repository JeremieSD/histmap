// "Blaeu" era style (1500-1799): Dutch and French atlases (Blaeu, Visscher, Danckerts).
// Cream paper, a light stippled sea with an engraved coast, a hand-coloured watercolour band
// along the inner side of each border instead of a flat fill, and rhumb lines from the compass roses.
import { PLACEMENTS } from '../drawings/placements.js';

const INK = '#2b2118';
const PAPER = '#f3e9d2';
const SEA = '#dfe4d6';
/** Hand-colouring washes (rose, gold, green, blue, orange, violet, olive), one per colour index `c`. */
const WASH = ['#d77f7f', '#e0b84a', '#86ad6c', '#7fa6c4', '#e0955a', '#ad86b5', '#adad5c'];
const OMT = 'openmaptiles';
const OCEAN = ['==', ['get', 'class'], 'ocean'];

/** Rhumb lines run this far (degrees of arc) from each compass rose. */
const RHUMB_LENGTH = 34;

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

/** Era definition for `buildEraStyle`. */
export default {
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
  nameCase: 'upper',
  seaPattern: 'blaeu:sea',
  borderWidth: 0.6,
  extraSources: () => ({ 'blaeu-rhumbs': { type: 'geojson', data: rhumbLines(), lineMetrics: true } }),
  extraLayers: () => [
    {
      // MapLibre's GeoJSON tiler winds outer rings clockwise on screen, so a positive offset
      // (to the right of the ring) puts the band inside each country (checked in a render).
      id: 'blaeu-wash', type: 'line', source: 'borders-areas',
      filter: ['all', ['==', ['get', 'k'], 'area'], ['!=', ['get', 'c'], null]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['to-color', ['at', ['get', 'c'], ['literal', WASH]]],
        'line-width': 6, 'line-offset': 3, 'line-opacity': 0.5, 'line-blur': 1.5,
      },
    },
    {
      // Rhumb lines fade out from the rose, like the faint ruled lines of a sea chart.
      id: 'blaeu-rhumbs', type: 'line', source: 'blaeu-rhumbs', above: 'sea',
      paint: {
        'line-width': ['match', ['get', 'w'], 0, 0.8, 0.5],
        'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(43, 33, 24, 0.55)', 1, 'rgba(43, 33, 24, 0)'],
      },
    },
    {
      // A hand-coloured green-blue band on the sea side of each coast (vector tile rings are
      // clockwise too, so a positive offset is inside the water polygon). Only the sea: on small
      // lakes the band is a dark smudge.
      id: 'blaeu-coast-wash', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#7fa39a', 'line-width': 7, 'line-offset': 3.5, 'line-opacity': 0.45, 'line-blur': 3 },
    },
    {
      // Engraved water lines that follow the coast (the plain coast outline is lost with fill-pattern).
      id: 'blaeu-coast-ripple', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 2,
      filter: OCEAN,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': INK, 'line-width': 0.4, 'line-offset': 3.5, 'line-opacity': 0.35 },
    },
    {
      // From zoom 1: a line on the zoom 0 water tile needs more vertices than one bucket segment holds.
      id: 'blaeu-coast', type: 'line', source: OMT, 'source-layer': 'water', above: 'sea', minzoom: 1,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#3d3022', 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 5, 1.1] },
    },
  ],
  look: { stroke: INK, strokeWidth: 1.5, label: INK, halo: PAPER, ring: '#a3262a' },
};
