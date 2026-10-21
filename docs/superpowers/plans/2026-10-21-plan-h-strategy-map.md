# Plan H: Modern Strategy-Map Style Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "today" era style with an Imperator-like strategy map: painted land with relief, rich identity colours per country, large local country names, provinces with local names, local-name hover texts with English in brackets, and quieter markers at low zoom.

**Architecture:** Two new data builds (a Natural Earth II raster PMTiles archive; a provinces data set from Natural Earth admin-1 + Wikidata), two new hand-written tables (countries: display names + colours; provinces: romanized names for non-Latin states), a rewritten `today.js` era definition using new optional hooks in `buildEraStyle`, and a reusable marker "map first" look.

**Tech Stack:** Node 26 scripts (web/scripts), GDAL 3.8 + `pmtiles` CLI in WSL (`wsl -e bash -lc`), MapLibre GL JS 6 (raster, raster-dem/hillshade, geojson sources), vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-21-modern-strategy-map-design.md`

## Global Constraints

- Only the today era changes look (end year ≥ 2000 and "All"). Other eras must render as before (their e2e and screenshot tests stay green).
- Names on the map: local name, plain Latin letters (no accents; `plainLetters` in `web/scripts/cities/names.mjs`), no generic words. Hover text: `Local (English)`; only one name when equal.
- No new runtime dependencies; dev dependencies only when a build needs them. No API keys. External tiles allowed: OpenFreeMap (existing) and AWS Terrain Tiles `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` (public open data).
- Big data in `web/public/data/` (git-ignored); a small sample of each new data set in `web/public/sample/` (in git) so the e2e suite runs offline from the sample like now.
- Every new data set has a `SOURCE.txt` and an About-text line (Natural Earth: public domain; AWS Terrain Tiles: "Terrain Tiles, Mapzen and AWS Open Data, sources incl. SRTM, GMTED, ETOPO1"; Wikidata CC0).
- Wikidata access only through the existing `createWikidata` + cache; User-Agent as now. Never put the user's email into code, headers or files.
- Code comments in plain English like the code around them.
- `npm test` and `npx playwright test` in `web/` pass at the end of each task.
- Plan G speed must not get noticeably worse for the today era (Task 9 measures).

## Review Focus

1. A border `name` in a 2000+ snapshot that is not in the country table: the map must still show a fill colour and a readable name (documented default: neutral colour, name = plainLetters(border name)), and the coverage test must name it.
2. Overseas parts and enclaves (French Guiana, Cabinda, Kaliningrad, Alaska): parent colour; no huge name on a tiny island.
3. De-facto control changes inside the today era (Crimea 2014): the province name follows the controller of the end year, like the cities.
4. Zoom between the raster and the vector land (about z5–7): no blank or double-dark band; the hillshade does not double the raster's own relief at low zoom.
5. Hover on a name label where a marker is also under the pointer: the marker hover keeps priority (marker hover exists today).

---

### Task 1: Country table (display names, English names, colours, parents)

**Files:**
- Create: `web/scripts/countries/extract.mjs` (reads the full border data; writes the fixtures below)
- Create: `web/test/fixtures/countries/names-2000.json` (every distinct area/label `name` and `ruler` in snapshots with year ≥ 2000, with feature counts and total area) and `web/test/fixtures/countries/neighbours-2024.json` (pairs of names whose areas touch in the 2024 snapshot; touching = a vertex of one within 2 km of the other's boundary, or a shared line feature — builder's choice, documented)
- Create: `web/src/era-styles/countries.js`
- Test: `web/test/unit/countries.test.js`

**Interfaces:**
- Produces: `COUNTRIES: { [borderName]: { local, en, colour, parent? } }` and helpers `countryOf(name) -> { local, en, colour }` (resolves `parent`; unknown name → `{ local: plainLetters(name), en: name, colour: DEFAULT_COLOUR }`), `countryColourExpr()` and `countryNameExpr()` (MapLibre `match` expressions on `['get','name']`), `countryHoverText(name)` → `"Local (English)"` or one name.
- `local` = the state's short name in its own language, plain letters (Deutschland, Ellada, Misr, Nihon, Rossiya, Cote d'Ivoire, Eire? → use the official short local name; Ireland: "Eire"). `en` = short English name. Wrong source names are corrected here (Mali Federation → Mali, Estado Novo on Cabinda → parent Angola, Third Hellenic Republic → Ellada/Greece, Federated Republic of Germany → Deutschland/Germany, Former Yugoslav Republic of Macedonia → Severna Makedonija/North Macedonia, Mujahideen, "Russian-occupied territories" (Transnistria) → Pridnestrovie, Gaza/Hamas → Filastin/Palestine; unnamed areas stay unnamed).
- `colour`: identity colour, hex; a one-line `// why` comment per state (flag/team/game convention). Famous associations keep their colour.

- [ ] Step 1: write `extract.mjs`; run it on `web/public/data/borders`; commit the two fixtures.
- [ ] Step 2: failing tests: (a) every name in `names-2000.json` with total area > 1,000 km² has an entry (directly or via `parent`); (b) for every pair in `neighbours-2024.json` with different resolved states, the colour difference (CIEDE2000, or CIE76 in Lab — builder's choice, threshold documented, start at ΔE 12) is above the threshold; (c) every `local` and `en` passes the plain-letter rule (`plainLetters(x) === x`); (d) `countryHoverText` gives `"Deutschland (Germany)"` and `"Nederland (Netherlands)"`, and one name for `"Mali"`; (e) the expressions are valid (`maplibre-gl` `validateStyleMin` on a tiny style, as existing era-style tests do).
- [ ] Step 3: fill the table until the tests pass; resolve neighbour clashes by changing the less famous state (document each change in its comment).
- [ ] Step 4: commit.

### Task 2: Natural Earth II raster archive

**Files:**
- Create: `web/scripts/terrain/build.sh` (WSL; downloads `NE2_HR_LC_SR_W_DR.zip` from naturalearthdata.com into `../histmap-cities-cache/terrain/` with a recorded sha256, warps to EPSG:3857, tiles z0–6 (256 px, WebP quality ~85) to MBTiles with `gdal_translate -of MBTILES` + `gdaladdo`, converts with `pmtiles convert`), `web/scripts/terrain/README.md`, `SOURCE.txt`
- Output: `web/public/data/terrain/ne2.pmtiles` (ignored); `web/public/sample/terrain/ne2.pmtiles` (z0–3 only, in git, < 3 MB)
- Modify: `.gitignore` only if needed

- [ ] Step 1: write the script with `--maxzoom` and `--out` options; check `gdal_translate`, `gdaladdo`, `pmtiles` exist and stop with a clear message if not.
- [ ] Step 2: run full and sample builds; record sizes and the sha256 in the README.
- [ ] Step 3: a tiny unit test is not useful here; instead check with `pmtiles show` that minzoom/maxzoom/bounds/tile type are right, and paste the output in the task report.
- [ ] Step 4: commit (script, README, SOURCE, sample archive).

### Task 3: Era-style hooks and the new today style (land, sea, relief, fills, names)

**Files:**
- Modify: `web/src/era-styles/build.js` (optional def hooks, below), `web/src/era-styles/today.js` (rewrite), `web/src/basemap.js` / `web/src/config.js` (data URL of the raster archive, like other data), `web/src/items-layer.js` only if the look object needs new keys
- Test: `web/test/unit/era-styles.test.js`, `web/test/e2e/era.spec.js`

**Interfaces:**
- Consumes: Task 1 `countryColourExpr`, `countryNameExpr`; Task 2 archive at `${DATA_BASE}terrain/ne2.pmtiles`.
- Produces in `buildEraStyle(def, ctx)`: optional `def.fillColour` (expression; replaces the `c`-index fills when given), `def.fillOpacity` (number or expression), `def.nameField` (expression; default `['get','name']`), `def.landLayers(ctx)` (layers put just above `background`, below `sea`), `def.extraSources(ctx)` (exists). `ctx` gains `dataBase` (resolved data URL). Other eras pass none of these and their styles stay byte-identical (test: snapshot of each other era's built style JSON before/after).
- The today style: background (sea-blue fallback), NE2 raster (opacity 1 to z5, fades to 0 by z7), OMT landcover/landuse fills from z5 (forest/wood, grass/meadow, farmland, sand, rock/bare, glacier/ice, wetland) in a palette sampled to match NE2, hillshade from `raster-dem` (terrarium, AWS URL) fading in from z4 (so it does not double the raster's baked relief), sea (OMT water) above land with a lighter shallow band near coasts (builder's choice: e.g. a wide blurred `line` on water polygons, or the raster's own sea at low zoom), country fills at opacity ~0.45–0.55 over land, thin dark-brown border lines, country names in `Cinzel Regular`, upper case, spaced, size by area (larger than now: about 12–28 px), local names via `countryNameExpr`. No roads, no OMT place labels.

- [ ] Step 1: failing unit tests: hooks absent → other eras' style JSON unchanged (snapshot fixtures written from the current main before the change); today style has sources `ne2` (raster, pmtiles URL), `relief` (raster-dem, terrarium encoding), `borders-areas`; layer order background < land layers < sea < fills < borders < names; `fills` uses the Task 1 colour expression; `country-names` uses the local name expression and Cinzel; style validates.
- [ ] Step 2: implement; adjust e2e that asserted the old today look (gilt, no fills).
- [ ] Step 3: e2e: today era requests the areas file, the ne2 archive and terrarium tiles (route the AWS tiles to a local fixture PNG in tests so the suite stays offline).
- [ ] Step 4: screenshots (z3, z5, z7) of the Balkans/Black Sea, western Europe, Middle East to `web/test-results/plan-h/` (not in git); look at them and tune palette/opacity; describe the result in the report against spec section 1.
- [ ] Step 5: run all tests; commit.

### Task 4: Provinces data build

**Files:**
- Create: `web/scripts/provinces/build.mjs`, `web/scripts/provinces/merge.json` (per-country rule to merge Natural Earth admin-1 units into the first level: field and value map, e.g. FR → `region`, IT → `region`, ES → `region`, GB → `geonunit`; add others found by the check in Step 2), `web/scripts/provinces/README.md`, `SOURCE.txt`
- Output: `web/public/data/provinces.json` and `web/public/data/provinces-lines.json` (ignored); same in `web/public/sample/` for the sample bbox `-12,34,42,62`
- Test: `web/test/unit/provinces.test.js`

**Interfaces:**
- Consumes: Natural Earth `ne_10m_admin_1_states_provinces` (cache it like the border sources); `createWikidata` + cache, `acceptedName`, `plainLetters`, `languagesOf`, `controlLookup`/`controllersIn` from `web/scripts/cities/*` (use the border snapshots 2000+ for control); the curated table of Task 5 (empty until then: `web/scripts/provinces/curated.mjs` exporting `CURATED_PROVINCES = {}` keyed by QID → `[{ from, to, name }]`).
- Produces `provinces.json` = `[{ id, lon, lat, area, en, names: [{ from, to, name }] }]` (`id` = QID, the label point inside the polygon (pole of inaccessibility or the largest polygon's centroid moved inside), `area` km², `en` = English label without generic words, `names` like cities.json over years 2000–2026), and `provinces-lines.json` = a FeatureCollection of province boundary lines only between provinces of the same country (country borders come from the border data), simplified for z ≤ 8.
- Generic words removed (Province, Oblast, Region, County, Governorate, State, Prefecture, Voivodeship, Department, Autonomous Community, Land, and local equivalents such as "oblast", "il", "vilayeti", "muhafazat"; list in the script with tests).

- [ ] Step 1: failing tests for the pure parts: merge rule (FR units → 13 régions; GB → 4 nations), generic-word stripping (Sofia Oblast → Sofiya with the bg label; Bolu Province → Bolu; Bavaria → Bayern), name choice by controller (a Crimea-like fixture switches name at 2014), plain letters.
- [ ] Step 2: build; print per country the number of units before/after merge and flag countries with > 40 units (candidates for `merge.json`); decide merges for flagged countries where a true first level exists in the NE fields; record decisions in the README.
- [ ] Step 3: run full and sample builds; record counts and sizes in the README (sizes under 3 MB each, else simplify more).
- [ ] Step 4: commit.

### Task 5: Romanized province names for non-Latin states

**Files:**
- Modify: `web/scripts/provinces/curated.mjs` (split into files by region if > 400 lines, like `web/scripts/cities/curated/`)
- Test: `web/test/unit/provinces.test.js`

- [ ] Step 1: list from the Task 4 build every province whose controller's languages have no accepted Latin label (the build prints them).
- [ ] Step 2: write romanized local names (the same romanization conventions as the city table: e.g. Arabic "Al-Qahira", Hebrew "Yerushalayim", Persian "Tehran", Thai "Krung Thep Maha Nakhon" → as the city table; check consistency with `web/scripts/cities/curated/*` for provinces named after their capital).
- [ ] Step 3: test: every listed province has a curated name; all pass the plain-letter rule; a province named after its capital city agrees with the city's curated name (check by QID pairs from P36 where present).
- [ ] Step 4: rebuild data (full + sample); commit.

### Task 6: Provinces and hover texts on the map

**Files:**
- Modify: `web/src/era-styles/today.js` (province source/layers), `web/src/main.js` (load provinces like cities; hover on name layers), a new `web/src/provinces.js` (like `cities.js`: `provincesFor(list, year)`, `parseProvinces`), `web/scripts/cities/build.mjs` (add `en` to each city: English label without generic words) + rebuild cities.json (full + sample)
- Test: `web/test/unit/provinces-web.test.js`, `web/test/e2e/era.spec.js`

**Interfaces:**
- Province layers (today style only): `province-lines` (thin, dashed or faint, darker than the fill, from z3), `province-names` (italic serif, size by `area`, between city and country sizes; from z4 for large, z5 for small), source `provinces` (labels) and `province-lines`.
- Hover: on `country-names`, `province-names`, `city-labels`: `Local (English)` via `countryHoverText`, the province `en`, the city `en`. Marker hover keeps priority (if a marker is under the pointer, show the marker hover).
- If `provinces.json` fails to load: no provinces, no message (decoration, like cities).

- [ ] Step 1: failing tests (unit: `provincesFor` picks the name of the year; e2e: today era shows province labels from the sample; hover on a country name shows "Deutschland (Germany)"-style text; marker hover wins).
- [ ] Step 2: implement; rebuild cities.json with `en`.
- [ ] Step 3: run all tests; commit.

### Task 7: Map first, markers second

**Files:**
- Modify: `web/src/items-layer.js` (a reusable look option, e.g. `look.quiet: true` or a `QUIET_LOOK` overlay function), `web/src/era-styles/today.js` (use it), `web/scripts/cities/build.mjs` or a new small script (a QID list of items that are states/former states: P31 within `COUNTRY_CLASSES` of `cityset.mjs` via `createClassTest`), `web/src/cities.js`/`main.js` (label filter excludes those QIDs in the today era)
- Output: `web/public/data/states.json` (QID list; ignored) + sample
- Test: unit for the filter/look; e2e for label minzoom by importance

**Interfaces:**
- Quiet look: circle radius and opacity lower at z < 6 (about 60 % radius, 0.6 opacity at z2, normal from z7); marker labels: from z5 only `i ≥ 30`, from z6 `i ≥ 15`, from z7 all (builder tunes the numbers on screenshots); label text smaller than province names until z7; state/former-state items: no label in the today era (the circle stays).
- Reusable: other eras can opt in later with one property; this plan turns it on only for today.

- [ ] Step 1: failing tests; Step 2: implement; Step 3: screenshots z3/z5/z7 again and tune; Step 4: all tests; commit.

### Task 8: About text, READMEs, screenshots

**Files:** `web/index.html` (About lines), READMEs of the new scripts, `web/README.md` (data build order: borders → cities → provinces → terrain).

- [ ] Step 1: About: "Terrain: Natural Earth II (public domain); relief: Terrain Tiles (Mapzen, AWS Open Data; SRTM, GMTED, ETOPO1 and others)". "Provinces: Natural Earth (public domain), names Wikidata (CC0)." Step 2: final screenshot set for the user (Balkans/Black Sea z3, z5, z7; western Europe z4; Middle East z5) to the scratchpad. Step 3: all tests; commit.

### Task 9: Measure speed

- [ ] Run the scratchpad perf scripts (load, era change into and out of today, drag in today) against a prod build; compare with `report-after.md`; write `report-plan-h.md`. If the today era change or drag got noticeably worse (> 25 %), find the cause and fix it in this task (likely candidates: raster + raster-dem tile count at low zoom, symbol count of province labels).
