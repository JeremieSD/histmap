// Province names of the today strategy map (Plan H, spec goal 3): the provinces of `provinces.json`
// with their local name in a year, and the English name for the hover text. The size and the zoom rule of
// the names are shared with the historical provinces of the older eras (Plan J, era-styles/build.js).
// `noLabelQids` lists the marker items that get no marker label because a map name names them.

/** The fontstack of the province names: an italic serif, below the Roman capitals of the country names. */
export const PROVINCE_FONT = 'EB Garamond Italic';

/** Province name size by area (km²) at zoom 5: 11 px (a little above the 10 px city names) for small
 *  provinces, 15.5 px for the largest, so below most country names; larger closer in, as the country names. */
const PROVINCE_BY_AREA = ['interpolate', ['linear'], ['get', 'area'], 0, 11, 20000, 11.5, 100000, 13, 500000, 14.5, 1500000, 15.5];
/** `PROVINCE_BY_AREA` by zoom: 0.9 times at zoom 4, 1.4 times at zoom 8. */
export const PROVINCE_SIZE = ['interpolate', ['linear'], ['zoom'], 4, ['*', 0.9, PROVINCE_BY_AREA], 5, PROVINCE_BY_AREA, 8, ['*', 1.4, PROVINCE_BY_AREA]];
/** Large provinces (from 40,000 km²) show from zoom 4, all from zoom 5. */
export const PROVINCE_FROM = ['step', ['zoom'], false, 4, ['>=', ['get', 'area'], 40000], 5, true];

/** True when `year` lies in the range `r` (`from`/`to` included; null is an open end). */
const covers = (r, year) => (r.from === null || r.from <= year) && (r.to === null || year <= r.to);

/**
 * The province labels for `year`: a point feature with `name` (local), `en` (English) and `area` (km²)
 * for each province whose name range contains `year`; the others are left out.
 */
export function provincesFor(provinces, year) {
  const features = [];
  for (const p of provinces) {
    const name = p.names.find((r) => covers(r, year))?.name;
    if (!name) continue;
    features.push({
      type: 'Feature',
      properties: { name, en: p.en, area: p.area },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** The provinces of a loaded `provinces.json`: one without a `names` list is dropped; a file that is not a list gives none. */
export function parseProvinces(json) {
  return Array.isArray(json) ? json.filter((p) => Array.isArray(p?.names)) : [];
}

/** The QIDs of the provinces as whole numbers ("Q219" → 219), each once: the marker items have number QIDs. */
export function qidNumbers(provinces) {
  const out = new Set();
  for (const p of provinces) {
    const m = /^Q(\d+)$/.exec(p?.id ?? '');
    if (m) out.add(Number(m[1]));
  }
  return [...out];
}

/**
 * The QIDs (whole numbers, each once, in a new list) of the marker items that get no label in a style of `era`:
 * in a quiet look, the `states` (the country names name them) and the provinces (the province names name them):
 * `provinces` (provinces.json) in the today era, `historical` (historical-provinces.json, Plan J) in an older
 * era. A look that is not quiet, and no era style, gives none. Each QID is there once: the branch labels of
 * the `match` of the marker label (items-layer.js labelText) must be unique.
 */
export function noLabelQids(era, quiet, { states, provinces, historical }) {
  if (!quiet || !era) return [];
  return [...new Set([...states, ...(era === 'today' ? provinces : historical)])];
}
