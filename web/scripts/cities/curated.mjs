// The checked city name table (spec 4.3): for the most important cities, the name that the controlling
// state used in each period, in its established Latin-letter form, plain letters. One file per region.
import asiaAfricaAmericas from './curated/asia-africa-americas.mjs';
import europeWestAsia from './curated/europe-westasia.mjs';

/** `[{ qid, names: [{ from, to, name, by }] }]`: astronomical years, inclusive, `to` null = open end;
 *  `by` names the controlling state (for review). */
export const CURATED = [...europeWestAsia, ...asiaAfricaAmericas];
