# The proof of the part "Armed groups"

A wrong statement about an armed group, a state or a party does harm. Readers of the drafts did not find all of them:
one sentence that no source has stayed on a page after three readings. So each statement in `armed` needs the words of
a source. The last step before `briefings:finish`, for each country:

1. Read `armed` in `briefings-work/drafts/<id>.json` and part 1 of `briefings-work/dossiers-long/<id>.md`.
2. Write `briefings-work/verify/<id>.json`, a list with an entry for each statement:

   ```json
   { "where": "armed text", "claim": "the words of the page", "ref": "l4", "quote": "the exact words of the source" }
   ```

   - `where` is `armed text` or the `name` of the group. Each sentence of `text` and `now`, each aim, each `area` and
     each `strength` needs an entry. A sentence with two or three statements (a date, a number of dead, who did it, who
     says it) needs an entry for each of them; `claim` is then that part of the sentence.
   - `quote`: 5 to 40 words, copied; `[...]` for the words that you leave out.
   - `"quote": null, "why": "..."` only when a quote is not possible: a sum, or "no armed conflict" when the list of
     conflicts has none.
3. Compare. The quote must say the same as the claim: the same actor, year and place, and the same certainty
   ("reportedly", "according to the army", "is accused of"). If it does not, correct the page or take the statement out.
   Look also at `stance`, at the newest state (a peace deal, a victory, a dissolution, a new leader), and at main actors
   that the text leaves out. Do not write from memory, also not when you are sure.
4. Write for the reader of the page. "No armed conflict takes place in X", not "no conflict is listed for X".
5. Two pages about the same war or group must tell the same story: compare the strength, the dates and who says what.

Then run `npm run briefings:quotes -- <id>` until it says "proved".
