// Marker source and layers (spec 5.4). Plain styling; Plan C changes the look.
import { TOKENS } from './tokens.js';

export const SOURCE_ID = 'items';
export const CIRCLE_LAYER = 'items-circles';
export const LABEL_LAYER = 'items-labels';
export const SELECTED_SOURCE = 'selected';
export const SELECTED_LAYER = 'selected-ring';
export const NO_SELECTION = { type: 'FeatureCollection', features: [] };

export function colorExpression(groups) {
  const e = ['match', ['get', 'g']];
  for (const g of groups) e.push(g.index, g.color);
  e.push('#888888');
  return e;
}

export function withItems(style, pmtilesUrl, groups, filter) {
  const circles = {
    id: CIRCLE_LAYER,
    type: 'circle',
    source: SOURCE_ID,
    'source-layer': 'items',
    filter,
    paint: {
      'circle-color': colorExpression(groups),
      'circle-radius': [
        'interpolate', ['linear'], ['zoom'],
        0, ['interpolate', ['linear'], ['get', 'i'], 0, 1.2, 50, 3],
        6, ['interpolate', ['linear'], ['get', 'i'], 0, 2.5, 50, 5],
        12, ['interpolate', ['linear'], ['get', 'i'], 0, 4, 50, 9],
      ],
      'circle-stroke-width': 0.8,
      'circle-stroke-color': TOKENS.space,
    },
  };
  const labels = {
    id: LABEL_LAYER,
    type: 'symbol',
    source: SOURCE_ID,
    'source-layer': 'items',
    minzoom: 5,
    filter,
    layout: {
      'text-field': ['coalesce', ['get', 'label'], ['get', 'title']],
      'text-font': ['Noto Sans Italic'],
      'text-size': 11,
      'text-offset': [0, 1],
      'text-anchor': 'top',
      'text-optional': true,
    },
    paint: { 'text-color': TOKENS.parchment, 'text-halo-color': TOKENS.space, 'text-halo-width': 1.2 },
  };
  // Gilt ring around the place shown in the info panel.
  const ring = {
    id: SELECTED_LAYER,
    type: 'circle',
    source: SELECTED_SOURCE,
    paint: {
      'circle-radius': 11,
      'circle-color': 'rgba(0, 0, 0, 0)',
      'circle-stroke-color': TOKENS.gilt,
      'circle-stroke-width': 2,
    },
  };
  return {
    ...style,
    sources: {
      ...style.sources,
      [SOURCE_ID]: { type: 'vector', url: `pmtiles://${pmtilesUrl}` },
      [SELECTED_SOURCE]: { type: 'geojson', data: NO_SELECTION },
    },
    layers: [...style.layers, circles, ring, labels],
  };
}
