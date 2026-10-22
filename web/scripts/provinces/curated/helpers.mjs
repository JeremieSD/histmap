// Shared helpers of the checked province name files (Task 5 of plan H).

/** One row of the table: the province QID, its names and, for a province named after its capital, the
 *  capital city's QID (the test checks that the name agrees with the city table). `names` is a plain
 *  string (one name for all years) or the result of `periods`. `en`: the English name of the hover text
 *  where the Wikidata label gives no proper one ("Flemish" for Flanders); null = the label. */
export const province = (qid, names, capital = null, en = null) => ({
  qid,
  names: typeof names === 'string' ? [{ from: null, to: null, name: names }] : names,
  capital,
  en,
});

/** Names from `[from, name]` periods: each runs to the year before the next one starts; the first one
 *  has an open start and the last one an open end. */
export const periods = (...list) =>
  list.map(([from, name], i) => ({ from: i === 0 ? null : from, to: i + 1 < list.length ? list[i + 1][0] - 1 : null, name }));
