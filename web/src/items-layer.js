// Marker source and layers (spec 5.4). Plain styling; Plan C changes the look.
import { TOKENS } from './tokens.js';

export const SOURCE_ID = 'items';
export const CIRCLE_LAYER = 'items-circles';
export const LABEL_LAYER = 'items-labels';
export const SELECTED_SOURCE = 'selected';
export const SELECTED_LAYER = 'selected-ring';
export const NO_SELECTION = { type: 'FeatureCollection', features: [] };

/** Marker stroke and label colours on the dark Celestial atlas (the default look). */
export const DARK_LOOK = { stroke: TOKENS.space, strokeWidth: 0.8, label: TOKENS.parchment, halo: TOKENS.space };

export function colorExpression(groups) {
  const e = ['match', ['get', 'g']];
  for (const g of groups) e.push(g.index, g.color);
  e.push('#888888');
  return e;
}

/**
 * `style` plus the marker source and layers on top; `look` sets the stroke and label colours (and `ring`,
 * default gilt); `labelFilter` (default `filter`) is the filter of the marker labels.
 */
export function withItems(style, pmtilesUrl, groups, filter, look = DARK_LOOK, labelFilter = filter) {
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
      'circle-stroke-width': look.strokeWidth,
      'circle-stroke-color': look.stroke,
    },
  };
  const labels = {
    id: LABEL_LAYER,
    type: 'symbol',
    source: SOURCE_ID,
    'source-layer': 'items',
    minzoom: 5,
    filter: labelFilter,
    layout: {
      'text-field': ['coalesce', ['get', 'label'], ['get', 'title']],
      'text-font': ['Noto Sans Italic'],
      'text-size': 11,
      'text-offset': [0, 1],
      'text-anchor': 'top',
      'text-optional': true,
    },
    paint: { 'text-color': look.label, 'text-halo-color': look.halo, 'text-halo-width': 1.2 },
  };
  // Ring around the place shown in the info panel (gilt unless the look names a colour).
  const ring = {
    id: SELECTED_LAYER,
    type: 'circle',
    source: SELECTED_SOURCE,
    paint: {
      'circle-radius': 11,
      'circle-color': 'rgba(0, 0, 0, 0)',
      'circle-stroke-color': look.ring ?? TOKENS.gilt,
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
