// Era city names on the base map (city-names spec 4.5): the cities of `cities.json` with their name in a year.

/** True when `year` lies in the range `r` (`from`/`to` included; null is an open end). */
const covers = (r, year) => (r.from === null || r.from <= year) && (r.to === null || year <= r.to);

/**
 * The city labels for `year`: a point feature with `name`, `rank` (and `en`) for each city whose name
 * range contains `year`. Cities with a null name or with no range for `year` are left out.
 */
export function citiesFor(cities, year) {
  const features = [];
  for (const c of cities) {
    const name = c.names.find((r) => covers(r, year))?.name;
    if (!name) continue;
    features.push({
      type: 'Feature',
      // `en`: the English name for the hover text, when cities.json has one.
      properties: c.en ? { name, rank: c.rank, en: c.en } : { name, rank: c.rank },
      geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** The cities of a loaded `cities.json`: a city without a `names` list is dropped; a file that is not a list gives none. */
export function parseCities(json) {
  return Array.isArray(json) ? json.filter((c) => Array.isArray(c?.names)) : [];
}

/** Era city labels show every rank from this zoom, ranks 1–3 before it (era-styles/build.js `CITY_RANKS`;
 *  the marker labels start at zoom 5). */
export const ALL_CITY_RANKS_ZOOM = 6;

/** The cities of `cities` that have an era name in `year`. */
const namedIn = (cities, year) => cities.filter((c) => c.names.find((r) => covers(r, year))?.name);
/** The QIDs (numbers, as `qid` in the tiles) of `cities`. */
const qidsOf = (cities) => [...new Set(cities.map((c) => Number(String(c.id).slice(1))).filter(Number.isInteger))];

/** The QIDs (numbers, as `qid` in the tiles) of the cities of `cities` that have an era name in `year`. */
export function namedQids(cities, year) {
  return qidsOf(namedIn(cities, year));
}

/**
 * The marker label filter: `filter` without the items that are a city of `cities` with an era name in
 * `year` whose era label shows at the zoom, so that the era city name is not hidden by a modern marker
 * label. Below zoom 6 only ranks 1–3 have era labels, so a rank-4 city keeps its marker label there. A
 * city without a name in `year` keeps its marker label. The markers stay. The zoom step is the top
 * level of the expression (MapLibre allows `zoom` only there).
 */
export function withoutCityLabels(filter, cities, year) {
  const named = namedIn(cities, year);
  if (named.length === 0) return filter;
  const without = (qids) => (qids.length ? ['all', filter, ['match', ['get', 'qid'], qids, false, true]] : filter);
  return ['step', ['zoom'], without(qidsOf(named.filter((c) => c.rank <= 3))), ALL_CITY_RANKS_ZOOM, without(qidsOf(named))];
}
