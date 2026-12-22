// The link from a country name of the "today" map to its page in the Countries tab.
import { COUNTRIES, countryOf } from '../era-styles/countries.js';

/** The id of a country: its file name and its link (`countries.html#dr-congo`). */
export const slugOf = (name) => name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^the-/, '');

/** Names on the maps since 2000 with no page: a former state, and areas that the pages of other countries describe. */
export const NO_PAGE = new Set([
  'Yugoslavia', 'Ichkeria', 'Northern Cyprus', 'Western Sahara', 'Turks and Caicos', 'Anguilla', 'Montserrat', 'Niue',
  'American Samoa', 'Puerto Rico', 'Wallis and Futuna', 'Guadeloupe', 'Martinique', 'Saint Martin', 'Saint Barthelemy',
  'Easter Island', 'French Guiana',
]);

/** The page id of a border name of the map, or null. */
export function countryPageId(borderName) {
  if (!borderName || !Object.hasOwn(COUNTRIES, borderName)) return null;
  const { en } = countryOf(borderName);
  return en && !NO_PAGE.has(en) ? slugOf(en) : null;
}
