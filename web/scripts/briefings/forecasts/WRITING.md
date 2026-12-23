# How to make a forecast testable

The part "What comes next" of a country page says what is likely or possible. Later the site must say in public if that was
right. So each such statement gets one or two **claims**: sentences to which the answer on a certain day is yes or no.

For each country: read `expected` (and `next`, `calendar`, `summary`, `longTerm` when you need them) in
`public/briefings/pages/<id>.json`, and write `briefings-work/forecasts/<id>.json`: an entry for **each** item of `expected`
with `likelihood` `likely` or `possible`. `of` = the number of the item in the list, from 1. An `open` item has no entry.

```json
[
  { "of": 1, "claims": [{
      "claim": "Poland holds a parliamentary election by 11 November 2027.",
      "by": "2027-11-11",
      "test": "Results of the National Electoral Commission" }] },
  { "of": 2, "none": "It says only that a debate goes on" }
]
```

Then run `node scripts/briefings/forecasts/finish.mjs --check <id> ...` and repair what it reports.

- `claim`: one fact, 7 to 32 words, in the present tense, with the name of the country, a person or an institution, so that a
  reader understands it alone. It must be possible to be wrong. It says what the statement says, not less and not more: do
  not make it easier ("the economy grows" when the statement gives 3.6%), and do not add a prediction of your own.
- Only the main prediction of the statement, and a second one when it has two that are really different. Facts of today
  ("the party has 36 of 65 seats") and reasons are no predictions.
- A `possible` statement: the claim is that the possible thing **happens**.
- `by`: the last day on which we can look (`2027-11-11`, `2027-06` or `2027`). For a vote or a plan with a date: that date.
  For a statement with no date: the end of 2027 (the page speaks about the next one to three years), or a better day that
  follows from the text; then the claim names it too ("At the end of 2027 the Taliban still govern Afghanistan ...").
  Not later than 2031.
- A number that somebody forecasts gets a margin, because a forecast is never exact. Growth, inflation, unemployment: half a
  point on each side ("Poland's economy grows by 3.1% to 4.1% in 2026"). When it speaks about a direction ("growth slows",
  "recovers"), take the direction and the year ("grows less in 2027 than in 2026"). Prefer the first year that can be known.
  The numbers of a year are known in the middle of the next year: `by` is `2027-06` for the growth of 2026, `2028-06` for 2027.
- `test`: 3 to 16 words: who or what gives the answer ("World Bank, Global Economic Prospects of June 2027").
- `none`: why no test is possible (5 to 20 words). Only when the statement has no prediction, or only one after 2031. This is
  rare: most statements can be tested. "The party keeps its majority" can be tested at the end of 2027.
- No names of our sources, no "this page", no "as expected". Plain English.

## When a page changes

`npm run briefings:claims` lists the statements without a claim, with the claims of that country that still wait.

- The new statement predicts the same as a waiting claim: `{ "of": 2, "same": ["poland-2"] }`. The claim stays as it was
  written, with its first day. Do not write a second claim for the same thing, and do not repair a claim that begins to
  look wrong: that would make the forecasts better than they were.
- It predicts something else: write a claim, as above. The old claim stays too and is tested on its day.

## When the day of a claim is over

Find out what happened (`test` says where), by the rules of `RESEARCHING.md`: open the source, do not trust a search result.
Write `briefings-work/forecasts/results.json`:

```json
[{ "id": "poland-1", "outcome": "right", "on": "2027-11-12",
   "text": "The vote took place on 10 October 2027.",
   "source": { "title": "...", "publisher": "National Electoral Commission", "url": "https://...", "date": "2027-10-12" } }]
```

- `outcome`: `right` or `wrong` by the exact words of the claim, not by its spirit. 4.2% is wrong when the claim says 3.1% to
  4.1%. `unclear` only when serious sources differ or nobody published the number; not for "almost right".
- `on`: the day of the test. `text`: what happened, 4 to 45 words, with the number or the date. Add "far from it" facts
  (the real number), so that a reader sees how wrong it was.
- No result yet, because the office is late: leave it out; it comes again in the next run.

Then `npm run briefings:forecasts`.
