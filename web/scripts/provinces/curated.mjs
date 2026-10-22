// Checked romanized province names (Task 5 of plan H): for states whose labels do not romanize well
// (Arabic, Hebrew, Persian, Thai, Japanese and others) and for labels in a wrong form (genitives,
// adjectives, pinyin for Taiwan). `CURATED_PROVINCES[qid] = [{ from, to, name }]` (years, inclusive;
// null = open). A curated name wins over the Wikidata label in its years. The rows are in region files in
// `curated/`, with the conventions of each region at the top of its file; `curated/needed.json` is the
// list of provinces that the build printed as needing a curated name (2026-10-21).
// `CAPITAL_CITIES[qid]` = the city QID of the capital of a province that is named after it: the test
// checks that the province name agrees with the city's checked name (`../cities/curated/`).
// `CURATED_EN[qid]` = the English name of the hover text where the label gives no proper one (an adjective
// such as "Flemish", or an official long form such as "Brussels-Capital").
import asia from './curated/asia.mjs';
import europe from './curated/europe.mjs';
import westAsiaAfrica from './curated/westasia-africa.mjs';

const rows = [...westAsiaAfrica, ...asia, ...europe];

export const CURATED_PROVINCES = {};
export const CAPITAL_CITIES = {};
export const CURATED_EN = {};
for (const row of rows) {
  if (CURATED_PROVINCES[row.qid]) throw new Error(`curated provinces: ${row.qid} is listed twice`);
  CURATED_PROVINCES[row.qid] = row.names;
  if (row.capital) CAPITAL_CITIES[row.qid] = row.capital;
  if (row.en) CURATED_EN[row.qid] = row.en;
}
