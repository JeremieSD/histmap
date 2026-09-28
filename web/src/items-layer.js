// Marker source and layers (spec 5.4). Plain styling; Plan C changes the look.
export const SOURCE_ID = 'items';
export const CIRCLE_LAYER = 'items-circles';
export const LABEL_LAYER = 'items-labels';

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
        0, ['interpolate', ['linear'], ['get', 'i'], 0, 1.5, 50, 4],
        10, ['interpolate', ['linear'], ['get', 'i'], 0, 4, 50, 9],
      ],
      'circle-stroke-width': 0.5,
      'circle-stroke-color': '#000000',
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
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-offset': [0, 1],
      'text-anchor': 'top',
      'text-optional': true,
    },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#000000', 'text-halo-width': 1 },
  };
  return {
    ...style,
    sources: { ...style.sources, [SOURCE_ID]: { type: 'vector', url: `pmtiles://${pmtilesUrl}` } },
    layers: [...style.layers, circles, labels],
  };
}
