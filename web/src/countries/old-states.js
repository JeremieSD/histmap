// What an area of an old border map is: the page of an old state, the page of a country of today, or an article of Wikipedia. The key is
// its name in the border data, with the years in which it means that. scripts/old-states/ writes public/briefings/states/map.json.

/** @typedef {[page: string | null, article: string | null, from: number | null, to: number | null, box: number[] | null]} Meaning */

/** @param {Record<string, Meaning[]>} names the names of map.json
 *  @param {{ name?: string, year: number, lon?: number, lat?: number }} area `year` = the year of the border snapshot
 *  @returns {{ page: string | null, article: string | null } | null} page = 'state/songhai' or 'country/france' */
export function oldStateAt(names, { name, year, lon, lat }) {
  if (!name || !Object.hasOwn(names, name)) return null;
  const hit = names[name].find(([, , from, to, box]) => (from === null || (year >= from && year <= to)) && (!box || (lon >= box[0] && lat >= box[1] && lon <= box[2] && lat <= box[3])));
  return hit ? { page: hit[0], article: hit[1] } : null;
}
