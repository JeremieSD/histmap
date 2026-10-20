// Map style eras (era-styles spec): which atlas look the globe wears for a given year.

/** In order; an era runs up to (not including) `until`. `title` is the cartouche text. */
export const ERAS = [
  { id: 'ptolemaic', until: 500, title: 'Orbis Terrarum' },
  { id: 'mappa', until: 1500, title: 'Mappa Mundi' },
  { id: 'blaeu', until: 1800, title: 'Nova Totius Terrarum Orbis Tabula' },
  { id: 'imperial', until: 1900, title: 'Atlas of the World' },
  { id: 'pictorial', until: 2000, title: 'A Pictorial Map of the World' },
  { id: 'today', until: null, title: '' },
];

/** The id of the era that contains `year` (astronomical). */
export function eraFor(year) {
  return ERAS.find((e) => e.until === null || year < e.until).id;
}

/** The ids of the eras just before and after `id` (those that exist), in that order. */
export function neighbourEras(id) {
  const i = ERAS.findIndex((e) => e.id === id);
  if (i < 0) return [];
  return [ERAS[i - 1], ERAS[i + 1]].filter(Boolean).map((e) => e.id);
}
