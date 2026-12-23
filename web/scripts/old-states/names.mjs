// What the globe opens at a click on each name of the border data (public/briefings/states/map.json).
import { countryPageId, slugOf } from '../../src/countries/ids.js';
import { LINEAGES, NAME_LINEAGE, isPeople } from '../../src/era-styles/identity.js';
import { COUNTRY_LIST } from '../briefings/countries.mjs';
import { SNAPSHOTS, polygonsIn } from '../briefings/history/areas.mjs';
import { labelOf } from '../briefings/history/names.mjs';
import { STATES, inOrder, namesOf, parseList } from './list.mjs';

/** The country on the land of a colony or a province, and older names of a country: `country: name; name; ...`. The lineage of a colony
 *  (src/era-styles/identity.js) is the state that ruled it, but a reader who clicks on British Ceylon wants Sri Lanka. */
const LAND_OF = `
sri-lanka: British Ceylon; Dutch Ceylon; Ceylon (Dutch); Portuguese Ceylon
kenya: British East Africa
ghana: British Gold Coast; Dutch Gold Coast
guyana: British Guiana; Guyana (Netherlands)
suriname: Dutch Guiana
somalia: British Somaliland; Italian Somaliland
djibouti: French Somaliland
congo: Congo (France)
dr-congo: Zaire
taiwan: Dutch Formosa
algeria: French Algeria
cameroon: French Cameroons; Kamerun; Cameroon
united-states: French Louisiana; Florida (Spain); Florida; New Netherland; New Sweden
namibia: German South-West Africa
germany: Germany (France); Germany (UK)
ethiopia: Harer (Egypt)
dominican-republic: Hispaniola (Spain); Santo Domingo (Spain)
australia: Northern Territory (UK); Queensland (UK); South Australia (UK); Western Australia (UK); Victoria (UK)
poland: Republic of Kraków
equatorial-guinea: Spanish Guinea
morocco: Spanish Morocco
libya: Tripolitana (UK Lybia); Cyraneica (UK Lybia); Kingdom of Libya
mexico: Viceroyalty of New Spain
peru: Viceroyalty of Peru
colombia: Viceroyalty of New Granada
gabon: French Africa@1846..1878[8,-3,12,3]
south-africa: Dutch settlements
indonesia: Dutch Guinea
china: Communist Party of China; Xinjiang
tanzania: Tanzania, United Republic of
botswana: Botswana
iraq: Kingdom of Iraq; Mesopotamia (GB)
denmark: Kingdom of Denmark
mozambique: Portuguese East Africa
angola: Estado Novo
oman: Mascat; Muscat; Sultanate of Muscat and Oman; Trucial Oman
united-arab-emirates: Trucial States
zambia: Northern Rhodesia
zimbabwe: Zimbabwe
guinea-bissau: Portuguese Guinea
laos: Kingdom of Laos
canada: Dominion of Newfoundland; Quebec
saudi-arabia: Arabia (Nejd); Arabia
afghanistan: Mujahideen
argentina: United Provinces of the Río de la Plata
malaysia: Malaya
yemen: British Protectorate; Mahra
`;
/** Names that say nothing about one country. */
const NO_COUNTRY = new Set(['British Overseas Territories', 'English territory', 'Italian Africa', 'German Africa', 'French Africa', 'First French colonial empire', 'French India', 'Spanish Sahara', 'Spanish Nationalists', 'South Russia']);
const COUNTRY = new Map(COUNTRY_LIST.flatMap((c) => [c.name, c.title, c.inName].filter(Boolean).map((n) => [slugOf(n), c.id])));
/** The country of today that a name means: its own name, "Algeria (France)", or an older name of the same state. */
function countryOfName(name, label) {
  const own = label && COUNTRY.get(slugOf(label.replace(/ \([^()]*\)$/, '')));
  if (own) return own;
  if (countryPageId(name)) return countryPageId(name);
  const { modern } = LINEAGES[NAME_LINEAGE[name]] ?? {};
  return modern ? countryPageId(modern) : null;
}

/** @param {Set<string>} written the ids of the states that have a page; the others open their article */
export function mapNames(written) {
  const out = namesOf(STATES.map((s) => (s.id && !written.has(s.id) ? { ...s, id: null } : s)));
  const lands = parseList(LAND_OF.trim().split('\n').map((l) => l.replace(/^([a-z-]+): (.*)$/, '$1 | $1 | x | $2')).join('\n'));
  for (const { id, names } of lands) for (const n of names) (out[n.name] ??= []).push([`country/${id}`, null, n.from, n.to, n.box]);
  const labels = new Map(); // name -> label -> number of snapshots
  for (const year of SNAPSHOTS) {
    for (const { name, label } of new Map(polygonsIn(year).filter((p) => p.name).map((p) => [p.name, { name: p.name, label: labelOf(p) }])).values()) {
      const count = labels.get(name) ?? labels.set(name, new Map()).get(name);
      count.set(label, (count.get(label) ?? 0) + 1);
    }
  }
  for (const [name, count] of labels) {
    if (out[name]?.some(([, , from, , box]) => from === null && !box) || isPeople(name) || NO_COUNTRY.has(name)) continue;
    const country = countryOfName(name, [...count].sort((a, b) => b[1] - a[1])[0][0]);
    if (country) (out[name] ??= []).push([`country/${country}`, null, null, null, null]);
  }
  for (const list of Object.values(out)) inOrder(list);
  return Object.fromEntries(Object.entries(out).filter(([name]) => labels.has(name)).sort(([a], [b]) => (a < b ? -1 : 1)));
}
