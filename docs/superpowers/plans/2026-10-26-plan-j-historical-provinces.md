# Plan J: Historical provinces (Rome) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Ptolemaic and Mappa era styles show the Roman provinces of each border snapshot (241 BCE to the 640s): faint lines between the provinces (solid where an open source gives them, dotted where computed) and the Latin province names.

**Architecture:** A Node build (`web/scripts/historical-provinces/`) reads a curated table per state, the border snapshots, OpenHistoricalMap shapes and AWMC boundary lines; for each snapshot it divides the state's area on a 0.01° grid (exact shapes fixed, capitals as seeds, AWMC lines as barriers, Dial's shortest-path fill), traces the lines and label points, and writes `borders/<year>.provinces.json`. The border tiler merges those features into the snapshot's lines archive, so the era styles read them from the `borders-end` source and the Plan K swap moves them with the borders.

**Tech Stack:** Node 26 ESM scripts (no new npm dependency), MapLibre GL JS 6.11 styles, PMTiles archives (`scripts/borders/tiles.mjs`), Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-26-historical-provinces-design.md` (under `2026-10-22-historical-strategy-map-design.md`, goal 5). Executors read both.

## Global Constraints

- Branch `plan-j-historical-provinces` from `main` (e3e2b54). Every commit ends with the two trailer lines of the session (`Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01CzxfULFXzwh17sNn7HMucZ`).
- Never put the user's email into code, headers, User-Agents or files. OHM and AWMC requests use `defaultUserAgent()` of `web/scripts/cities/wikidata.mjs`.
- No new npm dependency. New files in `web/scripts/historical-provinces/` follow the style of `web/scripts/borders/tiles.mjs` (no semicolons, `// why:` for a choice that is not obvious); `web/src` files keep their semicolons.
- Years are astronomical (1 BCE = 0, 241 BCE = -240); `from` is included, `to` is not.
- Province names match `/^[A-Za-z]+( [A-Za-z]+)*$/` (plain Latin letters, the city rule); short forms as on Roman maps: `Lugdunensis`, `Aquitania`, `Belgica`, `Narbonensis`, `Tarraconensis`, `Baetica`, `Lusitania`; no "Provincia", no "Regio I".
- Method values (spec section 6): grid 0.01°, bounding box of the domain plus 1°; seed snap 60 cells; shape spread 50 km; seed spread 800 km (or the entry's `maxKm`), both counted without the barrier cost; barrier 2 cells wide, entering it costs 1,000 km more; costs in 0.1 km; sourced edge = fixed shape cell on either side or a barrier cell within 2 cells; Douglas-Peucker 0.75 cell; Chaikin 2 rounds; coordinates rounded to 0.001°; flag runs under 5 km take the neighbour's flag; labels for regions of 2,000 km² and more.
- An output file above 3 MB is an error (nothing is written).
- Layer ids: `historical-province-lines`, `historical-province-dots`, `historical-province-names`. Only the Ptolemaic and Mappa styles have them; the today style stays byte-identical (`test/fixtures/era-styles/today-style.json`).
- `web/public/data/` is not in git; `web/public/sample/` is. The OHM/AWMC cache is `../../histmap-provinces-cache` (outside the repo). Preview images go to `web/perf-out/provinces/` (ignored by git).
- Do not stop node processes you did not start (the user's dev server may run on port 5173).

## Review Focus

- A province whose seed falls outside the domain or whose shape misses the border data in a snapshot: the build report must list it (Task 3 test "report lists unplaced and empty provinces").
- A snapshot where the state is split into several rulers (the Tetrarchy's four "Rome (...)", West and East): the domain is their union (Task 2 test "domain joins all rulers").
- An era change from a Roman year to a year without provinces and back: no province name or line of the old snapshot stays after the swap (Task 8 e2e "no province names after a change to 1783").
- A province name where a city or country name would go: the province name is placed first and the other name moves aside or drops (ruling of Task 4; Task 4 test: the names layer is right above `city-labels`).
- Running the province build twice, or after a border rebuild: the second run changes no archive; after a border rebuild the provinces keys come back (Task 3 test "second run tiles nothing").

---

### Task 1: Grid, fill, lines and labels (pure functions)

**Files:**
- Create: `web/scripts/historical-provinces/grid.mjs`
- Test: `web/test/unit/historical-provinces-grid.test.js`

**Interfaces:**
- Produces (all in `grid.mjs`):
  - `makeGrid([w, s, e, n], res = 0.01)` → `{ w, n, res, W, H, size, lonOf(x), latOf(y), xOf(lon), yOf(lat), cellArea(y) }`; x counts east from `w`, y south from `n`; `lonOf`/`latOf` give cell centres; `cellArea(y)` = `(res·111.32·cos φ)·(res·110.57)` km².
  - `rasterisePolygons(grid, polygons, out, value, onlyIf?)` → number of cells set; `polygons` is a list of GeoJSON Polygon coordinate arrays (outer ring then holes), even-odd at cell centres; `onlyIf(i)` may refuse a cell.
  - `rasteriseLines(grid, lines, out)`: each line a list of `[lon, lat]`; marks cells 2 cells wide (no 8-neighbour step can cross it).
  - `snapSeed(grid, domain, taken, lon, lat, maxCells = 60)` → cell index, or `-1`; the nearest cell with `domain[i] && !taken[i]` within `maxCells` (Chebyshev ring search, nearest by Euclid).
  - `fillProvinces(grid, { domain, fixed, seeds, caps, barrier, penaltyKm = 1000 })` → `{ labels: Uint16Array, capped: Set(label) }`; `domain`/`barrier` are `Uint8Array(size)`, `fixed` a `Uint16Array(size)` (0 or the label of an exact shape), `seeds` `[{ label, cell }]`, `caps` an array indexed by label: the spread limit in km (the caller gives 50 for a shape province, 800 or `maxKm` for a seed province); `capped` holds each label whose fill stopped at its limit next to a free domain cell.
  - `traceLines(grid, labels, { fixed, barrier })` → `[{ coordinates: [[lon, lat], ...], approx: boolean }]`.
  - `labelPoints(grid, labels, minAreaKm2 = 2000)` → `Map(label → { lon, lat, area })`, `area` in km² rounded to an integer.

- [ ] **Step 1: Write the failing tests** in `historical-provinces-grid.test.js` (one 1° × 1° domain from (10, 10) to (11, 11) at res 0.01 unless a test says otherwise; `at(lon, lat)` = the label of the cell that holds the point):
  - `makeGrid gives cell centres and areas`: `makeGrid([10, 10, 11, 11])` has `W = H = 100`, `lonOf(0) ≈ 10.005`, `latOf(0) ≈ 10.995`, `xOf(10.5) = 50`, `cellArea(50)` within 0.1 % of `1.1132 · cos(10.5°) · 1.1057`.
  - `rasterisePolygons fills holes out`: the unit square with a hole from 10.4 to 10.6 sets 9,600 cells.
  - `two seeds split the domain halfway`: seeds at (10.25, 10.5) label 1 and (10.75, 10.5) label 2 → `at(10.45, 10.5) = 1`, `at(10.55, 10.5) = 2`, no cell 0.
  - `a barrier moves the split to the barrier`: a north-south barrier at lon 10.3 → `at(10.29, 10.5) = 1`, `at(10.32, 10.5) = 2`.
  - `land behind a barrier with no seed goes to the nearest seed across it`: a closed barrier square (10.6–10.9 in lon and lat) with no seed inside, seeds at (10.2, 10.2) label 1 and (10.75, 10.45) label 2 → the square's centre (10.75, 10.75) gets label 2 (17 km to the square against 69 km), not 0.
  - `a shape spreads at most its cap`: fixed cells west of lon 10.2 with label 1 (`caps[1] = 50`), no seeds → `at(10.5, 10.5) = 1` (about 33 km), `at(10.8, 10.5) = 0` (about 66 km), `capped` has 1; a fixed cell is never relabelled when a seed of label 2 sits next to it.
  - `a seed spreads at most its cap, not counting the barrier cost`: a strip from (10, 10.4) to (16, 10.6) with one seed at (10.1, 10.5), `caps[1] = 300` → `at(12.5, 10.5) = 1` (about 263 km), `at(13.0, 10.5) = 0` (about 317 km); with a barrier across the strip at lon 11 the same two results (the 1,000 km barrier cost does not count against the cap).
  - `an island without a seed stays empty`: the domain plus a separate square at (12.0–12.2, 10.4–10.6), seeds only on the main square → island cells 0.
  - `the fill is deterministic`: two runs give equal arrays.
  - `snapSeed snaps a coastal capital`: a seed 0.05° west of the domain → a cell with `lonOf(x) ≈ 10.005`; a seed 1° away → `-1`.
  - `traceLines gives the line between two provinces`: the two-seed split → one line with end points within 0.02° of (10.5, 10) and (10.5, 11), `approx: true`; the barrier case → `approx: false` along the barrier; label 1 fixed west of 10.5 and label 2 fixed east of it, no seeds → `approx: false` (a shape next to a seed spreads up to the half-way line, so that boundary would be computed).
  - `labelPoints finds the middle and the area`: one province on the whole square → point within 0.02° of (10.5, 10.5), `area` within 0.5 % of 12,102 km²; a province of a big and a small square → the point is in the big one; a province under 2,000 km² → absent.
- [ ] **Step 2: Run** `cd web && npx vitest run test/unit/historical-provinces-grid.test.js` — expected: FAIL (module missing).
- [ ] **Step 3: Implement `grid.mjs`.** The fill is Dial's algorithm with **one array per bucket** (the spike's shared `next` array lost entries when a cell was pushed twice):
  ```js
  // costs in 0.1 km; per row: ew = round(res·1113.2·cos φ), ns = round(res·1105.7), diag = round(hypot(ew, ns))
  // buckets = Array(maxStep + penalty + 1) of arrays; push(i, c) → buckets[c % B].push(i)
  // all fixed cells and seed cells start at cost 0 with their label
  // pop bucket c: skip i if cost[i] !== c; for each of the 8 neighbours j inside the grid:
  //   skip if !domain[j] or fixed[j]
  //   len = diag | ew | ns; step = len + (barrier[j] && !barrier[i] ? penalty : 0)
  //   if dist[i] + len > caps[labels[i]]·10: skip
  // after the fill: a label is `capped` when one of its cells borders a domain cell left empty that its cap kept out
  //   if c + step < cost[j]: cost[j] = c + step; dist[j] = dist[i] + len; labels[j] = labels[i]; push(j, c + step)
  // (`dist` is the path length without the barrier cost; a cell first reached at its final cost keeps its label)
  ```
  `traceLines`: collect the cell edges between two different non-zero labels on a corner-point graph, walk chains between corners of degree ≠ 2, flag each edge (sourced = `fixed` on either side, or a barrier cell within 2 cells of either cell), split chains into runs by flag (runs under 5 km take the flag of the longer neighbour run), then per run Douglas-Peucker (0.75 cell), Chaikin 2 rounds keeping the end points, and lon/lat rounded to 0.001°. `labelPoints`: two-pass chamfer (3-4) distance to the nearest cell of another label or the grid edge; per label the 8-connected part with the largest area, and in it the farthest cell (ties: the first in row order; ruling of Task 1, design 6.7); `area` the sum of `cellArea(y)` over the whole label.
- [ ] **Step 4: Run** the same command — expected: PASS. Then `npx vitest run` — all pass.
- [ ] **Step 5: Commit** `git add web/scripts/historical-provinces/grid.mjs web/test/unit/historical-provinces-grid.test.js` — message "Historical provinces: grid fill, lines and label points".

### Task 2: Province table and sources

**Files:**
- Create: `web/scripts/historical-provinces/table.mjs`, `web/scripts/historical-provinces/sources.mjs`, `web/scripts/historical-provinces/files.json`
- Create: `web/test/unit/historical-provinces-table.test.js`, `web/test/unit/historical-provinces-sources.test.js`, `web/test/fixtures/historical-provinces/overpass.json` (two small relations: one ring of two ways; one outer with an inner ring)

**Interfaces:**
- Consumes: none from Task 1.
- Produces:
  - `table.mjs`: `validateTable(table)` → `string[]` (empty = valid); `activeProvinces(table, year)`; `barrierSetFor(table, year)` → set name or `null`; `domainPolygons(features, rulers, seeds)` → Polygon coordinate arrays (areas with `k: 'area'` whose `ruler` is in `rulers`; a client area — ruler in `rulers`, name not — only if one of `seeds` (`[lon, lat]`) lies in it); `pointInPolygon([lon, lat], polygon)`.
  - Table shape (spec section 7): `{ state, rulers: string[], barriers: [{ from, to, set }], provinces: [{ id, name, en, qid?, from, to, seeds?, ohm?, note? }] }`.
  - `sources.mjs`: `AWMC_COMMIT = '7ecf8bccea2efe1e1e9df2daf6001942de73fb87'`; `AWMC_SETS = { 'awmc-200': 'Cultural-Data/political_shading/roman_empire_ce_200_provinces/roman_empire_ce_200_provinces.geojson', 'awmc-late': 'Cultural-Data/political_shading/roman_empire_provinces post_diocletian/roman_empire_provinces post_diocletian.geojson' }`; `ensureAwmc(cacheDir, fetch)` → `{ [set]: lines }` (each line a list of `[lon, lat]`; a byte-order mark is stripped); `loadOhm(ids, cacheDir, fetch)` → `Map(id → { name, version, timestamp, polygons })`; `assembleRelation(element)` → MultiPolygon coordinates.

- [ ] **Step 1: Write the failing tests.**
  - Table: `a valid table passes`; `errors name the bad entry` for a duplicate id, `from >= to`, a name with a digit or "Provincia " prefix, neither `seeds` nor `ohm`, a seed outside lon −30..80 / lat 0..65, a `maxKm` that is not a positive number, an unknown barrier set (only `awmc-200`, `awmc-late`), overlapping barrier periods; `activeProvinces(t, 117)` keeps `from <= 117 < to`; `barrierSetFor(t, 100) = 'awmc-200'`, `(t, 50) = null`, `(t, 300) = 'awmc-late'` with the spec's barrier list; `domain joins all rulers` (two areas with rulers "Rome (Galerius)" and "Rome (Maximian)" both in `rulers` → both polygons); `a client area needs a seed` (an area name "Judea", ruler "Roman Empire": out without a seed in it, in with one).
  - Sources: `assembleRelation joins ways into rings` (fixture relation 1 → one closed ring of 5 points; relation 2 → outer plus one hole); `an open ring names the relation` (drop one way → throws `/relation 2/`); `loadOhm fetches once and then reads the cache` (fake fetch records calls: first call posts `data=` with `relation(id:1,2)` and `out geom meta`, User-Agent without `@`; second call with the same ids makes no fetch; other ids make a new fetch); `ensureAwmc checks the pinned checksum` (fake fetch with other bytes → throws `/checksum/`; with the pinned bytes of a test `files.json` → lines).
- [ ] **Step 2: Run** `npx vitest run test/unit/historical-provinces-table.test.js test/unit/historical-provinces-sources.test.js` — expected: FAIL.
- [ ] **Step 3: Implement** both modules. OHM: POST to `https://overpass-api.openhistoricalmap.org/api/interpreter` with form field `data=[out:json][timeout:600];relation(id:<sorted ids>);out geom meta;`; two retries on 429/5xx with 10 s and 30 s waits; cache file `ohm-relations-<first 12 hex of sha256(sorted ids joined by ",")>.json` (written as `.part`, then renamed). Ring assembly joins member ways (role `outer`/`inner`) by equal end coordinates, either direction; each inner ring goes to the outer ring that contains its first point. AWMC: raw GitHub URL `https://raw.githubusercontent.com/AWMC/geodata/<commit>/<path>` (path with `%20` for spaces); `files.json` holds the sha256 of both files (compute it from the downloads of 2026-10-26 and pin it; the test uses its own fixture checksum through a parameter `pins` defaulting to `files.json`). `MultiLineString` features give one line per part.
- [ ] **Step 4: Run** both test files — PASS; then `npx vitest run` — all pass.
- [ ] **Step 5: Commit** — "Historical provinces: table checks, OHM shapes and AWMC lines".

### Task 3: Build, tiling and preview

**Files:**
- Create: `web/scripts/historical-provinces/build.mjs`, `web/scripts/historical-provinces/preview.mjs`, `web/scripts/historical-provinces/README.md`, `web/scripts/historical-provinces/states/rome.json` (a first table: `state`, `rulers` and `barriers` of spec section 7 and the provinces of 117 needed for a smoke run; Task 5 and 6 complete it)
- Modify: `web/scripts/borders/tiles.mjs`, `web/package.json` (script `"historical-provinces": "node scripts/historical-provinces/build.mjs"`), `web/scripts/borders/README.md` (the provinces merge and the order), `web/README.md` (build order step "1b")
- Test: `web/test/unit/historical-provinces-build.test.js`, `web/test/unit/border-tiles.test.js`

**Interfaces:**
- Consumes: Task 1 (`makeGrid`, `rasterisePolygons`, `rasteriseLines`, `snapSeed`, `fillProvinces`, `traceLines`, `labelPoints`), Task 2 (`validateTable`, `activeProvinces`, `barrierSetFor`, `domainPolygons`, `ensureAwmc`, `loadOhm`).
- Produces:
  - `provincesForSnapshot({ table, year, areas, ohm, barriers, res = 0.01 })` → `{ features, report }`; `features`: `{ k: 'pline', a?: 1 }` LineStrings and `{ k: 'plabel', name, area }` Points; `report`: `{ year, active, placed, snapped: [{ id, km }], unplaced: [id], empty: [id], capped: [id], areas: { id: km2 }, emptyShare, labels, km: { sourced, approx } }`; the caps passed to `fillProvinces` are 50 km for a shape province and `maxKm ?? 800` for a seed province.
  - `buildHistoricalProvinces({ out, cache, fetch, statesDir, pins })` → `{ reports, tiled: [years] }` (`statesDir` defaults to `scripts/historical-provinces/states`, `pins` to `files.json`; the AWMC files load only when a table has barriers); writes `borders/<year>.provinces.json`, the `provinces` key of the index entries (removed from the others), `historical-provinces.json` (sorted unique QID numbers, as `states.json`), `historical-provinces-SOURCE.txt`; then `tileBorders(bordersDir, { years })` for the years whose provinces file was added, changed or removed.
  - `tileBorders(bordersDir, { years } = {})` (tiles.mjs): the lines archive of an entry with `provinces` holds those features too (layer `lines`); with `years`, only those entries are tiled (into `tiles.new/`, then each file renamed over `tiles/`; the others stay; `tiles.new` removed); the 1.5 GB check counts the kept archives too.
  - CLI: `node scripts/historical-provinces/build.mjs --out <dir> [--cache <dir>]`; `node scripts/historical-provinces/preview.mjs --out <dir> --years <list> [--png]` → `web/perf-out/provinces/<year>.svg` (and `.png` through Playwright's chromium): the state's areas, the lines (solid / dotted) and the names, in an equirectangular view of the provinces.

- [ ] **Step 1: Write the failing tests.**
  - Build (synthetic data in a temp dir: one areas file with two areas of ruler "Test" and a client area, a table with two seed provinces, a shape province fed through a fake `ohm` Map, and one province whose seed lies 5° outside): `provincesForSnapshot` gives `pline` features with and without `a`, one `plabel` per province of 2,000 km² and more with the table `name`; `report lists unplaced and empty provinces` (the far seed in `unplaced`; a shape that misses the domain in `empty`; a seed province with `maxKm: 20` in a larger area in `capped`); `buildHistoricalProvinces writes the outputs` (the provinces file, the index key, the QID list `[2, 7]` for qids `Q7`, `Q2`, the SOURCE file naming OpenHistoricalMap CC0 and AWMC ODbL); `second run tiles nothing` (`tiled` is empty and archive bytes are unchanged); `a year that loses its provinces is tiled again` (table changed so no province is active: key removed, file deleted, year in `tiled`).
  - Tiler (in `border-tiles.test.js`): `tileBorders merges the provinces of an entry` (decode the 0/0/0 tile of the lines archive: one feature with `k = 'plabel'` and the name); `tileBorders with years tiles only those` (the other year's archive bytes and mtime unchanged; no `tiles.new`).
- [ ] **Step 2: Run** `npx vitest run test/unit/historical-provinces-build.test.js test/unit/border-tiles.test.js` — FAIL.
- [ ] **Step 3: Implement** `build.mjs`, the `tiles.mjs` change and `preview.mjs`. Per snapshot: active provinces; domain polygons (seeds of the active provinces for the client rule); grid over the domain's bounding box plus 1° (`res`); domain mask; fixed cells from the OHM polygons of the active shape provinces, in table order, only inside the domain; barrier mask from `barrierSetFor`; seeds snapped (report km = cells × 1.1); fill; `traceLines`; `labelPoints`; features; the report. A snapshot without domain or without active province gives no file. The build prints one report line per snapshot and a summary (unplaced, empty, emptyShare above 5 %). It throws when a table is invalid, an OHM relation is missing or does not close, or a file would pass 3 MB. The SOURCE text: OHM (CC0, relation ids with version and timestamp), AWMC geodata (ODbL 1.0, commit, the two files), "province boundaries derived from AWMC geodata are made available under the ODbL 1.0", Wikidata (CC0, QIDs and Latin labels used during curation), the border data, and the method in two sentences. README: purpose, sources and licences, the method (spec section 6 in short), the table format, the order (borders → historical provinces → cities → …), the report, the preview tool, known limits.
- [ ] **Step 4: Run** both test files — PASS; `npx vitest run` — all pass. Smoke run on the full data: `npm run historical-provinces -- --out public/data` — the report line for 117 shows the first table's provinces placed; `node scripts/historical-provinces/preview.mjs --out public/data --years 117 --png` — look at `perf-out/provinces/117.png`.
- [ ] **Step 5: Commit** — "Historical provinces: build, merge into the lines archives, preview".

### Task 4: Province layers in the Ptolemaic and Mappa styles

**Files:**
- Modify: `web/src/provinces.js` (export `PROVINCE_SIZE` and `PROVINCE_FROM`, moved from `today.js` unchanged), `web/src/era-styles/today.js` (import them), `web/src/era-styles/build.js`, `web/src/era-styles/ptolemaic.js`, `web/src/era-styles/mappa.js`
- Test: `web/test/unit/era-styles.test.js`

**Interfaces:**
- Produces: era definition option `provinces: { font, ink, halo, upper = false, spacing = 0.08 }`; with it, `buildEraStyle` adds after the era's own extra layers: `historical-province-lines` (source `borders-end`, filter `k == 'pline'` and no `a`, minzoom 3, solid, width 0.5→0.9 from zoom 3 to 6, opacity 0.35→0.6 from zoom 3 to 5) and `historical-province-dots` (same with `a == 1`, round caps, `line-dasharray [0, 2.5]`, width 1.0→1.4), both just below `borders-start`; `historical-province-names` (filter `k == 'plabel'` and `PROVINCE_FROM`, minzoom 4, `text-size` `PROVINCE_SIZE`, `symbol-sort-key` minus area, `text-max-width` 7, `text-padding` 4, `text-pitch-alignment` map, halo width 1.2 blur 0.5) just above `city-labels` (ruling of Task 4: placed first; below `country-names` most names were dropped).
  - Ptolemaic: `{ font: 'Cinzel Regular', ink: 'rgba(90, 61, 34, 0.85)', halo: 'rgba(232, 211, 162, 0.7)', upper: true, spacing: 0.18 }`. Mappa: `{ font: 'EB Garamond Italic', ink: 'rgba(42, 28, 20, 0.8)', halo: 'rgba(238, 223, 192, 0.7)', spacing: 0.06 }`. Tune by screenshot in Task 5 if needed (then change these values and the test together).

- [ ] **Step 1: Write the failing tests**: `ptolemaic and mappa have the three province layers` (ids, `source: 'borders-end'`, `source-layer: 'lines'`, filters, minzooms, the era font, `text-transform` uppercase for Ptolemaic only); `the other eras have none` (blaeu, imperial, pictorial, today); `province lines lie above the relief and below borders-start`; `names layer right above city-labels` (ruling of Task 4: index of `historical-province-names` = index of `city-labels` + 1 in both eras); the existing today fixture test and the `tile buffer` tests stay green.
- [ ] **Step 2: Run** `npx vitest run test/unit/era-styles.test.js test/unit/border-tiles.test.js` — FAIL.
- [ ] **Step 3: Implement.** In `build.js`, the province line layers join the extras with the default anchor `rivers` (after the era's extras, so above the hillshade); the names layer anchors on `city-labels` (the top symbol layer, so it is placed first; ruling of Task 4).
- [ ] **Step 4: Run** — PASS; `npx vitest run` — all pass.
- [ ] **Step 5: Commit** — "Province layers in the Ptolemaic and Mappa styles".

### Task 5: Rome table I — the republic and the principate (to 293)

**Files:**
- Modify: `web/scripts/historical-provinces/states/rome.json`
- Test: `web/test/unit/historical-provinces-rome.test.js`

**Interfaces:**
- Consumes: Task 2 `validateTable`, `activeProvinces`; Task 3 build and preview.

Curation rules (spec section 7): one entry per stable shape and name; OHM shapes where OHM has the province for the period (inventory below), seeds (capital first; extra seeds for detached parts: Corsica, the Balearics only when not in the shape) elsewhere; dates from OHM where its shape is used, else Wikidata (P571/P576) and the standard lists, with a `note` for a doubtful date; `qid` from Wikidata where there is an item; `name` the short Latin form; `en` the English name. Italy: `Italia` (seed Roma) before −6; the eleven regiones from OHM from −6 (7 BCE) to 292 (names without "Regio": `Latium et Campania`, `Apulia et Calabria`, `Lucania et Bruttii`, `Samnium`, `Picenum`, `Umbria`, `Etruria`, `Aemilia`, `Liguria`, `Venetia et Histria`, `Transpadana`); `Gallia Cisalpina` −80 to −41 from the OHM shapes of regiones VIII–XI. Do not use OHM 2803632 (Italia, admin level 3, under the regiones), 2697386 (a second Tingitana), 2805289 and 2883427 (the exarchate). OHM inventory (relation id, name, OHM dates): 2849306 Sicilia −241..−212 and 2806632 −212..476; 2697842/2697843 Hispania Citerior/Ulterior −197..−154, 2697838/2697839 −154..−27/−19; 2849153 Africa Proconsularis −146..698; 2849414 Gallia Narbonensis −121..476; 2849187 Creta et Cyrenae −67..297; 2849556 Syria −64..198; 2697833 Lusitania −28..409; 2697836 Tarraconensis −27..295; 2849193 Aegyptus −27..641; 2849330 Moesia −27..86; 2849410 Lugdunensis, 2849411 Aquitania −27..476; 2849487 Illyricum −27..8; 2849409 Belgica −22..476; 2849489 Noricum −16..476; 2849491 Raetia −15..476; 2697835 Baetica −14..409; 2849199 Iudaea 6..132; 2686947 and 2803633–2803642 the regiones 7..292; 2849485 Dalmatia 8..480; 2849486 Pannonia 8..433 (use it only to 103; the two Pannonias from 103 by seeds); 2849139 Mauretania Caesariensis 42..293; 2849143 Mauretania Tingitana 42..429; 2849320 Britannia 43..80, 2849318 80..383; 2849415/2849416/2849418 the three Alpine provinces 63..476; 2849387 Germania Superior, 2849388 Germania Inferior 85..; 2849331 Moesia Inferior, 2849332 Moesia I (Superior) 86..; 2684680 Dacia 106..118, 2684676 Dacia Inferior, 2684677/2684674 Dacia Superior, 2684675 Porolissensis, 2684678 Apulensis, 2684679 Malvensis (118..275); 2849201 Arabia Petraea 106..300; 2849544 Armenia 114..118; 2849545 Assyria 116..118; 2849547 Mesopotamia 116..117, 2849546 198..635; 2849203 Syria Palaestina 136..390; 2849555 Syria Phoenice 194..392; 2849552 Coele Syria 198..415; 2849548 Osroene 214..637. Not in OHM (seeds): Sardinia et Corsica, Macedonia, Achaia, Epirus, Thracia, Asia, Bithynia et Pontus, Galatia, Cappadocia, Cilicia, Lycia et Pamphylia, Cyprus, Numidia, Pannonia Superior/Inferior, Moesia before 86 where OHM has none, Gallia Comata, Africa Nova, Germania (−6..9). Check each OHM id, name and date with the cache before use.

- [ ] **Step 1: Write the failing tests** in `historical-provinces-rome.test.js`: `the Rome table is valid`; `117 has the provinces of Trajan's empire` (active names include Aegyptus, Africa, Asia, Achaia, Macedonia, Thracia, Moesia Inferior, Moesia Superior, Dacia (one province 106–118; split by Hadrian), Pannonia Superior, Pannonia Inferior, Dalmatia, Noricum, Raetia, Germania Superior, Germania Inferior, Belgica, Lugdunensis, Aquitania, Narbonensis, Britannia, Tarraconensis, Lusitania, Baetica, Mauretania Tingitana, Mauretania Caesariensis, Sicilia, Sardinia, Corsica (Sardinia et Corsica was divided in AD 6; ruling of Task 5), Creta et Cyrenaica, Cyprus, Cilicia, Lycia et Pamphylia, Galatia, Cappadocia, Bithynia et Pontus, Syria, Iudaea, Arabia, Armenia, Assyria, Epirus, Latium et Campania); `-62 has the republic's provinces` (Sicilia, Sardinia et Corsica, Hispania Citerior, Hispania Ulterior, Macedonia, Africa, Asia, Cilicia, Syria, Gallia Cisalpina, Italia; the names and dates of Transalpina/Narbonensis, Bithynia (et Pontus) and Creta et Cyrenaica are the curator's call with a note); `200 has the Severan east` (Syria Coele, Syria Phoenice, Mesopotamia present; Osrhoene, Armenia, Assyria absent); `224 has the later Severan splits` (Britannia Superior, Britannia Inferior, Numidia, Osrhoene present; Britannia absent); `no two active provinces share a name in a year` (all years from −240 to 700).
- [ ] **Step 2: Run** `npx vitest run test/unit/historical-provinces-rome.test.js` — FAIL.
- [ ] **Step 3: Curate** the entries from −240 to 293 (about 80).
- [ ] **Step 4: Build and review.** `npm run historical-provinces -- --out public/data`; in the report for every snapshot from −299 to 270: no unplaced seed and no empty province (or a `note` that says why), `emptyShare` under 5 % (or a note). `node scripts/historical-provinces/preview.mjs --out public/data --years -199,-163,-109,-62,-13,0,23,43,68,91,100,117,127,165,197,200,224,247,270 --png`; look at each image against a standard map of the Roman provinces of that time; fix the table. Then `npm run dev:data` (stop only the server you started) or `npm run perf:build` + `npm run perf:serve`, and look at 117 and 200 in the Ptolemaic style at zoom 4–5 (Gaul, Asia Minor, Egypt); tune the Task 4 paint values if the names or dots do not read (change the Task 4 test with them).
- [ ] **Step 5: Run** the Rome test and `npx vitest run` — PASS. **Commit** — "Rome provinces: the republic and the principate".

### Task 6: Rome table II — the late empire (293 to the 640s)

**Files:**
- Modify: `web/scripts/historical-provinces/states/rome.json`
- Test: `web/test/unit/historical-provinces-rome.test.js`

Curation rules as Task 5. Sources: the Laterculus Veronensis (about 314) for the first late set, the Notitia Dignitatum (about 400) for the later one, the Wikidata items of class Q182547 for QIDs, capitals and Latin labels; the AWMC `awmc-late` lines are the barriers from 293 (Task 3 table). Two provinces never share a name in a year: the Pannonian Valeria is `Pannonia Valeria`, the Italian one `Valeria`. **Dates give the life of the unit, the border data gives where it draws** (spec section 7): one entry runs through a time when another state held its land. The provinces of Gaul, Spain and Britain end when Roman rule there ended (Britain about 410, Spain and Gaul by 476, with notes); the provinces of Italy, Sicily and Dalmatia last through Odoacer and the Ostrogoths (the border data still calls their land "Western Roman Empire" at 490, and the empire took them back from 535–554) to their loss to the Lombards or their themes; the African provinces run from their creation to 698 (Vandal kingdom 439–533 between); Spania (552–624) is a new unit; the eastern provinces end with their loss (Syria and Palaestina 636–638, Mesopotamia 637, Aegyptus 641) and the rest of the East by the start of the themes (no themes in this plan; a `note` gives the year chosen). Check the domain of 490, 569, 592, 600 and 623 in the report: its empty share must be small and no province may reach its 800 km limit there. OHM late shapes (2849137 Mauretania Sitifensis, 2849138 Caesariensis, 2850085 Novempopulana, 2697837 Gallaecia, 2697841 Tarraconensis, 2697840 Carthaginensis, 2849200 Palaestina III Salutaris, 2849319 Britannia 383–407, 2849202 Palaestina Prima, 2849549 Euphratensis, 2849550 Syria Prima, 2849551 Syria Salutaris, 2849553 Phoenice, 2849554 Phoenice Libanensis, 2849326 Moesia II, 2849328 Scythia Minor, 2849136 Mauretania Prima) where they fit; seeds for all others (about 100).

- [ ] **Step 1: Write the failing tests**: `400 has the late provinces` (active names include Thebais, Augustamnica, Arcadia, Libya Superior, Hellespontus, Lydia, Caria, Pisidia, Lycaonia, Isauria, Paphlagonia, Honorias, Armenia Prima, Europa, Rhodope, Haemimontus, Scythia, Dardania, Praevalitana, Thessalia, Epirus Vetus, Epirus Nova, Pannonia Valeria, Savia, Noricum Ripense, Raetia Prima, Maxima Sequanorum, Lugdunensis Prima, Belgica Prima, Germania Prima, Viennensis, Narbonensis Prima, Novempopulana, Carthaginiensis, Gallaecia, Tuscia et Umbria, Byzacena, Tripolitania, Numidia, Mauretania Sitifensis, Maxima Caesariensis); `490 keeps Italy and Dalmatia` (Tuscia et Umbria, Campania, Sicilia, Dalmatia present; Baetica, Viennensis, Lugdunensis Prima, Maxima Caesariensis absent); `500 has the East` (Thebais, Lydia, Europa present; Viennensis absent); `600 has the reconquests` (Byzacena, Tripolitania, Spania, Sicilia present; Viennensis absent); `no province from 700`; the Task 5 tests stay green.
- [ ] **Step 2: Run** — FAIL. **Step 3: Curate** (about 120 entries).
- [ ] **Step 4: Build and review** as Task 5 for 299, 300, 324, 347, 373, 397, 400, 417, 443, 469, 490, 500, 523, 546, 569, 592, 600, 623 (and 647: no provinces).
- [ ] **Step 5: Run** and **commit** — "Rome provinces: the late empire".

### Task 7: Marker labels and the About text

**Files:**
- Modify: `web/src/provinces.js` (new pure helper), `web/src/main.js`, `web/index.html`
- Test: `web/test/unit/provinces-web.test.js`

**Interfaces:**
- Produces: `noLabelQids(era, quiet, { states, provinces, historical })` in `src/provinces.js` → QID numbers without a marker label: `[]` when not quiet; today: states ∪ provinces; any other era: states ∪ historical. `main.js` loads `historical-provinces.json` (with `parseQids`, as `states.json`; a failed load gives `[]` and is tried again at the next settle) in a quiet look of an older era, and `noLabelFor(era)` uses `noLabelQids`; `syncStates` (or the function that sets labels when a list arrives) also reacts to this list.

- [ ] **Step 1: Write the failing tests**: `noLabelQids` for today (states + provinces, no duplicates), for ptolemaic (states + historical), for a loud look (`[]`).
- [ ] **Step 2: Run** `npx vitest run test/unit/provinces-web.test.js` — FAIL.
- [ ] **Step 3: Implement**; About text (index.html, after the provinces line): "Roman provinces: <a href="https://www.openhistoricalmap.org/" …>OpenHistoricalMap</a> (CC0) and the <a href="https://github.com/AWMC/geodata" …>Ancient World Mapping Center</a> (ODbL); dotted lines are approximate."
- [ ] **Step 4: Run** unit tests — PASS. **Step 5: Commit** — "No marker labels for the Roman province items; About text".

### Task 8: Sample snapshot 117 and end-to-end tests

**Files:**
- Modify: `web/public/sample/borders/*` (snapshot 117 added: `117.lines.json`, `117.areas.json`, `117.provinces.json`, tiles, `index.json`), `web/public/sample/historical-provinces.json`, `web/public/sample/historical-provinces-SOURCE.txt`, `web/scripts/borders/README.md` (sample command with 117)
- Test: `web/test/e2e/era.spec.js`

- [ ] **Step 1: Rebuild the sample**: `node scripts/borders/build.mjs --out public/sample --years 117,1500,1783,1900 --bbox -12,34,42,62 --cache ../../histmap-borders-cache`, then `npm run historical-provinces -- --out public/sample`. `git diff --stat public/sample` must show only the 117 files, the index and the province files; if 1500, 1783 or 1900 change, stop and find why.
- [ ] **Step 2: Write the e2e tests**: `the Roman provinces of 117 show in the Ptolemaic era` (`#lat=44&lon=2&z=5&y=-499,117`: rendered `historical-province-names` (live id) include at least two of Lugdunensis, Aquitania, Narbonensis, Tarraconensis, Belgica; the end source has `pline` features with and without `a`); `no province names after a change to 1783` (from that view, the Early modern button: no rendered feature in any `historical-province-*` layer, no `plabel` in the end source); `missing historical-provinces.json: no message, no errors`.
- [ ] **Step 3: Run** `npx playwright test` — new tests pass; fix the existing tests whose Antiquity views now use the 117 snapshot instead of the first sample year (keep their intent; note each change in the commit message).
- [ ] **Step 4: Run** `npx vitest run` (the sample archive tests) and `npx playwright test` — all pass.
- [ ] **Step 5: Commit** — "Sample snapshot 117 with Roman provinces; e2e tests".

### Task 9: Speed, screenshots and docs

**Files:**
- Modify: `web/README.md` (era map styles: a "Historical provinces" bullet; build order), `docs/superpowers/plans/2026-10-26-plan-j-historical-provinces.md` (Result section)

- [ ] **Step 1: Speed A/B in one session** (the cost is in the data: the province features in the lines archives of the Roman years; the empty layers of the other years cost nearly nothing): on the branch, `npm run perf:build && npm run perf -- --label plan-j`; then remove the `provinces` keys from `public/data/borders/index.json` and run `node -e "import('./scripts/borders/tiles.mjs').then((m) => m.tileBorders('public/data/borders', { years: [<the years that had provinces>] }))"` and `npm run perf -- --label plan-j-without`; then `npm run historical-provinces -- --out public/data` to restore. Compare the Antiquity rows (the button shows snapshot 490, which has provinces) and the others against each other and against the budget of `docs/perf/2026-10-25-workers-buffer.md`. Junction rule: never recursive-delete `perf-out/` while a perf server runs.
- [ ] **Step 2: Screenshots** of the app (Ptolemaic and Mappa) at −62, 14, 117, 200, 300, 400, 490 and 600: globe view and zoom 5 over Gaul, Asia Minor and Egypt; review them (names readable, dots visible, no line outside the state, no name over a country name).
- [ ] **Step 3: Docs**: `web/README.md` bullet (what shows, sources, the table, `npm run historical-provinces`, the order, the speed result); the plan's Result section (counts: entries, snapshots with provinces, archive size change, build time, speed table).
- [ ] **Step 4: Run** `npx vitest run` and `npx playwright test` — all pass.
- [ ] **Step 5: Commit** — "Plan J docs and speed results".

## Result

Final numbers after Task 9 (`.superpowers/sdd/2026-10-26-plan-j-historical-provinces/task-9-report.md`; the speed
tables are in `docs/perf/plan-j.md`; the method, the table format and the known limits are in
`web/scripts/historical-provinces/README.md`). Times are content ready in ms, median of 3 runs, with and without the
province features in one session on 2026-10-27.

- Table: `states/rome.json` has 257 entries (189 names) from 241 BCE to 698 CE. 90 entries have an OHM shape (75
  relations) and the other 167 have seeds at their capital. The entries name 167 Wikidata items
  (`historical-provinces.json`). The Ptolemaic and Mappa styles draw them. The marker labels of those items are off in
  the quiet look of the older eras.
- Snapshots: 42 of the 264 border snapshots have provinces (-201 to 692). Their files hold 2,403 names and 756,882
  line vertices. Every name point lies inside the area of the state. 637 line vertices (0.08 %) lie outside it, by at
  most 0.52 km (the smoothing; under half a pixel at zoom 5). 20 snapshots have more than 5 % of the area without a
  province: -199 (37.9 %), 647 to 692 (94 to 97 %: only the African provinces and Sicilia remain) and 16 others at 5.1
  to 8.1 %. The build report lists them.
- Archives: the 42 lines archives went from 21.4 to 27.0 MB (+26.2 %; +0.1 % at -201, +51.6 % at 373). All 528
  archives went from 971.0 to 976.6 MB (+5.6 MB, +0.58 %; the limit is 1.5 GB). The areas archives are byte-identical.
  The 42 provinces files are 12.5 MB in all (the largest, 587,126 B; the limit is 3 MB).
- Build: `npm run historical-provinces -- --out public/data` took 95.0 s on the full data (the fills of the 42
  snapshots about 15 s, the tiling of 42 years the rest; the downloads were cached). A second run tiled nothing and took
  15.0 s. After a restore (the `provinces` keys taken out of the index, the 42 years tiled again, the build run), the
  index and all the files of the 42 years were byte-identical to before.
- Speed (with provinces / without, same session). Budget, first visit / revisit: 1x 208 / 221, CPU 4x 556 / 524, NET20
  231 / 223.

  | first visit | 1x | 4x | NET20 |
  |---|---|---|---|
  | Antiquity (Ptolemaic) | 151 / 147 | 443 / 440 | **233** / **233** |
  | Middle Ages (Mappa) | 132 / 124 | 423 / 422 | 125 / 129 |
  | Early modern (Blaeu) | 145 / 143 | 415 / 415 | 144 / 145 |
  | 19th c. (Imperial) | 100 / 97 | 328 / 326 | 95 / 98 |
  | 20th c. (Pictorial) | 68 / 67 | 245 / 247 | 72 / 66 |
  | Today | 61 / 59 | 211 / 219 | 61 / 60 |

  | revisit | 1x | 4x | NET20 |
  |---|---|---|---|
  | Antiquity (Ptolemaic) | 51 / 53 | 199 / 197 | 51 / 52 |
  | Middle Ages (Mappa) | 77 / 74 | 220 / 219 | 73 / 78 |
  | Early modern (Blaeu) | 75 / 76 | 302 / 311 | 73 / 71 |
  | 19th c. (Imperial) | 76 / 77 | 272 / 268 | 75 / 76 |
  | 20th c. (Pictorial) | 63 / 66 | 220 / 220 | 62 / 62 |
  | Today | 62 / 59 | 197 / 199 | 62 / 64 |

  No cell is more than 15 % slower with provinces. The largest differences are +13 % (the 1x hop Today -> 20th c., an
  era with no provinces; +8 ms), +10 % (the NET20 first visit of Pictorial, 72 against 66 ms; +6 ms; the runs overlap)
  and +6 % (the 1x first visit of Mappa; +8 ms). The Middle Ages button loads the snapshot 500 (with provinces) as its
  start source, so a small cost there is possible. The year change 1600 -> 1650 takes 54 / 57 ms at 1x (budget 150).
  The NET20 cold load is at most 1371 ms with provinces (budget 1500). The drag is 127 fps at 1x with provinces and
  126 to 127 fps without. The blank check has 0 frames. The one cell over the budget, the first Antiquity visit at
  NET20 (233 ms, budget 231), is the same with and without provinces: it is the two-level cell of
  `docs/perf/2026-10-25-workers-buffer.md`.
- Screenshots: 76 views of the app on the full data, each looked at one by one (not in git; Task 9 report). Ptolemaic
  at -62, 14, 117, 200, 300, 400 and 490. Mappa at 500, 546, 600, 647 and 692 (the era follows the end year, and Mappa
  starts at 500). The globe at zoom 2.2 (117 and 600), the Mediterranean at zoom 3.3, and zoom 5 over Gaul, Asia
  Minor, Egypt and Italy (and, for 400 and later, Africa and the Balkans). The names read (Cinzel capitals; EB
  Garamond italics). The solid and the dotted lines show at zoom 5 and are faint at zoom 3.3. Nothing of the provinces
  shows at the globe zoom, and a view with no Roman land (Gaul from 490) shows none. No province name stands over a
  country name, and no line seen in the views leaves the state. What remains (not changed in Task 9): a name wider
  than its region runs over the neighbour or the sea (Mesopotamia at 117, 200 and 400, and Osrhoene at 400, over
  Parthia, Armenia and the Sasanians; Thessalia, Balearica and Tripolitania at 400 and Tripolitania at 490, over
  Visigoth land, the sea and the Vandal coast; Praevalitana from 300 to 500 at its first letters; Liguria, Tuscia et
  Umbria and Apulia et Calabria at Mappa 600, on narrow Roman strips, over the Lombard Kingdom of Italy); the name
  Dacia at 117 stands on the edge of the area "Dacia" of the border data; and the marker circles of items draw over
  letters in dense places (the Nile, the Levant coast, Sardinia, Sicily, the Aegean). From 647 the East has no
  provinces, as designed (the themes are not in this plan).
- Final review fixes (2026-10-28). Each name gets, for the lettering of each era style, the first zoom (4 to 8) at
  which its text in that lettering has room: at most 5 % of its text box on the land of another area (spec section
  6.7): `fz_ptolemaic` and `fz_mappa`. The names layer of each style shows a name from the zoom of its own lettering.
  Names shown at zoom 4 / 5 / 6 / 7, before and after, and the names among them with more than 5 % of the box on the
  land of another area (glyph advances of the style's font, MapLibre's line breaks):
  Ptolemaic (32 snapshots to 490, 1,888 names): shown 775 / 1,888 / 1,888 / 1,888, now 693 / 1,777 / 1,848 / 1,881;
  over other land 65 / 96 / 15 / 5, now 0 / 0 / 0 / 0. Mappa (10 snapshots from 500, 515 names): shown 92 / 515 / 515 /
  515, now 88 / 478 / 507 / 511; over other land 4 / 25 / 8 / 2, now 0 / 0 / 0 / 0. Picenum Suburbicarium (592, 600)
  shows in the Mappa italics from zoom 8 and never in the capitals. Of the names over a neighbour in the screenshots
  above, Mesopotamia (117, 200, 400), Osrhoene (400) and Tripolitania (490) now show from zoom 6 to 8, and at Mappa
  600 Liguria from zoom 7 and Tuscia et Umbria from zoom 6; Apulia et Calabria at Mappa 600 shows from zoom 5, where
  its box in the italics lies on Roman land, and Thessalia at 400 from zoom 5, where by the estimate less than 4 % of
  its box lies on Visigoth land. The build tiles only the lines archives: 23.0 s with the tiling of all 42 (95.0 s
  before), 16.7 s for a run that tiles nothing; the areas archives keep their bytes and times.
