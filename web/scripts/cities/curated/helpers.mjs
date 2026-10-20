// Shared helper of the checked name table's region files (spec 4.3).

/** A timeline from `[from, name, by]` periods: each period runs to the year before the next one starts,
 *  the last one to `end` (null = open end). */
export const city = (qid, periods, end = null) => ({
  qid,
  names: periods.map(([from, name, by], i) => ({ from, to: i + 1 < periods.length ? periods[i + 1][0] - 1 : end, name, by })),
});
