# How to make a forecast testable

The part "What comes next" of a country page says what is likely or possible. Later the site must say in public if that was
right. So each such statement gets one or two **claims**: sentences to which the answer on a certain day is yes or no.

For each country: read `expected` (and `next`, `calendar`, `summary`, `longTerm` when you need them) in
`public/briefings/pages/<id>.json`, and write `briefings-work/forecasts/<id>.json`: an entry for **each** item of `expected`
with `likelihood` `likely` or `possible`. `of` = the number of the item in the list, from 1. An `open` item has no entry.

```json
{ "claims": [
    { "of": 1, "claims": [{
        "claim": "Poland holds a parliamentary election by 11 November 2027.",
        "by": "2027-11-11",
        "test": "Results of the National Electoral Commission",
        "p": 98, "why": "The constitution fixes the date, and Poland has never put off a national vote.", "plan": true }] },
    { "of": 2, "none": "It says only that a debate goes on" }],
  "add": [
    { "claim": "On 31 December 2027 Donald Tusk is prime minister of Poland.", "who": "Donald Tusk",
      "by": "2027-12-31", "test": "Who holds the office of prime minister of Poland",
      "p": 38, "why": "His coalition trails in the polls before the vote of autumn 2027, and talks after it can take weeks." }] }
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
- `p`: how sure we are that the claim comes true, in %. The next part says how to find it. `why`: the main reason for this
  number, 6 to 32 words, for a reader who does not know the country. No "likely" and no percentage in it.
- `plan`: `true` when the claim only says that a planned or legal date is kept (a vote takes place, a term ends). Such a
  claim is on the page but not in the score, because it is too easy. A claim about who wins, or about a vote that a
  government has put off before, is no plan.
- `none`: why no test is possible (5 to 20 words). Only when the statement has no prediction, or only one after 2031. This is
  rare: most statements can be tested. "The party keeps its majority" can be tested at the end of 2027.
- No names of our sources, no "this page", no "as expected". Plain English.

## The percentage

The site shows for all claims of 60% to 79% how many came true. So a number must be meant: of ten claims with 70%, seven
come true and three do not. Do this for each claim:

1. **Start from similar cases**, not from the story. How often does this kind of thing happen in such a time? Some starting
   points for one year:

   | Kind of claim | Start |
   |---|---|
   | A planned national vote takes place on its date: stable democracy / shaky state / junta that put it off before | 98 / 80 / 35 |
   | The leader is still there after a year: president with a fixed term and no vote / prime minister of a coalition / ruler of a closed state | 95 / 75 / 95 |
   | The leader or the governing party wins the next vote: free vote now / vote under control of the state | 45 / 92 |
   | Growth of a year ends inside a band of one point round the forecast: rich and steady / most others / small, oil or war economies | 65 / 50 / 30 |
   | "Grows more (or less) than the year before", when the forecast sees a difference of 1 point or more / of 0.3 or less | 72 / 55 |
   | A war goes on / a lasting ceasefire or a peace treaty comes | 90 / 12 |
   | A government with a clear majority gets a law that it has announced through parliament in a year | 60 |
   | A large project (railway, dam, pipeline, plant) opens in the promised year | 30 |
   | A coup, or a change of rule by force, in a country with a coup in the last five years / elsewhere | 8 / 1 |

2. **Then move it** for what is special here: polls, the size of a majority, the age of a ruler, the months that are left, what
   has happened since. A shorter time makes a change less likely. Two years are not one.
3. **Test it from the other side**: what must happen for the claim to be wrong, and how likely is that? The two numbers make 100.
4. Read the exact words again. "By 1.5% to 2.5%" and "at least 95 of 100 seats" can fail by one tenth or by one seat.

Use the whole scale from 1 to 99, in steps of 1 where it matters (97 is not 90) and else in steps of 5. Do not hide at 50.
A `possible` statement often has a claim of 10% to 40%. The word on the page and the number must not contradict each
other: "likely" goes with 55% or more. When your honest number for the claim of a `likely` statement is lower, keep the number
(a narrow band can fail although the statement is right).

## Claims that no statement makes (`add`)

Plans and growth figures are easy or dull. So each country also gets 2 to 4 claims (a small and quiet country 1 or 2) that
a reader wants to know, and at least one of them with an honest `p` between 20 and 80. In this order:

1. **The leader**, for each country: "On 31 December 2027 <name> is <office> of <country>.", with `who` = the name as in
   `leaders` of the page. Take the person who governs (the prime minister in a parliamentary state, the president where the
   president governs; not a monarch who only reigns). Not when a claim about the same thing is there already: then put
   `who` in `rate` or leave it.
2. **The next national vote**, when it comes before 2028: who wins, which party is first, whether the government keeps
   its majority. Not whether the vote takes place.
3. **A war or an armed group**: a ceasefire, a town that changes hands, a peace treaty, foreign troops that leave.
4. **The one open question of this country**: a court case, a referendum, a coalition, a new constitution, a debt deal, a
   dispute with a neighbour, membership of a union, a project. The `open` items of `expected` are a good start.

`by` as early as makes sense: most of them in 2027, so that the site learns something soon.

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
  4.1%. A claim about a day in the future can be wrong before that day (the leader is gone): give the result now.
  `unclear` only when serious sources differ or nobody published the number; not for "almost right".
- `on`: the day of the test. `text`: what happened, 4 to 45 words, with the number or the date. Add "far from it" facts
  (the real number), so that a reader sees how wrong it was.
- No result yet, because the office is late: leave it out; it comes again in the next run.

Then `npm run briefings:forecasts`.
