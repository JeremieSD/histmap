# Plan K — Pre-tiled borders (speed) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Era and year changes in the older eras become as fast as in the today era, because the border snapshots are cut into vector tiles at build time (one PMTiles archive per snapshot and part) and the map no longer tiles GeoJSON at run time.

**Architecture:** A Node build step (`scripts/borders/tiles.mjs`) cuts each `<year>.lines.json` / `<year>.areas.json` with MapLibre's own tiler (`@maplibre/geojson-vt`, same options as a MapLibre GeoJSON source with `maxzoom: 8`), encodes with `@maplibre/vt-pbf`, and writes PMTiles v3 with a small writer. Area features get `ic`, their identity colour (hex), at tiling time. The era styles read the toned colours with `match` on `ic` (no run-time `paintAreas`). The three border sources become `vector` sources; `main.js` points them at an archive with `setUrl` and empties them with an empty-tile protocol.

**Tech Stack:** MapLibre GL JS 6.11 (vector sources, `addProtocol`), pmtiles 4.5 (reader + `zxyToTileId`), `@maplibre/geojson-vt` 6.1.1 and `@maplibre/vt-pbf` 4.3.2 (already installed as MapLibre dependencies: add them to `devDependencies` at the same versions), Node `zlib`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-23-pre-tiled-borders-design.md` (approved 2026-10-23; size budget and colour key changed during planning, marked as Claude's calls there).

## Global Constraints

- Speak to the user in ASD-STE100 Simplified Technical English (project CLAUDE.md). Code comments follow the existing style (plain English, one-line `// why:` reasons).
- No change to the border data or its build (`scripts/borders/build.mjs`, `merge.mjs`, the GeoJSON files). Tiling is a new step after it.
- The map looks the same as before in every era (spec goal 4): same lines, dashed start lines, names, fills, colours, bands, washes. Tiles: no simplification beyond geojson-vt at `maxzoom` 8 — options exactly `{ maxZoom: 8, indexMaxZoom: 8, indexMaxPoints: 0, buffer: 2048, tolerance: 6, extent: 8192 }` (MapLibre: buffer 128 px and tolerance 0.375 px × 8192/512).
- The today era keeps its own colour rule (name match against `countries.js`, fills on all areas); only its three border source definitions change. The today guard fixture (`web/test/fixtures/era-styles/today-style.json`) changes only in those source entries and in the `source-layer` keys of the layers on them.
- Speed budget (spec goal 1): era change into any era ≤ 1.25 × the fixed today numbers: localhost CPU 1x first/revisit ≤ 208 / 221 ms, CPU 4x ≤ 556 / 524 ms, NET20 ≤ 231 / 223 ms. Year change inside an era (Early modern 1600 → 1650) ≤ 150 ms. Drag 120 fps at 1x. NET20 cold load ≤ 1.5 s (Plan I max 1569 ms must not get worse).
- Size: all archives ≤ 1.5 GB (measured estimate 1.33 GB).
- Never put the user's email into code, headers or files.
- Branch `plan-k-pre-tiled-borders` (from `main` at 9a8181b + spec commit). Do not push, merge or delete branches.
- The suite is green at every commit: `cd web && npm test` and `npx playwright test`.
- Commit trailer on every commit:
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01CzxfULFXzwh17sNn7HMucZ`.
- Full border data: `web/public/data/borders/` (264 snapshots, git-ignored; file names of years before 0 start with `-`, so pass them after `--` or read them from `index.json`, never as bare CLI arguments). Sample in git: `web/public/sample/borders/` (1500, 1783, 1900); e2e uses the sample.
- Do not stop node processes you did not start (the user's dev server may run on port 5173).

## Review Focus

1. **Start and end in the same snapshot, or no start** (`bordersFor` gives `start: null`): the start source must show nothing (empty tiles), not the end archive's lines dashed. E2E in Task 4.
2. **Fast year scrubbing**: an archive whose header arrives after a newer request must not be set on the source (generation guard as in today's `syncBorders`). Unit test for the store in Task 4, e2e double change in Task 4.
3. **One archive missing** (listed in `index.json`, 404 on fetch): the border message shows, all three border sources are empty, the markers still work, and the next year with a good archive clears the message. E2E in Task 4.
4. **One areas snapshot in two eras** (1783 in Blaeu 1783–1799 and Imperial 1800–1880): each era shows its own tones for the same `ic`. Unit test in Task 2 (`identityPaint` of Blaeu ≠ Imperial for one colour, each equal to its `def.tone`).
5. **Palette drift** (identity table changed, archives not re-tiled): the sample archives' palette hash must equal `paletteHash()`; the unit test fails with a message that says to run `npm run borders:tiles`. Test in Task 3; app console warning in Task 4.

---

### Task 1: PMTiles writer and border tiler

**Files:**
- Create: `web/scripts/borders/pmtiles-writer.mjs`
- Create: `web/scripts/borders/tiles.mjs`
- Modify: `web/package.json` (devDependencies `@maplibre/geojson-vt` `6.1.1`, `@maplibre/vt-pbf` `4.3.2`; script `"borders:tiles": "node scripts/borders/tiles.mjs"`)
- Test: `web/test/unit/border-tiles.test.js`

**Interfaces:**
- Produces (`pmtiles-writer.mjs`): `writePmtiles(tiles, meta) -> Uint8Array`. `tiles`: array of `{ z, x, y, data }` with `data` the gzipped MVT bytes; `meta`: `{ minZoom, maxZoom, bounds: [w, s, e, n], metadata: object }`. PMTiles v3: tile type MVT (1), tile compression gzip (2), internal compression gzip (2), clustered, identical tile bytes stored once (same offset; consecutive identical tile ids as one run-length entry), leaf directories when the root directory is over 16,384 bytes.
- Produces (`tiles.mjs`): `tileCollection(collection, layer) -> { z, x, y, data }[]` (geojson-vt with the Global Constraints options; every non-empty tile from `tileIndex.tileCoords` via `getTile`; encoded `fromGeojsonVt({ [layer]: tile }, { extent: 8192 })`, gzipped). CLI: `node scripts/borders/tiles.mjs --out <dir>` reads `<dir>/borders/index.json`, writes `<dir>/borders/tiles/<year>.lines.pmtiles` and `<year>.areas.pmtiles` (source layers `lines` and `areas`), and rewrites `index.json` with `linesTiles` and `areasTiles` added to each entry (paths relative to `borders/`, e.g. `"tiles/1497.lines.pmtiles"`). Area features get `ic` (Task 3 adds it; in this task the areas are tiled as they are). It writes into `tiles.new/` and swaps it for `tiles/` only when all years are done, and stops with an error when the total is over 1.5 GB.

- [ ] **Step 1: Write the failing tests** in `border-tiles.test.js`:
  - `writePmtiles round-trips through the pmtiles reader`: three tiles (two with equal bytes) at z 0–2; read back with `new PMTiles(source)` where `source` is `{ getKey: () => 'mem', getBytes: async (offset, length) => ({ data: bytes.buffer.slice(offset, offset + length) }) }`; `getZxy` returns each tile's bytes; `getHeader()` gives `tileType` 1, `minZoom` 0, `maxZoom` 2, `numTileContents` 2; `getMetadata()` equals `meta.metadata`.
  - `leaf directories`: 20,000 distinct tiles at z 8 → every one reads back (spot-check 50 random ids), `rootDirectoryLength` ≤ 16,384.
  - `tileCollection matches MapLibre's GeoJSON tiling`: for `web/public/sample/borders/1500.lines.json`, the decoded z 3 tile x 4, y 2 (it contains Paris) has the same feature count and the same first geometry as `new GeoJSONVT(collection, OPTIONS).getTile(3, 4, 2)`.
- [ ] **Step 2: Run** `cd web && npx vitest run test/unit/border-tiles.test.js` — expected FAIL (modules missing).
- [ ] **Step 3: Implement** `writePmtiles` (tile ids from `zxyToTileId` of `pmtiles`; directory varint encoding per the PMTiles v3 spec: entry count, delta tile ids, run lengths, lengths, offsets with 0 = contiguous + 1) and `tileCollection`, and the CLI.
- [ ] **Step 4: Run** the test file — expected PASS. Then `node scripts/borders/tiles.mjs --out public/sample` and check that `public/sample/borders/tiles/` has 6 archives and `index.json` has the new keys.
- [ ] **Step 5: Commit** (`web/scripts/borders/pmtiles-writer.mjs`, `tiles.mjs`, the test, `package.json`, `package-lock.json`; not the sample archives yet — Task 3 commits them with `ic`).

### Task 2: Identity colours by key (`ic`) in the styles

**Files:**
- Modify: `web/src/era-styles/identity.js` (add the palette and paint helpers; replace `paintAreas` with `markIdentity`)
- Modify: `web/src/era-styles/{ptolemaic,mappa,blaeu,imperial,pictorial}.js` (use `identityPaint`)
- Modify: `web/src/main.js` (call `markIdentity` where it calls `paintAreas`)
- Test: `web/test/unit/identity.test.js`, `web/test/unit/era-styles.test.js`

**Interfaces:**
- Produces (`identity.js`):
  - `identityPalette() -> string[]`: sorted, unique lowercase hex of every colour `identityOf` can give: `lineageColour(id)` for each `LINEAGES` id, `countryOf(name).colour` for each `COUNTRIES` key, and `COMPUTED`.
  - `paletteHash() -> string`: `fnv1a(identityPalette().join(','))` as 8 hex digits.
  - `identityColourOf(props) -> string | null`: `identityOf(props)?.colour ?? null`.
  - `identityPaint(def) -> { colour, band, opacity, has }`: `colour` = `['match', ['get', 'ic'], hex1, def.tone(hex1), …, def.palette.ink]`; `band` the same with `mixHex(def.tone(h), def.palette.ink, BAND_INK)`; `opacity` the same with `def.areaOpacity(def.tone(h))` and fallback `0`; `has` = `['has', 'ic']`. Cached per `def` object.
  - `markIdentity(collection) -> collection`: a copy with `ic` on each area feature that has an identity (no `ic` for peoples and unclaimed land); cached per collection (WeakMap); era-independent. Removed in Task 4.
- The era files: `fillColour: PAINT.colour`, `fillOpacity: PAINT.opacity`, `fillFilter: ['all', ['==', ['get', 'k'], 'area'], PAINT.has]`, band/wash layers `PAINT.band` and the same filter, with `const PAINT = identityPaint(<the def>)` (build the def object first, then add the paint keys, so `tone`, `palette.ink` and `areaOpacity` are the era's own).

- [ ] **Step 1: Write the failing tests:**
  - `identity.test.js`: `identityPalette()` contains `identityColourOf(p)` for every name/ruler pair in `test/fixtures/colours/names-all.json` that has an identity; it has no duplicates and is sorted; `paletteHash()` is 8 hex digits and stable across two calls.
  - `identity.test.js`, **same colours as Plan I**: for each older era and for 200 fixture areas (every 50th), evaluating `identityPaint(def).colour/band/opacity` with `@maplibre/maplibre-gl-style-spec` `createExpression` on `{ properties: markIdentity(...).features[i].properties }` equals what the Plan I `paintAreas` gave (`def.tone(colour)`, `mixHex(...)`, `def.areaOpacity(...)`) — compute the expected values in the test from `identityOf`, not from the removed function.
  - Review Focus 4: for `#1c7471` (Ottoman teal), Blaeu's `colour` output ≠ Imperial's, and each equals its own `def.tone('#1c7471')`.
  - `era-styles.test.js`: the older eras' fill and band layers filter on `['has', 'ic']` and none of them reads `fc`, `fb` or `fo`; the today guard still passes unchanged.
- [ ] **Step 2: Run** `npx vitest run test/unit/identity.test.js test/unit/era-styles.test.js` — expected FAIL.
- [ ] **Step 3: Implement** the helpers, the era file changes and `markIdentity` in `main.js` (`setData(id === 'areas' ? markIdentity(data[i]) : data[i])`).
- [ ] **Step 4: Run** `npm test` and `npx playwright test` — expected all PASS (update e2e checks that read `fc` to read `ic`: the peoples e2e "Arabs without fc, Ottoman Empire with fc" becomes `ic`).
- [ ] **Step 5: Commit.**

### Task 3: `ic` in the tiles, sample archives, palette hash

**Files:**
- Modify: `web/scripts/borders/tiles.mjs` (areas: `ic` from `identityColourOf`; metadata `{ palette: paletteHash(), vector_layers: [...] }`)
- Create: `web/public/sample/borders/tiles/{1500,1783,1900}.{lines,areas}.pmtiles` (generated, committed)
- Modify: `web/public/sample/borders/index.json` (generated)
- Modify: `web/scripts/borders/README.md` (the tiling step: command, output, options, when to re-run: after a border rebuild and after any change to `identity.js`, `countries.js`, `peoples.js` or `colour-repairs.json`)
- Modify: `web/README.md` (data build order: borders → **border tiles** → cities → …)
- Test: `web/test/unit/border-tiles.test.js`

**Interfaces:**
- Consumes: `identityColourOf`, `paletteHash` (Task 2); `tileCollection`, `writePmtiles` (Task 1).
- Produces: archives whose `areas` features carry `ic`; metadata key `palette`.

- [ ] **Step 1: Write the failing tests:**
  - `sample areas archives carry ic`: decode all tiles of `public/sample/borders/tiles/1783.areas.pmtiles` (pmtiles reader over the file bytes, `@mapbox/vector-tile` + `pbf`); every feature with `ic` has `ic === identityColourOf(props)`; features whose `name`/`ruler` is a people (`isPeopleArea`) have no `ic`; at least one feature has `ic`.
  - Review Focus 5: `sample archives match the palette`: each sample areas archive's `getMetadata().palette === paletteHash()`, with the message `'re-tile: npm run borders:tiles -- --out public/sample (and public/data)'`.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement**, then run `node scripts/borders/tiles.mjs --out public/sample`.
- [ ] **Step 4: Run** `npm test` — expected PASS.
- [ ] **Step 5: Commit** (including the six sample archives and `index.json`).

### Task 4: The app reads the archives

**Files:**
- Modify: `web/src/era-styles/build.js` (vector border sources, `source-layer` on their layers, `EMPTY_TILES`)
- Modify: `web/src/borders.js` (`archive(year, part)`)
- Modify: `web/src/main.js` (empty-tile protocol, `syncBorders` with `setUrl`/`setTiles`, palette warning; remove `markIdentity` use and the GeoJSON border load)
- Modify: `web/src/era-styles/identity.js` (remove `markIdentity`)
- Modify: `web/test/fixtures/era-styles/today-style.json` (only the documented source lines)
- Test: `web/test/unit/era-styles.test.js`, `web/test/unit/borders.test.js` (or the existing store test file), `web/test/e2e/era.spec.js`

**Interfaces:**
- Produces (`build.js`): `EMPTY_TILES = 'histmap-empty://{z}/{x}/{y}'`; `BORDER_LAYERS = { 'borders-start': 'lines', 'borders-end': 'lines', 'borders-areas': 'areas' }`; each border source is `{ type: 'vector', tiles: [EMPTY_TILES], maxzoom: 8 }`; every layer whose `source` is a key of `BORDER_LAYERS` gets `'source-layer'` = its value (added in one place in `buildEraStyle`, not in the era files).
- Produces (`borders.js`): `createBorderStore(fetchJson, base, openArchive, cacheSize = 8)`; `archive(year, part) -> Promise<string>` resolves to `pmtiles://<base>borders/<entry[part + 'Tiles']>` after `openArchive(url)` resolved (cached LRU like the files now; a failed open is removed from the cache, so the next call tries again). `years()` unchanged; `load()` removed.
- `main.js`: `openArchive(url)` = `const p = new PMTiles(url); protocol.add(p); const meta = await p.getMetadata(); if (url.endsWith('.areas.pmtiles') && meta.palette !== paletteHash()) console.warn(...)`; `maplibregl.addProtocol('histmap-empty', async () => ({ data: new ArrayBuffer(0) }))`. In `syncBorders`, for each changed source: `source.setUrl(url)` for a year, `source.setTiles([EMPTY_TILES])` for null; failure path sets all three to empty tiles and shows `BORDERS_MESSAGE` as now.

- [ ] **Step 1: Write the failing tests:**
  - Unit (`build.js`): every older era style and the today style have the three border sources as `{ type: 'vector', tiles: [EMPTY_TILES], maxzoom: 8 }` (areas only where a layer uses it), and every layer on them has the right `source-layer`.
  - Unit (today guard): the fixture is regenerated by the same capture as Plan I Task 1, and a test asserts that the diff between the old fixture (read from git: `git show 9a8181b:web/test/fixtures/era-styles/today-style.json`, saved as `today-style-geojson.json` beside it for the test) and the new style is only in `sources['borders-*']` and in `source-layer` keys.
  - Unit (store), Review Focus 2: two `archive()` calls for the same year share one `openArchive` call; a rejected `openArchive` is retried on the next call; `archive(year, 'areas')` gives `pmtiles://…/borders/tiles/<year>.areas.pmtiles`.
  - E2E (rewrite the border helpers to `querySourceFeatures(id, { sourceLayer })`): borders, names and fills show in each era on the sample; no fill on a people's area (`ic` absent); Review Focus 1: at a range inside one snapshot, `querySourceFeatures('borders-start', { sourceLayer: 'lines' })` is empty; Review Focus 2: two quick year changes end with `debug.borders` and the source URLs of the second; Review Focus 3: route `**/borders/tiles/1783.*` to 404 → message shows, the three sources are empty, markers still show; then a year in 1900 clears the message.
  - E2E: replace the `setDataCalls` test with the same check on `setUrl`/`setTiles` calls (only the changed source is set).
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npx playwright test` — expected all PASS.
- [ ] **Step 5: Commit.**

### Task 5: Full tiling, speed gate, screenshots, docs

No product code unless a check fails (then fix in a new commit and re-run that check).

**Files:**
- Modify: `web/README.md` (era-styles section: the tiles, `ic`, no `paintAreas`), `web/scripts/borders/README.md` (measured size and run time)
- Report: `<scratchpad>/perf/report-plan-k.md` (scratchpad: `C:\Users\Jerem\AppData\Local\Temp\claude\C--Users-Jerem-Projects\0e0108e4-a666-4355-94e4-d8e3610a378b\scratchpad`)

- [ ] **Step 1:** `cd web && npm run borders:tiles -- --out public/data`; record the run time and the total size (must be ≤ 1.5 GB).
- [ ] **Step 2:** Adapt the perf scripts in `<scratchpad>/perf/` (`instrument.js` logs `setUrl`/`setTiles` as it logs `setData`; `era-h.mjs`, `load.mjs`, `smooth-i.mjs` otherwise unchanged), build to `<scratchpad>/perf/dist-k` with the full data (as `rebuild-i.ps1` does), and run the `batch-i.sh` set as `batch-k.sh`: 3 runs, medians, today in the same run.
- [ ] **Step 3:** Compare against the Global Constraints budget. If any number is over budget: stop, write the numbers and the profile cause into the report, and report DONE_WITH_CONCERNS (do not start other speed work).
- [ ] **Step 4:** Screenshots: re-run `<scratchpad>/plan-i/final/shot.mjs` against `dist-k` into `<scratchpad>/plan-k/final/`, and a pixel diff with `<scratchpad>/plan-i/final/` (per shot: share of pixels with ΔRGB > 16). Explain every shot over 0.5 %, and look at each such pair by eye.
- [ ] **Step 5:** Docs; `npm test` and `npx playwright test` pass; commit.

### Task 6: Speed fixes after the gate (added by the controller after Task 5)

Task 5 measured (report: `.superpowers/sdd/2026-10-23-plan-k-pre-tiled-borders/task-5-report.md`): localhost 1x era change met except Blaeu 258 / Imperial 215 / Mappa 211 (budget 208); every NET20 era change over (446–552 ms, also into today 453 against 185 in Plan I); CPU 4x first visits over for Ptolemaic, Mappa, Blaeu, Imperial; the borders blink on every change (source remake: 40–60 ms localhost, 0.1–0.4 s NET20). Causes: per change a chain of 3–4 round trips (archive header → areas metadata → areas leaf directory → tiles), no reuse on revisits (8-archive cache, about 17 archives per era cycle; Chrome does not cache `206` range responses), and the remake drops the old tiles at once.

**Files:**
- Modify: `web/scripts/borders/pmtiles-writer.mjs` (root directory holds the low-zoom tile entries), regenerate the sample archives (and `public/data` in Step 5)
- Modify: `web/src/main.js`, `web/src/borders.js` (and a new small module if the cache needs one, e.g. `web/src/archive-cache.js`)
- Test: `web/test/unit/border-tiles.test.js`, `web/test/unit/borders.test.js`, `web/test/e2e/era.spec.js`

**Requirements:**
1. **No leaf hop at low zoom.** The writer puts the tile entries of zooms 0–`ROOT_MAX_ZOOM` directly in the root directory (tile ids of lower zooms are all smaller than those of higher zooms, so the root can hold those entries followed by leaf pointers for the rest; PMTiles v3 allows tile entries and leaf entries in one directory). Pick the largest `ROOT_MAX_ZOOM` for which header + root + metadata stay within 16,384 bytes for the biggest archive (`1497.areas`); at least 4. Test: the pmtiles reader finds every z ≤ `ROOT_MAX_ZOOM` tile of a sample areas archive with no leaf request (count `getBytes` calls on the custom source: one 16 KB call, then one per tile).
2. **The palette check leaves the critical path.** `openBorderArchive` resolves after the header only; the metadata palette check runs after the source is set and only writes the console warning.
3. **Reuse across visits.** (a) The store keeps at least 32 open archives. (b) Fetched archive byte ranges (directories and tiles) are kept in an in-memory LRU of at most 64 MB, keyed by archive URL + offset + length, shared by all border archives, so a revisit makes no network request for tiles it already fetched. Test (unit): a second `getBytes` for the same range does not call `fetch`; the LRU drops the least recently used ranges over the byte limit.
4. **Prefetch neighbours.** After an era is shown (in idle time, like `preloadNeighbours`), open the archives of the era buttons next to it (their end snapshots, lines and areas) and fetch their tiles at zoom 0–2 into the range cache. No prefetch on a hidden page or with `navigator.connection.saveData`.
5. **No blink.** On a year or era change, once a snapshot was shown, every animation frame shows either the old or the new snapshot's borders and fills — never neither — unless the new snapshot fails (then the failure path empties them as now). Keep the race safety of Task 4 (no `setTiles` on a live source while tiles load). A mechanism that meets this: add the new archive as a second source (a second id per role) with copies of the role's layers placed directly above the old ones and drawn invisibly (fill/line/text opacity 0, so MapLibre still loads their tiles), then, when the new source is loaded (`isSourceLoaded`, generation-checked), give the copies the real opacities and remove the old source and layers in the same frame. The builder may choose another mechanism that meets the rule. Test (e2e): during a year change on the sample with tiles delayed by 300 ms (route), sample every frame with `queryRenderedFeatures` on the role's layers: no frame with zero border features between the change and the new snapshot (old features until the swap, new after); and the start/end/areas generation and failure tests of Task 4 still pass.

- [ ] **Step 1:** Write the failing tests (requirements 1, 3, 5; requirement 2 by a unit or e2e check that the source is set before the metadata request resolves).
- [ ] **Step 2:** Run — expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` and `npx playwright test` PASS; re-tile the sample; commit.
- [ ] **Step 5:** Re-tile `public/data` (`npm run borders:tiles -- --out public/data`), rebuild `dist-k`, run the Task 5 speed batch and `blank-k.mjs` again (the scripts are in `<scratchpad>/perf/` and `<scratchpad>/plan-k/`), and report against the budget (same table as Task 5). Gate as in Task 5: if still over, stop and report with causes; no further speed work.

### Task 7: Prefetch for first visits (added by the controller after Task 6, user decision)

Task 6 measured (report: `.superpowers/sdd/2026-10-23-plan-k-pre-tiled-borders/task-6-report.md`, sections "Step 5", "Profiled causes" and "Fix round 1"): every revisit and the today era meet the budget, the borders no longer blink, but NET20 **first** visits of the older eras stay over (Ptolemaic 348, Mappa 408, Blaeu 424, Imperial 363, Pictorial 287; budget 231), and 1x Blaeu 267 / Imperial 217 (budget 208). Causes: the prefetch reads only the **end** snapshot of the next buttons (a button range also shows a **start** snapshot, which then costs a header round trip and its tiles on the critical path); it runs one request at a time (1.5–3 s per neighbour), so it is not done when the next button is clicked; it fetches z0–2, not the tiles of the current view; eras that are not neighbours (Antiquity from today) get nothing; and `archive.getZxy` decompresses on the main thread during prefetch.

**Files:**
- Modify: `web/src/main.js` (prefetch), `web/src/archive-cache.js` (raw range prefetch), maybe a new small `web/src/border-prefetch.js` if main.js grows
- Test: `web/test/unit/archive-cache.test.js` (or a new `border-prefetch.test.js`), `web/test/e2e/era.spec.js`

**Requirements:**
1. **Both snapshots.** The neighbour prefetch covers every snapshot the neighbour button shows (start and end), areas before lines.
2. **The tiles of the view.** The prefetch fetches the neighbour snapshots' tiles that cover the current view at the zoom MapLibre will request (the view's tile zoom, capped at the archive max zoom), in place of fixed z0–2. A later camera move does not restart it.
3. **Parallel, raw, bounded.** At most 3 prefetch requests in flight. Prefetch stores the raw byte ranges in the range cache (directory entry lookup in the cached root, then a ranged read) and does not decompress or decode tiles on the main thread. Total prefetch bytes per shown era ≤ 8 MB; a newer era change cancels the older chain (as now); the critical path (tiles MapLibre asks for) never waits behind a prefetch request — the cache shares an in-flight prefetch fetch of the same range instead of starting a second one.
4. **Every era's entry point.** After the neighbour prefetch, in idle time, fetch the first 16,384 bytes (header + root + metadata) of the start and end lines/areas archives of every other era button, so a first visit to any era needs no header round trip. No prefetch on a hidden page or with `navigator.connection.saveData` (as now).
5. **No change** to the swap, the tiles, the styles or the look.

Tests: unit — the raw prefetch fills the cache so a later `getBytes` of the same range makes no fetch; at most 3 in flight; the byte cap stops the chain. e2e — after an era shows, the start and end archives of the neighbour buttons are requested (both parts); a header request for a non-neighbour era happens in idle time; no prefetch with saveData.

- [ ] **Step 1:** Write the failing tests.
- [ ] **Step 2:** Run — expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` and `npx playwright test` PASS; commit.
- [ ] **Step 5:** Rebuild `dist-k`, run the Task 5 speed batch (all modes, the batch-k6 scripts) and the blank check. Also run the era sequence once more with a 3 s pause before each click (a person who looks at the map before the next click) and report it as a second table; the budget is judged on the normal sequence. Report against the budget with the Task 6 numbers beside. Gate: if still over, stop and report with causes; no further speed work.

### Task 8: Fonts, glyphs and water off the critical path (added by the controller after Task 7, user decision)

Task 7 measured (report: `.superpowers/sdd/2026-10-23-plan-k-pre-tiled-borders/task-7-report.md`): after a click no border tile request is on the critical path, but NET20 first visits stay over for Ptolemaic 293, Mappa 313, Blaeu 285 (budget 231). The probe found on the critical path of a first visit: the era's web font file (`@fontsource` woff2 of the era's UI/label fonts), the glyph PBFs of the era's fontstacks (Mappa 6, Blaeu 5; `public/fonts/{fontstack}/{range}.pbf`, see `web/src/basemap.js`), and `old-water.json`, which is requested again on every era change.

**Files:**
- Modify: `web/src/main.js` (or `web/src/border-prefetch.js` / a new small module for the glyph and font prefetch), the module that sets the `old-water.json` source
- Test: unit tests next to the changed modules, `web/test/e2e/era.spec.js`

**Requirements:**
1. **Glyphs of the next eras.** In the idle prefetch for the neighbour buttons (after their border ranges), fetch the glyph PBFs the neighbour era's style will request first: for each fontstack in its style, the ranges of the glyphs MapLibre asks for at the current view (at least range `0-255`; add the ranges the probe saw). A later request by MapLibre for the same PBF makes no network request (an in-memory cache behind a protocol, or the HTTP cache if the responses are cacheable — prove it in the e2e test by counting network requests).
2. **Web fonts of the next eras.** In the same idle time, load the neighbour era's web font faces (`document.fonts.load` for each family/weight/style the era uses), so the woff2 is not on the critical path.
3. **Water once.** `old-water.json` is requested at most once per page load (keep the parsed data or reuse the source), with no change to how the water looks.
4. **Bounds.** No prefetch on a hidden page or with saveData (as now); a newer era change cancels the older chain; the 8 MB cap counts glyph bytes too.
5. **No change** to the swap, the tiles, the styles or the look (screenshots of one older era before/after equal).

Tests: e2e — after an era shows, the neighbour era's glyph PBFs and font files are requested in idle time, and a click into that era then makes no glyph or font request; two era changes request `old-water.json` once. Unit tests for any new module.

- [ ] **Step 1:** Write the failing tests.
- [ ] **Step 2:** Run — expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` and `npx playwright test` PASS; commit.
- [ ] **Step 5:** Rebuild `dist-k`, run the speed batch (all modes) and the blank check, with Task 7 numbers beside (same-session A/B against ed51f7c if the machine speed differs). Gate: if still over, stop and report with causes.

## Result

Final numbers after Task 8 (`.superpowers/sdd/2026-10-23-plan-k-pre-tiled-borders/task-8-report.md`; content
ready, median of 3). The user accepted them on 2026-10-23 with the cells below over the budget.

- NET20 first visits: Imperial, Pictorial and today in the budget of 231 ms; Mappa 227 (220-239 over runs) at the limit; Ptolemaic 287
  and Blaeu 256 ms over it.
- CPU 1x first visits: Mappa, Blaeu and Imperial 216-253 ms (budget 208); the others in the budget.
- CPU 4x first visits: Ptolemaic 788, Mappa 557-628 and Blaeu 580-642 ms (budget 556); the others in the budget.
- NET20 cold load into Blaeu: 1518 ms (budget 1500; the Plan I max of 1569 is not exceeded).
- In the budget: all revisits (1x, 4x, NET20), the year change 1600 -> 1650 (120 ms at 1x), drag (144 fps at
  1x), and 0 blank frames in the blank check.
- The floor is the worker decode and layout of the new era's tiles: no request is left on the critical path
  of a click into a neighbour era. Ptolemaic is not a neighbour of today, so its view tiles and style files
  still load on the click.

After Plan K (2026-10-25): 4 MapLibre workers, a tile buffer of 16 px (not 128 px) and a prefetch of all era
buttons took most of these cells into the budget; see `docs/perf/2026-10-25-workers-buffer.md`.
