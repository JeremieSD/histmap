// "Today" era style (2000 on): the Celestial atlas colours (tokens.js) with historical borders
// and names; gilt borders, no fills.
import { DARK_LOOK } from '../items-layer.js';
import { TOKENS as T } from '../tokens.js';

/** Era definition for `buildEraStyle`. */
export default {
  id: 'today',
  palette: {
    land: T.land,
    sea: T.water,
    ink: T.ink,
    coast: T.gilt,
    river: T.water,
    border: T.gilt,
    label: T.parchment,
    labelHalo: T.land,
    fills: null,
  },
  fonts: { names: 'EB Garamond Regular', cities: 'Noto Sans Italic' },
  nameCase: 'upper',
  seaPattern: null,
  borderWidth: 0.6,
  extraLayers: () => [
    {
      id: 'ice', above: 'background', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': T.ice, 'fill-opacity': 0.45 },
    },
  ],
  look: DARK_LOOK,
};
