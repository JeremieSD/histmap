// Province names of the today strategy map (Plan H, spec goal 3): the provinces of `provinces.json`
// with their local name in a year, and the English name for the hover text.

/** The fontstack of the province names: an italic serif, below the Roman capitals of the country names. */
export const PROVINCE_FONT = 'EB Garamond Italic';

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
