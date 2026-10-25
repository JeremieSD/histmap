// Map style eras (era-styles spec): which atlas look the globe wears for a given year.

/** In order; an era runs up to (not including) `until`. */
export const ERAS = [
  { id: 'ptolemaic', until: 500 },
  { id: 'mappa', until: 1500 },
  { id: 'blaeu', until: 1800 },
  { id: 'imperial', until: 1900 },
  { id: 'pictorial', until: 2000 },
  { id: 'today', until: null },
];

/** The id of the era that contains `year` (astronomical). */
export function eraFor(year) {
  return ERAS.find((e) => e.until === null || year < e.until).id;
}

/** The ids of the other eras, the nearest to `id` first (at the same distance, the earlier one first). */
export function erasByDistance(id) {
  const i = ERAS.findIndex((e) => e.id === id);
  if (i < 0) return [];
  return ERAS.map((e, j) => ({ id: e.id, d: Math.abs(j - i), j }))
    .filter((e) => e.d > 0)
    .sort((a, b) => a.d - b.d || a.j - b.j)
    .map((e) => e.id);
}

/** The ids of the eras just before and after `id` (those that exist), in that order. */
export function neighbourEras(id) {
  const i = ERAS.findIndex((e) => e.id === id);
  if (i < 0) return [];
  return [ERAS[i - 1], ERAS[i + 1]].filter(Boolean).map((e) => e.id);
}
