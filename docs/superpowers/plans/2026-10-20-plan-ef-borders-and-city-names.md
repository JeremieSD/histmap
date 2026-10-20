# Plans E + F — Early borders (Cliopatria) and era city names — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Borders for every year from the merged Cliopatria + historical-basemaps data, and base-map city labels that show the name the controlling state used, in plain Latin letters.

**Architecture:** Node data scripts under `web/scripts/` make static files (`borders/<year>.geojson` + `index.json`, `cities.json`); the web code keeps the Plan D snapshot store and adds a `cities` GeoJSON source that each era's `city-labels` layer uses.

**Tech Stack:** Node 26, Vitest, Playwright, MapLibre GL JS 6, `polylabel`, `any-ascii`, Wikidata API, Pleiades data dump.

**Spec:** `docs/superpowers/specs/2026-10-20-early-borders-and-city-names-design.md` (read it; section numbers below refer to it). Base: `2026-10-19-era-styles-design.md`.

## Global Constraints

- Years are astronomical in all outputs (0 = 1 BCE). Cliopatria and historical-basemaps use historical years: −N → 1 − N; Cliopatria year 0 → 0.
- Border output format stays: per snapshot FeatureCollection, `k` = `area` (`name`, `ruler`, `c`, optional `qid`) / `line` (`p`) / `label` (`name`, `ruler`, `area`, optional `qid`); `index.json` = `[{ year, file }]` ascending.
- Size budget: each border file ≤ 3 MB raw, all border files ≤ 400 MB; `cities.json` ≤ 3 MB raw.
- Snapshot steps (maximum density): 100 years before −1000; 50 years −1000…0; 25 years 0…1500; 10 years 1500…1800; 5 years 1800…1900; 2 years from 1900.
- City names: plain Latin letters only — ASCII letters, spaces, hyphens, apostrophes. Before 1800 a city with no name from steps 1–3 of spec 4.2 has `name: null` and no label.
- User's example, exact: Istanbul (QID Q406) shows Byzantion (Greek city, until 330 CE minus one year as the builder dates it), Constantinople (330–1452), Kostantiniyye (1453–1929), Istanbul (from 1930).
- City label minimum zoom by rank: 1 → 2, 2 → 3.5, 3 → 5, 4 → 6.5.
- Attributions in "About": "Historical borders also from Cliopatria (Seshat Global History Databank), CC BY 4.0." and "City names: Wikidata (CC0), Pleiades (CC BY 3.0)."
- Downloads go to cache folders outside the repo (`../../histmap-borders-cache`, `../../histmap-cities-cache`), pinned by sha256 in a committed `files.json`; Wikidata API answers are cached on disk there too.
- Only the trimmed samples go into git; full outputs go to `web/public/data/` (ignored).
- Commit messages like the history (`scripts: …`, `web: …`, `docs: …`) with the session's Co-Authored-By line.

## Review Focus

1. **Seams between sources** — where a Cliopatria polity replaces historical-basemaps polygons, no false border lines along the cut and no slivers; test in Task 2 (fixture with a replaced polygon: no line on a cut edge that has the same polity on both sides after merge).
2. **Snapshot flicker** — two adjacent snapshot years in a stable period must give the same polities (no polity drops for one step); test in Task 2 (property test over a fixture timeline).
3. **Renamed city at an era boundary** — the name for the end year, not the start year; e2e in Task 6.
4. **Wikidata API failures/rate limits** — the build resumes from cache and never writes a partial `cities.json`; test in Task 3.
5. **Cities outside any polity** (sea coasts, unclaimed land) — fall to steps 4/5, never crash; test in Task 4.

---

### Task 1: Cliopatria source and parsing

**Files:** Create `web/scripts/borders/cliopatria.mjs`; modify `web/scripts/borders/files.json`, `web/scripts/borders/README.md`; test `web/test/unit/cliopatria.test.js`.

**Interfaces:**
- Produces: `loadCliopatria(path): Promise<Record[]>`; `Record = { name, from, to, qid|null, area, members: string[], memberOf: string|null, composite: boolean, geometry }` (years astronomical, inclusive); `recordsAt(records, year): Record[]` (non-composite records valid in `year`); `rulerOf(record, year, records): string` (the polity name of `memberOf` / the composite that lists it, else its own name).

- [ ] Step 1: tests — BCE conversion (−2000 → −1999, 0 → 0, 1500 → 1500), inclusive ranges, composite detection (names in parentheses or non-empty `Components`), `rulerOf` via `MemberOf` and via a composite's `Components`, `recordsAt` excludes composites.
- [ ] Step 2: run, expect FAIL. Step 3: implement (download the pinned polities-only GeoJSON of the latest Cliopatria release to the cache, sha256 in `files.json`). Step 4: tests PASS. Step 5: commit `scripts: Cliopatria polities as a border source`.

### Task 2: Merge, snapshot years, lines, measurement, full build

**Files:** Create `web/scripts/borders/merge.mjs`; modify `web/scripts/borders/build.mjs`, `lib.mjs` (vertex snapping before `borderLines` if needed), `README.md`, `web/index.html` (About); test `web/test/unit/borders-merge.test.js`; outputs `web/public/sample/borders/*` (rebuilt, same years 1500/1783/1900, same box) and `web/public/data/borders/*` (full, not in git).

**Interfaces:**
- Consumes Task 1.
- Produces: `snapshotYears(hbYears, records, steps): number[]`; `mergeAt(year, hbFeatures, records): Feature[]` (polygons with `name`, `ruler`, `qid|null`, `src: 'clio'|'hb'`); the existing `buildSnapshot` runs on the merged polygons; `area`/`label` features get `qid` when known.

Rules: spec 2.1 merge rule (detail test: ≥ 3 hb units with ≥ 20 % of their area inside AND hb snapshot ≤ 50 years older → hb stays), sliver threshold (start 500 km²), `p = 2` for Cliopatria lines, colours per ruler as now.

- [ ] Step 1: tests — detail test both ways; replacement cuts hb polygons (no hb area under a replacing polity); slivers removed; `snapshotYears` respects the steps and includes hb years; Review Focus 1 and 2 fixtures.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: measurement for the 9 years of spec 2.1 into README (polities and land area per source, before/after); tune thresholds only on evidence, record each change.
- [ ] Step 6: full build; check size budget; rebuild sample; run `npx vitest run` and `npx playwright test`.
- [ ] Step 7: visual check with real data at −1500, −500, 700, 1250, 1650, 1800 (zoom 2–4) — screenshots to the scratchpad; no false lines along cuts, no obvious holes.
- [ ] Step 8: commit `scripts: merged Cliopatria and historical-basemaps borders with yearly snapshots`.

### Task 3: City set and Wikidata cache

**Files:** Create `web/scripts/cities/wikidata.mjs`, `web/scripts/cities/cityset.mjs`, `web/scripts/cities/pleiades.mjs`, `web/scripts/cities/files.json`, `web/scripts/cities/README.md`; test `web/test/unit/cities-set.test.js`.

**Interfaces:**
- Produces: `createWikidata({ cacheDir, fetch, minDelayMs }) → { entities(qids): Promise<Map<qid, Entity>> }` (batches of 50, disk cache, retry with backoff, throws after N failures — never returns partial data silently); `loadCitySet(opts) → City[]` with `City = { id, qid|null, lon, lat, from|null, to|null, rank: 1|2|3|4, pleiades|null }`; `loadPleiades(path) → Map<pleiadesId, { names: [{ name, from, to }] }>` (romanized names with period years).

Decisions: items from `items.parquet` (WSL, read via `hyparquet` or a WSL-side export) or the Earth PMTiles — implementer's choice, record it; class test via Wikidata P31 (city/town/ancient city and subclasses — the implementer lists the QIDs used); target 3,000–6,000 cities; rank from importance quantiles.

- [ ] Step 1: tests — batching and cache reuse (second run makes no requests), failure → throws (Review Focus 4), dedupe by QID and by name + 10 km, rank quantiles, Pleiades period → years.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit `scripts: city set from Wikidata items and Pleiades`.

### Task 4: Name resolution and output

**Files:** Create `web/scripts/cities/names.mjs`, `web/scripts/cities/build.mjs`, `web/scripts/borders/hb-qids.json`; test `web/test/unit/cities-names.test.js`; outputs `web/public/sample/cities.json` (sample box, in git; must include one renamed city — Istanbul is outside the sample box `-12,34,42,62`? It is at 28.98, 41.01: inside) and `web/public/data/cities.json`.

**Interfaces:**
- Consumes Tasks 2–3 and the curated table of Task 5 (`CURATED`, may be empty at first).
- Produces: `plainLetters(s): string` (any-ascii + accent removal + allowed-character filter); `nameFor(city, year, ctx): string|null` (spec 4.2 steps 1–5); `timeline(city, years, ctx): [{ from, to, name }]` (merged ranges); `cities.json` = `[{ id, lon, lat, rank, names }]`; build prints per-era step shares.

- [ ] Step 1: tests — each step of 4.2 with fixtures (table hit; Pleiades for Y ≤ 640; control-based with an accepted and a rejected script; modern name only from 1800; null before 1800); `plainLetters` ("İstanbul" → "Istanbul", "Kraków" → "Krakow", "Москва" → "Moskva", "Κωνσταντινούπολις" → "Konstantinoupolis"); range merging; Review Focus 5 (city in no polygon).
- [ ] Step 2: FAIL. Step 3: implement (script acceptance checked on 20 sample names per script; record which scripts pass). Step 4: PASS.
- [ ] Step 5: full build; report step shares; commit `scripts: era city names from control, Pleiades and Wikidata`.

### Task 5: Curated name table (about 800 cities)

**Files:** Create `web/scripts/cities/curated.mjs`; test `web/test/unit/cities-curated.test.js`.

**Interfaces:** Produces `CURATED: [{ qid, names: [{ from, to, name, by }] }]` (`by` = controlling state).

Priority (spec 4.3): all rank-1 and rank-2 cities, well-known renamed cities, and cities in areas where Task 4 step 3 fails (Islamic world, Persia, India, Japan, Southeast Asia, Africa, pre-Columbian Americas). Use the Task 4 step-share report to choose. Names: the name the controlling state used, in its established Latin-letter form, plain letters.

- [ ] Step 1: tests — valid years, no gaps/overlaps per city, allowed characters only, every QID exists in the city set, the Istanbul timeline exactly as in Global Constraints, and 10 more spot checks (Lviv, Gdansk, Kaliningrad, Tokyo, Mexico City, York, Bratislava, Jakarta, Mumbai, Saint Petersburg).
- [ ] Step 2: FAIL. Step 3: write the table (may be split into region files `curated/<region>.mjs` re-exported by `curated.mjs`). Step 4: PASS; rebuild `cities.json`; the step 1–3 share before 1800 must reach ≥ 60 % (spec 4.2).
- [ ] Step 5: commit `scripts: curated city name timelines`.

### Task 6: Web — cities source and labels

**Files:** Create `web/src/cities.js`; modify `web/src/era-styles/build.js` (`cities` source; `city-labels` uses it in all eras; rank minzoom), `web/src/main.js` (load `cities.json` once via `getJson`; `setData` on settle with `citiesFor(to)`, same generation pattern as drawings), `web/index.html` (About); tests `web/test/unit/cities.test.js`, `web/test/e2e/era.spec.js`.

**Interfaces:** Produces `citiesFor(cities, year): FeatureCollection` (features with `name`, `rank`; null names and non-existing cities left out).

- [ ] Step 1: tests — `citiesFor` picks the range of `year`, drops null; era styles: `city-labels` source is `cities`, no layer uses OpenFreeMap `place` for cities, rank minzoom as in Global Constraints; e2e: Early modern shows city labels from `cities`; a range change from 1400 to 1700 changes Istanbul's label from Constantinople to Kostantiniyye (Review Focus 3); missing `cities.json` → no labels, no message, markers work.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: `npx vitest run`, `npx playwright test` PASS.
- [ ] Step 5: visual check with real data: Istanbul at −600, 500, 1600, 1950; a dense European view at zoom 4 and 6 in Blaeu and Imperial; an Asian view in Mappa — screenshots in the scratchpad; labels readable, not cluttered, drawings keep priority.
- [ ] Step 6: commit `web: era city names on the base map`.

### Task 7: Final check and docs

- [ ] Run all suites; screenshots per era preset with the real data; README updates; base spec / era spec one-line pointers; commit `docs: early borders and city names`.
