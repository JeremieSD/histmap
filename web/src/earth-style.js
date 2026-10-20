// "Celestial atlas" Earth base map on the OpenFreeMap vector tiles (OpenMapTiles schema).
// OpenMapTiles has no land layer: the background is the land, water is drawn on top.
import { GLYPHS_URL } from './config.js';
import { SKY, TOKENS as T } from './tokens.js';

const SRC = 'openmaptiles';
const name = ['coalesce', ['get', 'name:en'], ['get', 'name']];

/** The OpenFreeMap vector tile source; the era styles use it too (as source `openmaptiles`). */
export const OPENMAPTILES = {
  type: 'vector',
  url: 'https://tiles.openfreemap.org/planet',
  attribution: '© OpenStreetMap contributors, OpenFreeMap',
};

/** The "Celestial atlas" style with modern borders and names (other globes' look; kept for compatibility). */
export function atlasEarthStyle() {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: { [SRC]: { ...OPENMAPTILES } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': T.land } },
      {
        id: 'ice', type: 'fill', source: SRC, 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': T.ice, 'fill-opacity': 0.45 },
      },
      // fill-outline draws the coasts; edges clipped at tile borders lie in the tile buffer, so no seams.
      { id: 'water', type: 'fill', source: SRC, 'source-layer': 'water', paint: { 'fill-color': T.water, 'fill-outline-color': T.gilt } },
      {
        id: 'rivers', type: 'line', source: SRC, 'source-layer': 'waterway', minzoom: 5,
        paint: { 'line-color': T.water, 'line-width': 0.8 },
      },
      {
        id: 'borders', type: 'line', source: SRC, 'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': T.gilt, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 6, 1.2], 'line-opacity': 0.75 },
      },
      {
        id: 'country-labels', type: 'symbol', source: SRC, 'source-layer': 'place',
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 10,
          'text-transform': 'uppercase', 'text-letter-spacing': 0.18,
        },
        paint: { 'text-color': T.parchment, 'text-opacity': 0.7, 'text-halo-color': T.land, 'text-halo-width': 1 },
      },
      {
        id: 'city-labels', type: 'symbol', source: SRC, 'source-layer': 'place', minzoom: 4,
        filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 10 },
        paint: { 'text-color': T.ink, 'text-halo-color': T.land, 'text-halo-width': 1 },
      },
    ],
  };
}
