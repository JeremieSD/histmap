// Identity colours of the historical border areas (Plan I, spec 2.2, 5 and 5a): every area gets one colour
// by its `name` and `ruler`, the same in all years, as in strategy games (France blue in 1400 and 2024).
// The colour comes from, in order:
//  1. the lineage of the area's ruler (RULER_LINEAGE), so the parts of an empire share its colour;
//  2. the modern table (countries.js) entry of the ruler, when the ruler is not the area itself and the
//     entry is not disputed: a colony takes its ruler's colour ("Cuba (Spain)" -> Spain's yellow, Malawi
//     under the United Kingdom -> British red);
//  3. the lineage of the area's name (NAME_LINEAGE: Kingdom of France -> France's blue);
//  4. the modern table entry of the name, when it is not disputed;
//  5. else a computed colour from COMPUTED, stable for the key (ruler, else name) in all years.
// A lineage has its own colour or takes the colour of a modern state (`modern`, no copy of the hex).
// Peoples (peoples.js) get no identity: only the terrain shows (isPeopleArea; a people under a state ruler
// takes the ruler's colour).
// Neighbours: areas that touch in any snapshot before 2000 must differ by MIN_NEIGHBOUR_DELTA_E (CIEDE2000,
// checked in test/unit/identity.test.js). Famous colours win: a computed colour that is too close to a
// neighbour takes another palette slot (colour-repairs.json, written by scripts/colours/repair.mjs).
import { COUNTRIES, countryOf } from './countries.js';
import { PEOPLES } from './peoples.js';
import REPAIRS from './colour-repairs.json' with { type: 'json' };

/** Lineage id -> its own colour, or `modern`: the COUNTRIES key whose colour it takes. Filled in task 5.
 *  @type {Record<string, { colour?: string, modern?: string }>} */
export const LINEAGES = {
  france: { modern: 'France' }, // why: bleu de France from the Capetians on (spec 2.2 example)
  malawi: { colour: '#ea5d53' }, // why: Malawi red (modern #ce1126) at the same hue, lighter and less saturated: the full red is too close to the British red and Portuguese crimson of its colonial neighbours (1964-1999)
};

/** Border `ruler` -> lineage id. @type {Record<string, string>} */
export const RULER_LINEAGE = {};

/** Border `name` -> lineage id. @type {Record<string, string>} */
export const NAME_LINEAGE = {
  'Kingdom of France': 'france',
  Malawi: 'malawi',
};

/** Colours for names without an identity: mid-strong tints (CIE L 50-74, chroma 26-42) that read on all
 *  the era papers; every pair is at least ΔE00 10 apart (farthest-point choice over an LCh grid). */
export const COMPUTED = [
  '#a3666f', '#f49eaa', '#cf7069', '#f7a17e', '#b18167', '#a26b35',
  '#dcae6a', '#a48850', '#767c2f', '#a3a374', '#43854b', '#82c687',
  '#0d8676', '#19b49f', '#4297a1', '#4bc6d4', '#0080ab', '#42a9ea',
  '#5b8dd4', '#9fb5f3', '#6d70b8', '#9a82ad', '#e69edd', '#ad5b8e',
];

/** Identity pairs ('a / b', a < b) that touch with close colours, accepted because both are famous. */
export const ACCEPTED_CLOSE = {
  'Angola (Portugal) / Northern Rhodesia': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Northern Rhodesia': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Nyasaland': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Rhodesia': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Southern Rhodesia': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Swaziland': 'Portuguese crimson and British red: both famous colonial colours',
  'Mozambique (Portugal) / Tanzania, United Republic of': 'Portuguese crimson and British red: both famous colonial colours',
  'Denmark / Kingdom of Norway': 'Dannebrog red and Norwegian flag red; they touch in one snapshot only',
  'Denmark / Germany (UK)': 'Dannebrog red and British red (British zone of Germany, 1945-1949): both famous', // why: the zone takes its ruler's colour
  'Germany (UK) / Kingdom of Belgium': 'Red Devils red and British red (British zone of Germany, 1945-1949): both famous', // why: the zone takes its ruler's colour
  "Hong Kong / People's Republic of China": 'British red (colony) and Chinese red: both famous; ΔE00 10.9, near the limit',
};

/** 32-bit FNV-1a hash of a string (UTF-16 code units). */
export function fnv1a(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Palette slot of a computed key: its repair, else its hash slot. */
const computedIndex = (key) => (Object.hasOwn(REPAIRS, key) ? REPAIRS[key] : fnv1a(key) % COMPUTED.length);

/** Computed colour of a key (ruler, else name). */
export const computedColour = (key) => COMPUTED[computedIndex(key)];

/** True for a border name (or ruler) that is a people, not a state. */
export const isPeople = (name) => PEOPLES.has(name);

/** True for an area without a state, which gets no identity colour: its ruler is a people, or its name is a
 *  people and it has no other ruler. A people under a state ruler (a colony) is that state's land. */
export function isPeopleArea({ name, ruler }) {
  const r = ruler || null;
  if (r && isPeople(r)) return true;
  return isPeople(name) && (!r || r === name);
}

/** The top COUNTRIES key of a name (through `parent`), or null when the name has no usable entry. */
function modernStateOf(name) {
  if (!name || !Object.hasOwn(COUNTRIES, name) || COUNTRIES[name].disputed) return null;
  return COUNTRIES[name].parent ? modernStateOf(COUNTRIES[name].parent) : name;
}

/** Colour and colour source of a lineage. */
function lineage(id) {
  const l = LINEAGES[id];
  if (l.modern) return { colour: countryOf(l.modern).colour, lineage: id, source: `country:${modernStateOf(l.modern)}` };
  return { colour: l.colour, lineage: id, source: `lineage:${id}` };
}

/** Colour and colour source of a modern-table name (not disputed). */
const modern = (key) => ({ colour: countryOf(key).colour, lineage: null, source: `country:${modernStateOf(key)}` });

/** { colour, lineage, source } of an area, or null for a people. `source` names where the colour comes
 *  from (one lineage, one modern state or one computed key): areas with one source share one colour. */
function resolve({ name, ruler }) {
  if (isPeopleArea({ name, ruler })) return null;
  const r = ruler || null;
  if (r && Object.hasOwn(RULER_LINEAGE, r)) return lineage(RULER_LINEAGE[r]);
  if (r && r !== name && modernStateOf(r)) return modern(r);
  if (Object.hasOwn(NAME_LINEAGE, name)) return lineage(NAME_LINEAGE[name]);
  if (modernStateOf(name)) return modern(name);
  const key = r ?? name;
  return { colour: computedColour(key), lineage: null, source: `computed:${key}` };
}

/** Identity colour of a border area by its `name` and `ruler`: { colour, lineage } or null for a people. */
export function identityOf(area) {
  const r = resolve(area);
  return r && { colour: r.colour, lineage: r.lineage };
}

/** Where an area's colour comes from ('lineage:<id>', 'country:<modern state>', 'computed:<key>'), or
 *  null for a people. */
export function identitySourceOf(area) {
  return resolve(area)?.source ?? null;
}
