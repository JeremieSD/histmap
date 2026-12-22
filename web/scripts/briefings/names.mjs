// The names of a country in the articles and lists of Wikipedia.
import { COUNTRY_LIST } from './countries.mjs';

const ALIASES = {
  'dr-congo': ['Democratic Republic of the Congo', 'DR Congo'], congo: ['Republic of the Congo', 'Republic of Congo'],
  'ivory-coast': ['Ivory Coast', "Côte d'Ivoire"], myanmar: ['Myanmar', 'Burma'], 'east-timor': ['East Timor', 'Timor-Leste'],
  palestine: ['Palestine', 'Gaza Strip', 'West Bank'], 'united-kingdom': ['United Kingdom', 'Northern Ireland'],
  'united-states': ['United States'], micronesia: ['Micronesia'], georgia: ['Georgia'], ireland: ['Republic of Ireland', 'Ireland'],
  'saint-vincent': ['Saint Vincent and the Grenadines'], 'sao-tome-and-principe': ['São Tomé and Príncipe'], turkey: ['Turkey', 'Türkiye'],
};

/** "the Czech Republic" -> "Czech Republic". */
export const short = (c) => c.inName.replace(/^the /, '');
export const namesOf = (c) => ALIASES[c.id] ?? [...new Set([c.title.replace(/ \(.*\)$/, ''), short(c), c.name])];

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Niger" is not "Nigeria", "Guinea" is not "Guinea-Bissau" or "Papua New Guinea", "Congo" is not "DR Congo", "Sudan" is not "South Sudan".
const testOf = new Map(COUNTRY_LIST.map((c) => [c.id, new RegExp(`(?<!\\p{L}|New |Equatorial |South |Democratic |Democratic Republic of the |New South )(?:${namesOf(c).map(literal).join('|')}|\\{\\{${c.iso3}\\}\\})(?!\\p{L}|-Bissau)`, 'u')]));
export const mentions = (c, text) => testOf.get(c.id).test(text ?? '');
export const count = (c, text) => (text.match(new RegExp(testOf.get(c.id).source, 'gu')) ?? []).length;
