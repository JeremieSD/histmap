// Province names of the today strategy map (Plan H, spec goal 3): the provinces of `provinces.json`
// with their local name in a year, and the English name for the hover text. The size and the zoom-4 rule of
// the names are shared with the historical provinces of the older eras (Plan J, era-styles/build.js), which
// show a name only from the zoom at which it has room (PROVINCE_FIT_ZOOMS).
// `noLabelQids` lists the marker items that get no marker label because a map name names them.

/** The fontstack of the province names: an italic serif, below the Roman capitals of the country names. */
export const PROVINCE_FONT = 'EB Garamond Italic';

/** Province name size by area (km²) at zoom 5, as [area, px] stops: 11 px (a little above the 10 px city names)
 *  for small provinces, 15.5 px for the largest, so below most country names; larger closer in, as the country
 *  names. The historical provinces build reads the stops to measure the names (scripts/historical-provinces). */
export const PROVINCE_SIZE_BY_AREA = [[0, 11], [20000, 11.5], [100000, 13], [500000, 14.5], [1500000, 15.5]];
/** The factor of that size by zoom, as [zoom, factor] stops: 0.9 times at zoom 4, 1.4 times at zoom 8. */
export const PROVINCE_SIZE_BY_ZOOM = [[4, 0.9], [5, 1], [8, 1.4]];
const PROVINCE_BY_AREA = ['interpolate', ['linear'], ['get', 'area'], ...PROVINCE_SIZE_BY_AREA.flat()];
/** `PROVINCE_BY_AREA` by zoom, times the factor of `PROVINCE_SIZE_BY_ZOOM`.
 *  why: a factor of 1 is not written, as the style always had it (the today style stays as it was) */
export const PROVINCE_SIZE = ['interpolate', ['linear'], ['zoom'],
  ...PROVINCE_SIZE_BY_ZOOM.flatMap(([zoom, factor]) => [zoom, factor === 1 ? PROVINCE_BY_AREA : ['*', factor, PROVINCE_BY_AREA]])];
/** A large province: from 40,000 km². */
export const PROVINCE_LARGE = ['>=', ['get', 'area'], 40000];
/** Large provinces show from zoom 4, all from zoom 5. */
export const PROVINCE_FROM = ['step', ['zoom'], false, 4, PROVINCE_LARGE, 5, true];
/** The zooms at which the historical provinces build tests a name for room (Plan J): it gives each name, for each
 *  lettering of PROVINCE_LETTERINGS, the first of them at which its text box has room, and the names layer of an
 *  older era shows the name from the zoom of its own lettering. */
export const PROVINCE_FIT_ZOOMS = [4, 5, 6, 7, 8];
/**
 * The lettering of the historical province names in each older era that draws them (Plan J), by era: the fontstack
 * `font`, capitals (`upper`), the letter spacing (`spacing`, em), and `fit`, the property of a province name that
 * holds the first zoom at which the name has room in this lettering. The era styles take their lettering from here
 * (ptolemaic.js, mappa.js; blaeu.js, imperial.js and pictorial.js take that of mappa), and the historical
 * provinces build measures the names with it.
 */
export const PROVINCE_LETTERINGS = {
  ptolemaic: { font: 'Cinzel Regular', upper: true, spacing: 0.18, fit: 'fz_ptolemaic' },
  mappa: { font: 'EB Garamond Italic', upper: false, spacing: 0.06, fit: 'fz_mappa' },
};
/** The width (em) at which MapLibre breaks a historical province name into lines (`text-max-width`). */
export const PROVINCE_NAME_MAX_WIDTH = 7;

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
