// Checked romanized province names for states whose labels do not romanize well (Arabic, Hebrew, Persian,
// Thai, Japanese and others; Task 5): `CURATED_PROVINCES[qid] = [{ from, to, name }]` (astronomical years,
// inclusive; null = open). A curated name wins over the Wikidata label in its years. The build prints
// the provinces that need one.
export const CURATED_PROVINCES = {};
