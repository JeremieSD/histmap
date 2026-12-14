# Lean proofs of the histmap optimisations

These proofs are about the speed and size methods of histmap. They use Lean 4 with no external library.

## How to run

Lean is in WSL. Run these commands in `proofs/`:

```sh
lake build                  # checks all proofs
lake env lean Audit.lean    # shows the axioms; `sorryAx` must not show
lake exe vectors            # writes vectors/*.json again (the result does not change)
```

Run the agreement tests from their own folders:

```sh
cargo test --test lean_vectors                     # builder/ (in WSL)
npx vitest run test/unit/lean-vectors.test.js      # web/
```

## What is proved

| File | Real code | Result |
|---|---|---|
| `Premise.lean` | `builder/src/thin.rs`, `eras.rs` | **The premise of the site and its optimal solution.** The set of all top-`k` items of each tile and era keeps the promise, and no smaller set does. It needs no inheritance rule. The one-pass algorithm computes it. A tile has at most `eras × k` items (10 × 60 = 600). A window made of whole eras shows its true top `k`. The earlier rule breaks the promise, and "Today" was not aligned to the earlier eras. |
| `Thin.lean` | `builder/src/project.rs`, the earlier `thin.rs` | The tile formula is nested. The earlier rule: at most `eras × limit` items in a tile, and an era can go above `limit`. |
| `Windows.lean` | `builder/src/partition.rs`, `eras.rs` | The exact rule for any free window. A larger limit or finer eras only add items. A limit that changes with zoom must not fall. The partition program finds the cheapest partition. A promise about visible markers has no nested solution. |
| `FastThin.lean` + `ThinMain.lean` | `builder tiles --verified-thin` | The fast hash-map thinning keeps exactly the optimal set. The executable `thin` runs this code. On the real data its tiles are byte-identical to the Rust build. |
| `Dates.lean` | `builder/src/dates.rs`, `web/src/filters.js`, `timescale.js`, `years.js` | BCE and CE numbering, the filter with MapLibre errors (an item shows if and only if its dates overlap), the slider round trips, and agreement with the eras. It also has the counterexamples of the open faults. |
| `BorderSwap.lean` | `web/src/main.js`, `border-swap.js`, `borders.js` | After any series of clicks the map shows the last one, a stale task changes nothing, and no layer leaks. An archive can close while a task holds it (a latent fault). |
| `ProvinceFit.lean` | `web/scripts/historical-provinces/names.mjs` | A name that shows stays through the filter, but it can lose to a collision. Room at a zoom does not give room at a higher zoom; the repaired rule is the lowest zoom that has room from there on. |
| `Archive.lean` | `web/scripts/borders/pmtiles-writer.mjs`, pmtiles 4.5.0 | From writer to reader, through the binary search, the leaf split and the directory code: each tile reads back, and each other id reads as none, if the writer does not throw. |
| `RangeCache.lean` | `web/src/archive-cache.js` | For each sequence of events, including events between `then` and `finally`: the byte count is correct, the cache obeys its cap, a key has at most one fetch at a time. A new range that fits is not removed by its own eviction. Eviction removes only the oldest ranges. |
| `Prefetch.lean` | `web/src/border-prefetch.js`, `workers.js` | Bytes ≤ `maxBytes + limit × S`, where `S` is the largest task. A trace reaches `maxBytes − 1 + limit × S`. With ranges only, bytes ≤ `maxBytes`. At most `limit` requests run at once. The worker count is in 1..4. |
| `Directory.lean` | `web/scripts/borders/pmtiles-writer.mjs` | Run merging does not change the result of a lookup. Deduplication reads back each tile and never makes the data larger. The offset code and the varint code read back. |
| `ViewTiles.lean` | `web/src/border-prefetch.js` | The prefetch asks for each column once, for at most `n` columns, and omits no column of the view. |

## Limits of the proofs

- **Each proof is about a model, not about the code.** Nothing translates the code to Lean automatically. The agreement
  tests run the real code on inputs from the models (150 thinning cases, 40 cache traces of 200 requests, all column
  pairs to zoom 5). These tests give evidence, not a proof. Only the thinning, the cache and the columns have them.
- **`Premise`:** "optimal" means the smallest set that keeps the promise, as defined there. The proof does not choose
  `k`, and it says nothing about a window that ends inside an era. An item with a date after the current year counts in
  the last era, but the window of the site ends at the current year.
- **`Thin`:** coordinates are exact fractions `k / 2^M`. This is correct for `x * 2^z` in `f64` at zooms ≤ 22, but
  the proof does not model the floating-point rules.
- **`RangeCache`:** each key has one size. Each event is atomic. This is correct for JS, which runs one task at a time.
- **`Prefetch`:** `S` is a hypothesis. The code does not limit the size of a task. The model does not prove that a
  waiting request gets a place at some time (no liveness).
- **`Directory`, `Archive`:** SHA-1 has no collisions, `gunzip` undoes `gzip`, and tile ids are injective. These are suppositions.
- **`BorderSwap`:** MapLibre is not modelled, and the tie from the swap model to `main.js` is by reading only.
- **`Dates`:** the arithmetic is exact, not `f64`; tests check the real code at each position. `ui.js` is not modelled, so the
  slider repair of 2026-11-01 has only tests.
- **Copies:** `rustEras` in `Dates.lean` and `newEras` in `Premise.lean` are copies of `eras.rs`. A test fails if `rustEras` changes.
- **Partition:** the program is cheapest for a proxy cost, so "best eras" means best for that cost. The choice of 24 is a judgment.
- **No proof says that a page is faster.** The proofs give limits and correctness. Time stays in `web/scripts/perf`.

To change a model, change the matching real code at the same time, run `lake exe vectors`, then run the agreement tests.
