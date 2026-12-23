// The info panel of a name on an old border map: an old state with its own page, a country of today with its history, or only an
// article of Wikipedia. The table is public/briefings/states/map.json (scripts/old-states/).
import { oldStateAt } from './countries/old-states.js';
import { articleUrl, fetchSummary } from './wiki.js';

/** What a name on the map opens, or null.
 *  @param {{ names: object, pages: Record<string, [string, string?]> }} table map.json
 *  @param {{ name: string, year: number, lon: number, lat: number }} area `year` = the year of the border snapshot
 *  @returns {{ page: string | null, article: string | null, name: string, when: string | null } | null} */
export function stateOf(table, area) {
  const hit = oldStateAt(table.names, area);
  if (!hit) return null;
  if (!hit.page) return { ...hit, name: hit.article, when: null };
  const [name, when = null] = table.pages[hit.page];
  return { ...hit, name, when };
}

/** One line for the pointer: "Ottoman Empire · c. 1299–1922". */
export const stateHover = ({ name, when }) => (when ? `${name} · ${when}` : name);

/** The panel before its text is there. The key takes the place of the item number. */
export function statePanel({ page, article, name, when }) {
  const country = page?.startsWith('country/');
  return {
    qid: page ?? article, heading: name, dates: when ?? '', group: country ? 'A country of today' : 'An old state',
    page: page && { href: `./${page}${country ? '#history' : ''}`, text: country ? `How ${name} got here` : 'How it began, how it ended, and who is there now' },
    articleUrl: page ? null : articleUrl(article),
  };
}

/** The text of the panel. Never throws; null when it did not load. `load(path)` = a file of public/briefings/. */
export async function stateSummary({ page, article }, load) {
  if (!page) return fetchSummary(article);
  try {
    const [kind, id] = page.split('/');
    const file = await load(kind === 'state' ? `states/${id}.json` : `history/${id}.json`);
    return { extract: file.summary ?? file.lead, thumbnail: null, url: file.summary ? file.sources[0].url : null };
  } catch {
    return null;
  }
}
