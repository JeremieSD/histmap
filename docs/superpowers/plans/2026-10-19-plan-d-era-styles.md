# Plan D — Era map styles, historical borders, drawings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Earth globe (atlas mode) looks like a map made in the era of the slider's end year, with historical borders (dashed = start year, solid = end year), historical names, and hand-coded SVG drawings.

**Architecture:** Pure helpers (`eras.js`, `borders.js`) choose the era and the border snapshots from the slider range. One style builder makes a MapLibre style per era from a small era definition; borders and drawings are GeoJSON sources updated with `setData`; the style changes with `setStyle(…, { diff: true })`. Two Node scripts make the data: border GeoJSON from historical-basemaps, and SDF glyph PBFs made in headless Chromium.

**Tech Stack:** MapLibre GL JS 6, Vite 8, Vitest 5, Playwright 1.63, Node 26 (Windows), `polylabel`, `pbf`, `@mapbox/tiny-sdf`.

**Spec:** `docs/superpowers/specs/2026-10-19-era-styles-design.md` (read it first; section numbers below refer to it).

## Global Constraints

- Only the `atlas` Earth mode changes. `none`, external style URLs, and other globes keep their current behaviour; all current unit and e2e tests stay green.
- Years are astronomical everywhere in code (0 = 1 BCE). historical-basemaps uses historical years (`-1` = 1 BC) → astronomical = `y < 0 ? y + 1 : y`.
- Era by **end year**: ≤ 499 `ptolemaic`; 500–1499 `mappa`; 1500–1799 `blaeu`; 1800–1899 `imperial`; 1900–1999 `pictorial`; ≥ 2000 `today`.
- `snapshotFor(year)` = latest snapshot ≤ year; before the first → the first.
- Border source pinned: aourednik/historical-basemaps commit `da7a4b735ecef70aebdc9c73e409d8a2500d50f3`. Derived files are GPL-3.0; attribution text: "Historical borders: historical-basemaps by A. Ourednik and contributors, GPL-3.0".
- Style and border changes wait for the slider to stop for 250 ms. Marker filters change at once (as now).
- Layer order (bottom → top): background → sea → fills → rivers → borders-start → borders-end → country-names → city-labels → drawings → markers → selection ring → marker labels. (Task 7 ruling: drawings above the names so they are placed first; names use text-variable-anchor.)
- Light eras: marker stroke = era ink, 1.5 px; ink vs land and ink vs sea contrast ≥ 3:1.
- Glyphs live in `web/public/fonts/{fontstack}/{range}.pbf` (in git), ranges `0-255` and `256-511`; era styles use them for every label, including `Noto Sans Italic`.
- Modern OpenFreeMap country borders and country labels are not in era styles; modern city labels show from zoom 6 only.
- Drawings are hand-written SVG strings in code; each era has its own set; no icon fonts or icon libraries.
- Error copy, exact: "Historical borders are not available now."
- Speak in the commit messages like the existing history (short imperative, `web:` / `scripts:` prefixes), and end each with the `Co-Authored-By` line the session gives.

## Review Focus

1. **Fast slider drags across eras** — a later range must win; a slow border fetch for an old range must not overwrite newer data (generation counter). Test in Task 5.
2. **Globe change during an era change** — going to the Moon and back must give the correct era style, not an Earth era layer on the Moon. Test in Task 5.
3. **Ranges before the first snapshot or BCE-only ranges** (for example 2999 BCE–2500 BCE) — borders must still show (first snapshot), the era must be `ptolemaic`. Test in Task 1.
4. **Border files missing (production before upload)** — message shows once, markers and the era style still work, no console error loop. Test in Task 5.
5. **Clicks on drawings or names** — must not open the panel or the wheel; a marker on top of a drawing must still be clickable. Test in Task 6.

---

## File structure

| File | Responsibility |
|---|---|
| `web/src/eras.js` | Era list, `eraFor(year)` |
| `web/src/borders.js` | `snapshotFor`, `bordersFor`, `createBorderStore` (fetch + cache) |
| `web/src/era-styles/build.js` | `buildEraStyle(def, ctx)` — common style skeleton and layer order |
| `web/src/era-styles/<era>.js` | Six era definitions (palette, fonts, line looks, extra layers) |
| `web/src/drawings/placements.js` | `PLACEMENTS`, `SUBJECT_YEARS` |
| `web/src/drawings/<era>.js` | Motif SVG strings per era, keyed by subject |
| `web/src/drawings/index.js` | `placementsFor`, `preloadEraImages`, `addEraImage` |
| `web/src/items-layer.js` | `withItems(..., look)` — marker look per era |
| `web/src/main.js`, `web/src/basemap.js`, `web/src/ui.js`, `web/src/style.css`, `web/index.html` | Wiring, frame, cartouche, About text |
| `web/scripts/borders/` | Border data script + its lib and tests |
| `web/scripts/glyphs/` | Glyph PBF generator |
| `web/public/sample/borders/` | 3 trimmed snapshots + `index.json` + `LICENSE-borders.txt` (in git) |
| `web/public/fonts/` | Glyph PBFs (in git) |

The scripts live under `web/` (not top-level `scripts/`) so they use the web `node_modules` and Vitest (deviation from spec 4.3 path, allowed by spec 6).

---

### Task 1: Era and snapshot helpers

**Files:**
- Create: `web/src/eras.js`, `web/src/borders.js`
- Test: `web/test/unit/eras.test.js`, `web/test/unit/borders.test.js`

**Interfaces:**
- Produces:
  - `ERAS: Array<{ id, until: number|null, title: string }>` in order; titles: `ptolemaic` "Orbis Terrarum", `mappa` "Mappa Mundi", `blaeu` "Nova Totius Terrarum Orbis Tabula", `imperial` "Atlas of the World", `pictorial` "The World Today" (era-appropriate pictorial title, builder may change), `today` "" (no cartouche).
  - `eraFor(year: number): string`
  - `snapshotFor(years: number[], year: number): number` (`years` sorted ascending, astronomical)
  - `bordersFor(years: number[], from: number, to: number): { start: number|null, end: number }` — `start` is `null` when it equals `end`.
  - `createBorderStore(fetchJson: (path) => Promise<any>, base: string, cacheSize = 6): { years(): Promise<number[]>, load(year): Promise<FeatureCollection> }` — reads `${base}borders/index.json` (`[{ year, file }]`), loads `${base}borders/${file}`, keeps the last `cacheSize` files (LRU), shares one in-flight promise per file.

- [ ] **Step 1: Write the failing tests**

```js
// eras.test.js
expect([-2999, 499, 500, 1499, 1500, 1799, 1800, 1899, 1900, 1999, 2000, 2026].map(eraFor))
  .toEqual(['ptolemaic','ptolemaic','mappa','mappa','blaeu','blaeu','imperial','imperial','pictorial','pictorial','today','today']);
expect(ERAS.map((e) => e.id)).toEqual(['ptolemaic','mappa','blaeu','imperial','pictorial','today']);
// every era preset's `to` maps to the era named for it (antiquity→ptolemaic … today→today, all→today)

// borders.test.js
const Y = [-2999, -499, 1500, 1650, 1783, 2010];
expect(snapshotFor(Y, -5000)).toBe(-2999);   // before first
expect(snapshotFor(Y, 1650)).toBe(1650);     // exact
expect(snapshotFor(Y, 1700)).toBe(1650);     // between
expect(snapshotFor(Y, 2026)).toBe(2010);     // after last
expect(bordersFor(Y, 1650, 1790)).toEqual({ start: 1650, end: 1783 });
expect(bordersFor(Y, 1660, 1700)).toEqual({ start: null, end: 1650 });
expect(bordersFor(Y, -2999, -2500)).toEqual({ start: null, end: -2999 });
// store: two load(1650) calls → one fetch; 7 different years with cacheSize 6 → the first is fetched again
// store: a rejected fetch is not cached (next load fetches again)
```

- [ ] **Step 2: Run** `npx vitest run test/unit/eras.test.js test/unit/borders.test.js` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `eras.js` and `borders.js` with the signatures above (binary search not needed; the list has 54 entries).
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npx vitest run` — all green.
- [ ] **Step 5: Commit** `web: era and border snapshot helpers`

---

### Task 2: Border data script and sample borders

**Files:**
- Create: `web/scripts/borders/lib.mjs`, `web/scripts/borders/build.mjs`, `web/scripts/borders/files.json`, `web/scripts/borders/README.md`
- Create (output, in git): `web/public/sample/borders/{index.json,1500.geojson,1783.geojson,1900.geojson,LICENSE-borders.txt,SOURCE.txt}`
- Test: `web/test/unit/borders-script.test.js`
- Modify: `web/package.json` (add dev dependency `polylabel`; script `"borders": "node scripts/borders/build.mjs"`)

**Interfaces:**
- Produces (lib.mjs):
  - `yearFromFile(name: string): number` — `world_bc1000.geojson` → −999; `world_1500.geojson` → 1500; `world_bc1.geojson` → 0.
  - `sharedLines(features): Feature<LineString>[]` — border lines = ring segments that occur in **two or more** polygons (compare segments with coordinates rounded to 4 decimals, direction-independent), merged into LineStrings; each line has `p` = the **lower** `BORDERPRECISION` of the polygons that share it (missing → 1). Coast segments (in one polygon only) are dropped.
  - `labelPoints(features): Feature<Point>[]` — one per `NAME` (largest polygon by area, `polylabel` precision 0.5), props `{ k:'label', name, ruler, area }` (area km², spherical approximation is fine).
  - `colourIndexes(features, k = 7): Map<ruler, number>` — greedy, rulers sorted by total area descending; two rulers that share a segment get different indexes when possible; deterministic.
  - `buildSnapshot(geojson): FeatureCollection` — features with `k` = `area` (`{ name, ruler, c }`), `line` (`{ p }`), `label`.
- CLI: `node scripts/borders/build.mjs --out <dir> [--bbox w,s,e,n] [--years 1500,1783,1900] [--cache <dir>]` downloads the pinned files from `https://raw.githubusercontent.com/aourednik/historical-basemaps/<commit>/geojson/<file>` into the cache (skip if present and the sha256 matches `files.json`), writes `<out>/borders/<year>.geojson`, `<out>/borders/index.json` (`[{ year, file }]`, ascending, astronomical years), `LICENSE-borders.txt` (GPL-3.0 text, downloaded from the same commit's `LICENSE`), `SOURCE.txt` (repo URL, commit, attribution text from Global Constraints). `--bbox` clips features to the box (keep features whose bbox intersects; it is only for the sample). `files.json` is made once by the implementer from the download (`{ file: sha256 }` for the 54 world files; `places.geojson` is not used).

- [ ] **Step 1: Write the failing tests** for `yearFromFile` (three cases above), `sharedLines` (fixture: two squares that share one edge + one lone square → exactly one line, the shared edge, `p` = min precision), `labelPoints` (point lies inside its polygon; two polygons with the same `NAME` → one label at the larger), `colourIndexes` (3 squares in a row: A–B and B–C touch → `c(A) ≠ c(B)`, `c(B) ≠ c(C)`; same input twice → same result).
- [ ] **Step 2: Run** `npx vitest run test/unit/borders-script.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** `lib.mjs` and `build.mjs`.
- [ ] **Step 4: Run** the tests — Expected: PASS.
- [ ] **Step 5: Make the sample:** `node scripts/borders/build.mjs --out public/sample --years 1500,1783,1900 --bbox -12,34,42,62 --cache ../../histmap-borders-cache` (cache outside the repo). Check: each sample file < 400 KB; `index.json` has 3 entries.
- [ ] **Step 6: Make the full set (not in git):** `node scripts/borders/build.mjs --out public/data --cache ../../histmap-borders-cache`. Check: `public/data/borders/index.json` has 54 entries; open 1783 in a quick script and check that "France" (or the snapshot's name for it) has a label and that a line count > 500.
- [ ] **Step 7: Commit** script, tests, `files.json`, sample output: `scripts: historical border data from historical-basemaps (GPL-3.0)`

---

### Task 3: Glyph PBFs

**Files:**
- Create: `web/scripts/glyphs/build.mjs`, `web/scripts/glyphs/fonts.json`, `web/scripts/glyphs/glyph.html` (page used in Chromium)
- Create (output, in git): `web/public/fonts/<Fontstack>/{0-255,256-511}.pbf`, `web/public/fonts/OFL.txt`
- Test: `web/test/unit/glyphs.test.js`
- Modify: `web/package.json` (dev deps `pbf`, `@mapbox/tiny-sdf`; script `"glyphs"`)

**Interfaces:**
- Produces fontstack names (exact, used by Task 4): `EB Garamond Regular`, `EB Garamond Italic`, `Cormorant Garamond SemiBold`, `Cinzel Regular`, `UnifrakturMaguntia Regular`, `Oswald SemiBold`, `Noto Sans Italic`.
- `fonts.json`: `{ fontstack: { url, sha256 } }` — TTF files from the google/fonts GitHub repo at a pinned commit (the implementer pins it), Noto Sans Italic from the same repo (`ofl/notosans/NotoSans-Italic[wdth,wght].ttf` is variable — use it at the default instance, or pin a static `NotoSans-Italic.ttf` from notofonts; implementer's choice, record it).

Approach (decided): Node starts Playwright Chromium, opens `glyph.html`, loads each TTF as a `FontFace`, renders each code point with `TinySDF({ fontSize: 24, buffer: 3, radius: 8, cutoff: 0.25, fontFamily })`, returns `{ id, bitmap, width, height, left, top, advance }`; Node writes the PBF with `pbf` using the MapLibre glyphs schema (`glyphs { stacks { name, range, glyphs { id, bitmap, width, height, left, top, advance } } }`, field numbers 1/1,2,3/1..7). Skip code points the font does not have (check with `opentype`-free test: compare `measureText` of the char with the fallback font's `.notdef` — or simpler: keep only Latin-1 + Latin Extended-A code points, all present in these fonts). The `top` value must follow MapLibre's convention: compare with OpenFreeMap.

- [ ] **Step 1: Write the failing test** `glyphs.test.js`: decode `public/fonts/Noto Sans Italic/0-255.pbf` and a reference copy of OpenFreeMap's `Noto Sans Italic/0-255.pbf` (download once into `web/test/fixtures/ofm-noto-sans-italic-0-255.pbf`, in git, ODbL/OFL fonts — OFL). For `A`, `g`, `T`, `é`: `advance` equal ±1, `left` ±1, `top` ±2, `width`/`height` ±2. Also: every fontstack in the list has both range files, and each has ≥ 180 glyphs in `0-255`.
- [ ] **Step 2: Run** `npx vitest run test/unit/glyphs.test.js` — Expected: FAIL (files missing).
- [ ] **Step 3: Implement** `build.mjs` and `glyph.html`; run `npm run glyphs`.
- [ ] **Step 4: Run** the test — Expected: PASS. If `top` is off by a constant, fix it in the generator (not in the test).
- [ ] **Step 5: Commit** `scripts: self-hosted SDF glyphs for the era styles`

---

### Task 4: Era style builder, six era definitions (no drawings yet), marker look

**Files:**
- Create: `web/src/era-styles/build.js`, `web/src/era-styles/{ptolemaic,mappa,blaeu,imperial,pictorial,today}.js`, `web/src/era-styles/index.js`
- Modify: `web/src/items-layer.js` (`withItems(style, url, groups, filter, look = DARK_LOOK)`), `web/src/earth-style.js` (keep `atlasEarthStyle()` for compatibility; `today` reuses its colours)
- Test: `web/test/unit/era-styles.test.js`, extend `web/test/unit/palette.test.js`

**Interfaces:**
- Consumes: `ERAS`, `eraFor` (Task 1); fontstack names (Task 3).
- Produces:
  - Era definition shape (each `<era>.js` default export):
    `{ id, palette: { land, sea, ink, coast, river, border, label, labelHalo, fills: string[7] | null }, fonts: { names: string, cities: string }, nameCase: 'upper'|'none', namesStyle?: 'ribbon', seaPattern: string|null, borderWidth: number, extraLayers?: (ctx) => layer[], extraSources?: (ctx) => sources, look: { stroke, strokeWidth, label, halo } }`
  - `buildEraStyle(def, { glyphs: string }) → style` with sources `openmaptiles` (same URL as `earth-style.js`), `borders-start`, `borders-end`, `drawings` (all GeoJSON, empty FeatureCollection) and layer ids exactly: `background`, `sea`, `fills`, `rivers`, `borders-start`, `borders-end`, `drawings`, `country-names`, `city-labels` (+ `extraLayers` inserted just above `rivers` unless a layer sets `ctx.above`). `fills` only when `palette.fills`; colour by `['at', ['get','c'], ['literal', fills]]`, opacity 0.35 (Blaeu uses a line-based inner wash instead: `line-offset` ‑3 px, width 6 px, opacity 0.5, on `borders-end` areas — implementer's call inside Blaeu's `extraLayers`). `borders-start`: `line-dasharray [3, 2]`; `borders-end`: solid, width `borderWidth + 0.5`; both: `p == 1` → opacity 0.45 and width ×0.7. `country-names`: from features `k == 'label'`, size by `area` (interpolate 10→18 px), `text-font [fonts.names]`. `city-labels`: OpenFreeMap `place` class `city`, `minzoom 6`.
  - `eraStyleFor(year, ctx) → style` in `index.js`; `ERA_DEFS` map.
  - `DARK_LOOK` (today's values: `TOKENS.space`, 0.8, `TOKENS.parchment`, `TOKENS.space`).
- Character per era: spec Section 2 table. `today`: current Celestial atlas tokens, `fills: null`, gilt borders.

- [ ] **Step 1: Write the failing tests** (`era-styles.test.js`): for each era, `validateStyleMin(buildEraStyle(def, { glyphs: 'http://x/fonts/{fontstack}/{range}.pbf' }))` is `[]`; layer ids contain the nine ids in the order of Global Constraints; no layer uses `source-layer: 'boundary'` and no layer filters `class == 'country'`; every `text-font` used is in the fontstack list of Task 3; `withItems(eraStyle, …, def.look)` keeps markers above `country-names` and `city-labels`; `withItems` default look equals today's values (the existing `marker look` test stays as is). Palette test: for each era with a light land, `contrast(look.stroke, palette.land) ≥ 3` and `contrast(look.stroke, palette.sea) ≥ 3`, `look.strokeWidth === 1.5`.
- [ ] **Step 2: Run** `npx vitest run test/unit/era-styles.test.js test/unit/palette.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** builder, six definitions, `withItems` look parameter.
- [ ] **Step 4: Run** all unit tests — Expected: PASS.
- [ ] **Step 5: Commit** `web: era style builder and six era palettes`

---

### Task 5: Wiring — era switch, border sources, frame and cartouche, e2e

**Files:**
- Modify: `web/src/basemap.js` (`baseStyle` for `kind: 'atlas'` → `eraStyleFor(endYear, ctx)`; signature gets `options = { endYear }`), `web/src/main.js`, `web/src/ui.js` (`setEra(def)` sets `document.body.dataset.era` and the cartouche text), `web/index.html` (`<div id="cartouche" aria-hidden="true"></div>`; About text gets the border attribution and "Map fonts: SIL Open Font Licence"), `web/src/style.css` (frame per `body[data-era]`: `#map` gets an 8–12 px `border-image` per era — simple placeholders now, final art in Tasks 7–12; cartouche hidden below 700 px; `today` no frame)
- Modify: `web/playwright.config.js` — second web server: `npm run build -- --outDir dist-atlas && npx vite preview --outDir dist-atlas --port 4174 --strictPort` with `VITE_EARTH_STYLE: 'atlas'`; a second project `atlas-eras` with `baseURL http://localhost:4174` and `testMatch: /era\.spec\.js/`; the first project ignores `era.spec.js`. Add `web/dist-atlas/` to `.gitignore`.
- Test: `web/test/e2e/era.spec.js`

**Interfaces:**
- Consumes: Tasks 1, 4.
- Produces in `main.js`: `debug.era` (current era id) and `debug.borders` (`{ start, end }` snapshot years) on `window.histmap`, used by e2e tests.

Behaviour (decided):
- On load and after each settled range change (`trailing(fn, 250)` from `schedule.js`): `era = eraFor(to)`. If Earth and atlas mode and `era !== debug.era` → build the style (with items, current filter, era look) and `map.setStyle(style, { diff: true })`; then (and also when only snapshots change) `setData` on `borders-start` / `borders-end` from `createBorderStore(getJson, DATA_BASE)`. `borders-end` gets all three kinds; `borders-start` gets only `k == 'line'` features (filter in JS before `setData`). A generation counter drops stale results (Review Focus 1). After `setStyle`, wait for `styledata` before `setData` (sources are re-created by the diff only if they changed; set data in any case).
- `showGlobe` for Earth builds the era style for `state.to`; non-Earth globes unchanged; an era change while another globe is shown does nothing except remember the era (Review Focus 2).
- Border load failure → `showMessage('Historical borders are not available now.')` once per page load; the style still applies; retries at the next snapshot change.

- [ ] **Step 1: Write the failing e2e tests** (`era.spec.js`, sample data, OpenFreeMap blocked, Wikipedia mocked as in `atlas.spec.js`):
  - For each era preset button: click → `window.histmap.era` becomes the expected id within 2 s; `document.body.dataset.era` matches; `map.getStyle().layers` contains `country-names`.
  - `#y=1600,1790` hash (format of `hash.js`) → `debug.borders` equals `{ start: 1500, end: 1783 }` with the sample index; `map.querySourceFeatures('borders-end')` is non-empty after idle.
  - Fast drag: set range to 1900–1950, then within 50 ms to 1600–1700 → after 1 s `debug.era === 'blaeu'` and `debug.borders.end === 1500`.
  - Moon round trip: preset 19th c., change globe to Moon, preset 20th c., back to Earth → `debug.era === 'pictorial'` and the Moon showed no `borders-end` source.
  - Border files 404 (`page.route('**/borders/**', r => r.fulfill({ status: 404 }))`) → `#message` shows the exact error copy; a marker click still opens the panel.
  - Marker click opens the panel in the `blaeu` era (light style).
- [ ] **Step 2: Run** `npx playwright test --project atlas-eras` — Expected: FAIL.
- [ ] **Step 3: Implement** the wiring, UI, CSS placeholders, config.
- [ ] **Step 4: Run** `npx playwright test` (both projects) and `npx vitest run` — Expected: all PASS.
- [ ] **Step 5: Commit** `web: era styles follow the time range; historical borders and names`

---

### Task 6: Drawing system (with a starter set)

**Files:**
- Create: `web/src/drawings/placements.js`, `web/src/drawings/index.js`, `web/src/drawings/{ptolemaic,mappa,blaeu,imperial,pictorial,today}.js` (each starts with 2 subjects so the pipeline is testable; Tasks 7–12 fill them)
- Modify: `web/src/era-styles/build.js` (`drawings` layer: `icon-image ['get','icon']`, `icon-size` by zoom × `scale`, `icon-allow-overlap false`, `symbol-sort-key ['get','rank']`, rank filters by zoom: rank 1 ≥ 0, rank 2 ≥ 2, rank 3 ≥ 4), `web/src/main.js` (preload images before `setStyle`; `styleimagemissing` adds from the cache; `setData` on `drawings` with `placementsFor(era, to)`)
- Test: `web/test/unit/drawings.test.js`, add to `web/test/e2e/era.spec.js`

**Interfaces:**
- Produces:
  - `PLACEMENTS: Array<{ subject: string, lon, lat, from, to, rank: 1|2|3, scale?: number }>`
  - `SUBJECT_YEARS: { [subject]: { from?: number, to?: number } }` — at least: `plane {from:1903}`, `steamship {from:1807}`, `railway {from:1825}`, `factory {from:1760}`, `oil_derrick {from:1859}`, `galleon {from:1530, to:1750}`, `cog {from:1000, to:1500}`, `trireme {to:400}`, `car {from:1886}`, `skyscraper {from:1885}`.
  - `MOTIFS: { [era]: { [subject]: svgString } }` (from the six files); each SVG has a `viewBox` of `0 0 64 64` or `0 0 128 128`.
  - `placementsFor(era: string, year: number): FeatureCollection` — placements with `from ≤ year ≤ to` **and** a motif for `era`; props `{ icon: `${era}:${subject}`, rank, scale }`.
  - `preloadEraImages(era, pixelRatio): Promise<void>` (rasterises with `Image` + `canvas`, caches `ImageData` per id), `addEraImage(map, id): boolean` (sync, from cache).
- Drawings are never in `queryRenderedFeatures` for clicks (the click handler already queries only `CIRCLE_LAYER`; keep it so).

- [ ] **Step 1: Write the failing tests**: `drawings.test.js` — every placement: `-180 ≤ lon ≤ 180`, `-85 ≤ lat ≤ 85`, `from ≤ to`, subject has a motif in ≥ 1 era, and `[from, to]` is inside `SUBJECT_YEARS[subject]` when listed; every motif string parses with `DOMParser` (`image/svg+xml`, no `parsererror`) and has an allowed `viewBox`; `placementsFor('pictorial', 1940)` contains no subject whose motif is missing in `pictorial`; `placementsFor('mappa', 1300)` contains no `plane`. E2E: in `pictorial` era, `drawings` source has features and a click on a drawing-only spot (`map.project` of a placement with no marker nearby in the sample) does not open `#info` or `#wheel`.
- [ ] **Step 2: Run** unit + e2e — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** `npx vitest run && npx playwright test` — Expected: PASS.
- [ ] **Step 5: Commit** `web: drawing system for era maps`

---

### Tasks 7–12: One era each — art, placements, sea, frame, cartouche

One task per era, in this order: **7 Blaeu**, **8 Pictorial**, **9 Mappa mundi**, **10 Ptolemaic**, **11 Imperial atlas**, **12 Today** (the two user samples first).

**Files (per era `<era>`):** `web/src/drawings/<era>.js`, `web/src/drawings/placements.js` (add rows), `web/src/era-styles/<era>.js` (tune), `web/src/style.css` (frame `border-image` SVG and cartouche look for `body[data-era=<era>]`).

**Requirements per task:**
- Motifs: 15–25 subjects in the era's manner (spec 5.2). Sea set pieces where the era uses them (wind heads, sea monsters, compass roses with 16 rhumb lines as an `extraLayers` GeoJSON line layer for Blaeu, ships of the period).
- Placements: enough that each inhabited continent has drawings at zoom 2 (about 60–80 per era; total about 400). Subjects must fit the era and the place (spec 5.1, anti-goals 1.4).
- Sea pattern (`seaPattern` image id registered through the drawing image cache; plain colour below zoom 2 if the pattern looks bad on the globe).
- Frame: `border-image` SVG data URI, 8–12 px (Pictorial: red/white/blue chevrons like the sample; Blaeu: double rule with a thin colour band; Mappa mundi: red and gold; Ptolemaic: brown single rule; Imperial: thin black double rule; Today: none). The frame must not cover the controls (check at 1280×800 and 390×844).
- Cartouche: the era title in the era name font; hidden below 700 px.

- [ ] **Step 1:** Add the motifs and placements; run `npx vitest run test/unit/drawings.test.js` — Expected: PASS (the rules test catches anachronisms).
- [ ] **Step 2:** Visual check with the real data (`VITE_DATA_BASE=./data/ VITE_BASEMAP_BASE=./data/basemaps/ npx vite`): Playwright screenshots of the era at zoom 1.5 (over Europe/Africa and over Asia/Pacific), zoom 3 and zoom 5, saved to the scratchpad. Look at them (Read tool) and check: the era is recognisable, markers are clearly visible above drawings and names, no clutter at zoom 1.5, no drawing in the wrong time or place, frame does not cover controls. Fix and repeat until all pass.
- [ ] **Step 3:** Add one screenshot per era to `test/e2e/screens.spec.js`'s pattern if that file stores review shots; otherwise skip.
- [ ] **Step 4:** Run `npx vitest run && npx playwright test` — Expected: PASS.
- [ ] **Step 5: Commit** `web: <Era> map art`

---

### Task 13: Final check and notes

- [ ] **Step 1:** Run the full test suites: `npx vitest run`, `npx playwright test`. Expected: all PASS.
- [ ] **Step 2:** With the real data, take one screenshot per era preset plus the "All" preset; check the dashed/solid border rule on range 1650–1790 over Europe (dashed lines visible where borders changed, solid elsewhere).
- [ ] **Step 3:** Update the base spec section 7 with one line pointing to the era-styles spec, and update `README`/About if needed.
- [ ] **Step 4: Commit** `docs: era styles in the base spec`
