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

/** Marker radius (px) by zoom: [zoom, radius of importance 0, radius of importance 50]. */
const RADIUS = [[0, 1.2, 3], [6, 2.5, 5], [12, 4, 9]];

/** The plain marker radius at `zoom` for importance 0 and 50 (linear between the RADIUS stops). */
function radiusAt(zoom) {
  const k = RADIUS.findIndex(([z]) => z > zoom);
  if (k === -1) return RADIUS.at(-1).slice(1);
  const [z0, a0, b0] = RADIUS[k - 1];
  const [z1, a1, b1] = RADIUS[k];
  const t = (zoom - z0) / (z1 - z0);
  return [a0 + t * (a1 - a0), b0 + t * (b1 - b0)];
}

/** Radius by importance at `zoom`, times `scale`. */
const radiusStop = (zoom, scale) => {
  const [a, b] = radiusAt(zoom).map((r) => Math.round(r * scale * 100) / 100);
  return ['interpolate', ['linear'], ['get', 'i'], 0, a, 50, b];
};

/**
 * The quiet look ("map first, markers second", plan H): at low zoom the map reads first. Each entry is
 * [zoom, radius scale, opacity]: the markers are smaller and fainter at low zoom, as in the plain look from zoom 7.
 */
const QUIET_MARKERS = [[2, 0.6, 0.6], [5, 0.65, 0.65], [7, 1, 1]];
/** Quiet look: the lowest importance whose label shows, by zoom (from zoom 7 all labels show). The
 *  importance `i` is the number of Wikipedia language editions (up to about 340; the radius stops at 50). */
export const QUIET_LABELS_FROM = [[5, 150], [6, 65], [7, 0]];
/** Quiet look: label size by zoom (smaller than the province names until zoom 7, as in the plain look from 7). */
const QUIET_LABEL_SIZE = ['interpolate', ['linear'], ['zoom'], 5, 9.5, 7, 11];

const MARKER_NAME = ['coalesce', ['get', 'label'], ['get', 'title']];

/**
 * The marker label text of `look`. Plain look: the label, else the title. Quiet look: empty (no label)
 * below the importance of QUIET_LABELS_FROM for the zoom, and for the items whose QID (a number) is in
 * `noLabel` (states and former states); their markers stay. The zoom step is the result of a `let`,
 * so the name expression is written once.
 */
export function labelText(look, noLabel = []) {
  if (!look.quiet) return MARKER_NAME;
  const name = noLabel.length ? ['match', ['get', 'qid'], noLabel, '', MARKER_NAME] : MARKER_NAME;
  const from = (min) => (min > 0 ? ['case', ['>=', ['get', 'i'], min], ['var', 'name'], ''] : ['var', 'name']);
  const [[, first], ...rest] = QUIET_LABELS_FROM;
  return ['let', 'name', name, ['step', ['zoom'], from(first), ...rest.flatMap(([z, min]) => [z, from(min)])]];
}

/** The QIDs (whole numbers, each once) of a loaded QID list such as `states.json`; anything that is not a list gives none. */
export function parseQids(json) {
  return Array.isArray(json) ? [...new Set(json.filter(Number.isInteger))] : [];
}

/**
 * `style` plus the marker source and layers on top; `look` sets the stroke and label colours (and `ring`,
 * default gilt; `quiet`: the quiet look, see QUIET_MARKERS); `labelFilter` (default `filter`) is the
 * filter of the marker labels; `noLabel` (quiet look only): the QIDs of the items that get no label.
 */
export function withItems(style, pmtilesUrl, groups, filter, look = DARK_LOOK, labelFilter = filter, noLabel = []) {
  const circles = {
    id: CIRCLE_LAYER,
    type: 'circle',
    source: SOURCE_ID,
    'source-layer': 'items',
    filter,
    paint: {
      'circle-color': colorExpression(groups),
      'circle-radius': look.quiet
        ? ['interpolate', ['linear'], ['zoom'],
          ...QUIET_MARKERS.flatMap(([z, scale]) => [z, radiusStop(z, scale)]),
          ...RADIUS.filter(([z]) => z > QUIET_MARKERS.at(-1)[0]).flatMap(([z]) => [z, radiusStop(z, 1)])]
        : ['interpolate', ['linear'], ['zoom'], ...RADIUS.flatMap(([z]) => [z, radiusStop(z, 1)])],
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
      'text-field': labelText(look, noLabel),
      'text-font': ['Noto Sans Italic'],
      'text-size': 11,
      'text-offset': [0, 1],
      'text-anchor': 'top',
      'text-optional': true,
    },
    paint: { 'text-color': look.label, 'text-halo-color': look.halo, 'text-halo-width': 1.2 },
  };
  if (look.quiet) {
    const opacity = ['interpolate', ['linear'], ['zoom'], ...QUIET_MARKERS.flatMap(([z, , o]) => [z, o])];
    circles.paint['circle-opacity'] = opacity;
    circles.paint['circle-stroke-opacity'] = opacity;
    labels.layout['text-size'] = QUIET_LABEL_SIZE;
    labels.layout['symbol-sort-key'] = ['-', ['get', 'i']]; // the most important labels are placed first
    labels.paint['text-opacity'] = ['interpolate', ['linear'], ['zoom'], 5, 0.8, 7, 1];
  }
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
