# Plan G: Speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make era changes, range changes and slider drags faster, with low-risk changes only.

**Architecture:** The border snapshots are split into a lines file (border lines and country labels) and an areas file (fill polygons). Only the eras with fills load the areas. Each border source changes only when its own file changes. The web code removes fixed waits (debounce on era buttons, double marker filter updates, long label fade) and rate-limits marker filter updates during a drag.

**Tech Stack:** Node 26 build scripts, MapLibre GL JS 6, Vite, vitest, Playwright.

**Spec:** This plan is its own spec (a small change; user said "see if you can optimise the speed" and delegated the decisions). The measurement is the evidence: `scratchpad/perf/report.md` of session 0e0108e4 (summary below).

### Measured causes (prod build, localhost unless named)
- Era change: content 400–700 ms, idle 890–1240 ms; 20 Mbit/s: up to 3.05 s (border download).
- Border files are 1.7–5.5 MB per era change; area polygons are 2/3 of the vertices; only imperial and pictorial draw fills.
- Era buttons wait the full 250 ms debounce (no flush).
- `borders-start` is set again when only the end snapshot changes.
- Each era change makes 4 `setFilter` calls (2 `applyFilter` runs); a 2 s drag makes 202 `setFilter` calls and 100 full marker reloads.
- content → idle is 450–550 ms of symbol fade on each change.
- `histmap.ready` and the loading bar do not wait for the borders.
- First visit to an era rasterises 27–30 SVGs (25–54 ms; 128–193 ms at CPU 4x).

### Not in this plan (rulings)
- Pre-tiled borders (PMTiles): medium risk and a new build step. Do again only if the split is not enough.
- `setData(url)` (worker-side fetch): error handling moves to map `error` events. The split cuts the clone cost by about 2/3 already.
- City flag baked into the marker tiles: needs a Rust tile rebuild in WSL.
- Shader and symbol-placement work: changes the look.

## Global Constraints

- Code comments and docs in plain English like the code around them (STE is for chat only).
- No new runtime dependencies.
- Existing behaviour stays: dashed start-year lines (lines only), solid end-year lines, country names from the end snapshot, fills only in eras whose palette has `fills`.
- All vitest and Playwright tests pass at the end of each task (`npm test`, `npx playwright test` in `web/`).
- The full border set in `web/public/data/borders` is git-ignored; the sample in `web/public/sample/borders` is in git.
- Never put the user's email into code, headers or files.

## Review Focus

1. A range whose start and end snapshot are the same: `borders-start` must be empty (no dashed lines on top of solid lines).
2. Change from a fill era (imperial/pictorial) to an era without fills and back: no stale fills, fills come back.
3. A failed areas file: lines and names still show? Ruling: one failed border file = the same error path as now (all border sources empty, the message shows once).
4. Release of the slider handle after a drag: the final filter is applied at once (not lost by the rate limit).
5. Era button click during an era change in progress: the last click wins (generation counters).

---

### Task 1: Split border snapshots into lines and areas files

**Files:**
- Modify: `web/scripts/borders/lib.mjs` (add `splitSnapshot`)
- Modify: `web/scripts/borders/build.mjs` (write the two files, new index entries)
- Create: `web/scripts/borders/split.mjs` (converts an existing output folder in place)
- Modify: `web/scripts/borders/README.md`
- Regenerate: `web/public/sample/borders/*` (in git) and `web/public/data/borders/*` (git-ignored; run the script, do not commit)
- Test: `web/test/unit/borders-script.test.js`

**Interfaces:**
- Produces: file names `<year>.lines.json` (features with `k` = `line` or `label`, in source order) and `<year>.areas.json` (features with `k` = `area`). Both are FeatureCollections. `index.json` entries become `{ "year": <n>, "lines": "<year>.lines.json", "areas": "<year>.areas.json" }`.
- Produces: `splitSnapshot(fc) -> { lines: FeatureCollection, areas: FeatureCollection }` exported from `lib.mjs`.
- The `.json` extension (not `.geojson`) is on purpose: static hosts compress `application/json` (Cloudflare does), and vite serves it compressed.

- [ ] Step 1: unit test `splitSnapshot`: a collection with 2 areas, 2 lines, 1 label gives `lines` with the 3 non-area features in order and `areas` with the 2 areas; an empty collection gives two empty collections; other top-level members of the input are not needed in the output.
- [ ] Step 2: run, see it fail.
- [ ] Step 3: implement `splitSnapshot`; use it in `build.mjs` (log line keeps the counts and gives both sizes; the `MAX_FILE` warning applies to the lines file and to the areas file separately).
- [ ] Step 4: `split.mjs <folder>`: reads `index.json`; for each old entry `{year, file}` reads the file, writes the two new files, deletes the old file; writes the new `index.json` last. An entry that is already in the new form is skipped (the script can run twice). Unit test the pure part (entry conversion) if it is separated; the fs loop needs no test.
- [ ] Step 5: run `node scripts/borders/split.mjs public/sample/borders` and `node scripts/borders/split.mjs public/data/borders`. Check: the file count is 2 × entries, the sum of feature counts is the same as before for 3 sample years.
- [ ] Step 6: README: new file layout, the split script, the note on compression.
- [ ] Step 7: the web still loads `entry.file`, so the e2e suite fails after this task until Task 2. Ruling: Tasks 1 and 2 are reviewed separately but Task 1 alone must keep the unit tests green; the e2e run is at the end of Task 2.
- [ ] Step 8: commit.

### Task 2: Web: three border sources, each set only when it changes

**Files:**
- Modify: `web/src/borders.js` (`load(year, part)`, part `'lines'` or `'areas'`)
- Modify: `web/src/era-styles/build.js` (new source `borders-areas`; the `fills` layer uses it; only styles with `p.fills` have the source)
- Modify: `web/src/main.js` (`syncBorders`)
- Test: `web/test/unit/borders.test.js`, `web/test/unit/era-styles.test.js`, `web/test/e2e/era.spec.js` (file names `.lines.json`; route patterns)

**Interfaces:**
- Consumes: Task 1 index entries.
- Produces: `createBorderStore(fetchJson, base, cacheSize = 8).load(year, part)`; cache key = file name.
- Border geojson sources (`borders-start`, `borders-end`, `borders-areas`) get `maxzoom: 8` (the lines are simplified for low zoom; overzoom above 8 is fine).

- [ ] Step 1: unit tests: `load(1650, 'areas')` fetches `borders/<areas file>`; `load(1650, 'lines')` the lines file; unknown part throws; LRU and shared in-flight loads as before.
- [ ] Step 2: era-styles tests: a palette with `fills` gives source `borders-areas` and the `fills` layer has `source: 'borders-areas'` and filter without the `k` test being required (keep `['!=', ['get','c'], null]`); a palette without `fills` has no `borders-areas` source; all three border sources have `maxzoom: 8`.
- [ ] Step 3: implement. In `syncBorders` keep one shown key per source (`start`, `end`, `areas`); load and `setData` only the sources whose snapshot changed; `borders-start` gets the start lines file as is (already lines and labels: keep the `linesOnly` filter so that start labels do not show, or rely on the layer filter `isKind('line')` — the layer filter is enough; remove `linesOnly`). When `start` is null, `borders-start` gets EMPTY (only if it is not already empty). `borders-areas` is loaded only if `map.getSource('borders-areas')` exists after `bordersReady`. `styleChanged` resets all three keys. The error path stays as it is now (all border sources EMPTY, keys null, message once).
- [ ] Step 4: `debug.borders` keeps its shape `{start, end}`.
- [ ] Step 5: e2e `era.spec.js`: update file names and route patterns; add a test: range in one era, change only the end handle → no new request for the start lines file (count requests); add a test: imperial era requests an `.areas.json` file, blaeu does not.
- [ ] Step 6: run `npm test` and `npx playwright test`; commit.

### Task 3: Remove fixed waits and extra marker reloads

**Files:**
- Modify: `web/src/main.js`, `web/src/schedule.js` (add `throttle` if needed), `web/src/ui.js` (only if the preset callback needs it)
- Test: `web/test/unit/schedule.test.js` (or the existing schedule test file), `web/test/e2e/*.spec.js` where timing matters

**Interfaces:**
- Produces: `throttle(fn, ms)` in `schedule.js` if used: runs `fn` at once on the first call, then at most once per `ms` with the last call kept (trailing); `.flush()` runs a waiting call at once.

- [ ] Step 1: era preset click: `slider.setRange(from, to)` then `settleSoon.flush()` — no 250 ms wait.
- [ ] Step 2: marker filter during a slider drag: `setFilter` at most every 120 ms (leading + trailing), at once on handle release (`onRelease`) and on preset clicks. Other callers (group list, undated toggle) stay per frame.
- [ ] Step 3: one marker filter update per settle: when `cities.json` is already loaded, `settle` brings `citiesYear`/`citiesNamed` up to date before its own `applyFilter`, so `syncCities` does not call `applyFilter` again in a later frame. Count: an era change with loaded cities makes 2 `setFilter` calls (circles + labels), not 4. The first settle before `cities.json` loads may still make 2 updates.
- [ ] Step 4: `fadeDuration: 150` in the `Map` options (default 300).
- [ ] Step 5: `debug.ready` is true only after the first `idle` after `showGlobe` AND the first `syncBorders` of that globe is done (success or failure). The loading bar shows while a border load is in progress (`setLoading(true)` at the start of a load that fetches, `setLoading(false)` when it ends and the map is idle).
- [ ] Step 6: unit tests for `throttle` (leading call, trailing call with last args, flush, no call after flush without new input); e2e: an era button click shows the new era style in less than 250 ms after the click with the sample data (or assert that no 250 ms timer is used: pick the more stable test); `histmap.ready` is false while a border file is held (`slow` route) and true after.
- [ ] Step 7: run `npm test` and `npx playwright test`; commit.

### Task 4: Rasterise neighbour eras in idle time

**Files:**
- Modify: `web/src/main.js` (or `web/src/drawings/index.js`)
- Test: `web/test/unit/drawings*.test.js` if logic is pure

- [ ] Step 1: after the map is idle with an era style, use `requestIdleCallback` (fallback `setTimeout(…, 200)`) to call `preloadEraImages` for the era before and the era after the shown one (by the order of `ERAS`), one era per idle callback, same `devicePixelRatio`. Do nothing on globes without eras. Do it once per era (the cache already skips done images).
- [ ] Step 2: run `npm test` and `npx playwright test`; commit.

### Task 5: Measure again

- [ ] Step 1: run the scratchpad perf scripts (`era.mjs`, `smooth.mjs` drag, `load.mjs`) against a prod build of the branch at localhost, CPU 4x and NET 20; write `scratchpad/perf/report-after.md` with a before/after table. No repo change.
