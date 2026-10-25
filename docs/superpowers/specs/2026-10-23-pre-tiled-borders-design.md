# Pre-tiled borders (speed) — design

Date: 2026-10-23. Status: approved by the user ("approve go ahead"); written by Claude; builder check done (three questions, all settled as Claude's calls below). The user delegated the histmap decisions ("continue without my explicit permission"). This plan comes from rulings 20 and 21 of Plan I: Plan I shipped without pre-tiling, and the speed fix is the next plan, before Plan J (provinces).

## 1. Intent

The approved design of Plan I (docs/superpowers/specs/2026-10-22-historical-strategy-map-design.md, sections 4 and 5a) sets a speed budget: an era change and a drag must stay in the range of the today era after Plan H. If an era is more than 25 % over that budget, pre-tiled areas are in scope. The Plan I speed check (Task 10) measured these results:

| era change in (localhost, CPU 1x, first / revisit) | ms |
|---|---|
| today | 166 / 177 |
| Mappa mundi (Middle Ages button, snapshot 1497) | 347 / 277 (+109 % / +56 %) |
| Blaeu (snapshot 1799) | 275 / 233 (+66 % / +31 %) |
| Imperial (snapshot 1898) | 225 / 214 |
| CPU 4x, Mappa | 1089 / 738 (today 445 / 419) |

Causes (Task 10 profile):
1. MapLibre's worker cuts the GeoJSON into tiles (geojson-vt) each time `setData` is called. For 1497 this is 114–121 ms (today 47), and making the visible tiles takes 213–257 ms (today 118–129). The 1497 snapshot is the biggest in the data: lines 2.1 MB / 8,132 features and areas 2.65 MB / 1,752 features.
2. The main thread parses the two JSON files and sends 4.8 MB of GeoJSON to the worker: a 311–335 ms task at CPU 4x.
3. A revisit is slow too, because `setData` starts the tiling again even when the file is in the cache.

Moving only the parse into the worker (a URL in `setData`) removes cause 2 but not causes 1 and 3. Thus the fix is **pre-tiled borders**: at build time, each snapshot becomes a vector-tile archive (PMTiles, the format the terrain already uses). The app shows a snapshot by pointing its border sources at that archive. The worker then decodes only the visible tiles and does no tiling at run time.

## 2. Goals

1. Era change into every era, and a year change inside an era, within 25 % of the **fixed Plan H/I today numbers** (era change into today 166 / 177 ms at CPU 1x, 445 / 419 ms at 4x; NET20 185 / 178 ms), first visit and revisit, measured with the Plan H/I perf scripts. The today era will probably get faster too; its new numbers are reported but do not move the budget (Claude's call). A year change inside an era: the Plan I baseline is 150 ms (Early modern 1600 -> 1650, `era-h.mjs`); it must not get slower than that.
2. Drag stays as smooth as now (Task 10: 120 fps at 1x in all eras); the content after a drag release does not get slower.
3. Cold load stays within budget (NET20 about 1.5 s; Task 10 maximum 1569 ms) and should improve, because only the visible tiles download.
4. The map looks the same as before in every era: the same lines, dashed start lines, names, fills, colours, bands, washes and sea cover. The Plan I screenshot set (5 eras × 5 views) is the reference.
5. The today era is in the same system (one way to show borders, not two). Its look does not change; the today guard fixture changes only in the documented source lines (section 5).

## 3. Non-goals

- No change to the border data (the GeoJSON snapshots, their merge or their names). The GeoJSON files stay the build input of the cities, provinces and states steps, and of the colour scripts.
- No new colours or styles. Plan I's colour rules (identity, peoples, sea rule, per-era tone) stay as they are.
- No fix of the shader-compile part of the cold load (Task 10 cause 3; tiles do not change it).
- No fix of the deferred visual items of Plan I (Kazakh cyan, lakes under the fills, and so on).

## 4. Anti-goals

- Visible tile seams, lost small islands or lost names at low zoom: the tiles must not simplify or drop what the GeoJSON showed at the same zoom.
- A name shown two times (a label point copied into two tiles and drawn twice), or a name lost at a tile edge.
- Colours that differ from Plan I's colours for the same feature, era and year.
- A data size that is much bigger than needed. Budget: all archives at most 1.5 GB (Claude's call, changed during planning: a measurement with MapLibre's own tiler at the same detail gave 273 MB of lines and 1,054 MB of areas; the areas at zoom 6 would be 403 MB, but coarser fill edges at zoom 7–8 break the first anti-goal above. The user said no upload for now, and the R2 free tier is 10 GB).
- Never put the user's email into code, headers or files.

## 5. Decided parts of the how (Claude's calls)

- **Format:** one PMTiles archive per snapshot year, with source layers `lines` (the line and label features of `*.lines.json`) and `areas` (`*.areas.json`). The index (`index.json`) gives the archive for each year. The `pmtiles://` protocol is already registered for the terrain (`src/era-styles/terrain.js`).
- **Zoom:** the GeoJSON sources use `maxzoom: 8`; the archives are made for zoom 0–8 and overzoom above 8, so the detail at each zoom is the same as now.
- **Colours without run-time painting:** `paintAreas` cannot add properties to tiles. At build time each area feature with an identity gets `ic`: its identity colour (the hex string `identityOf` gives). Peoples get no `ic`. Each older era reads its colours with a `match` on `ic` over the identity palette (every colour `identityOf` can give, enumerated from the code): `['match', ['get', 'ic'], '#hex1', toned1, ...]` for the fill, the band and the opacity. The toned values are made once when the style is made, with the same `def.tone`, `mixHex` and `def.areaOpacity` as `paintAreas` now. Thus the colour for a feature, era and year is the same as now. (Claude's call during planning: a hex key in place of the integer index `ci` first written here, so that tiles never point at a wrong palette entry; an unknown key gets no fill.)
- **The palette is data:** `ic` comes from `identity.js` at tiling time. A change to the identity table or the repairs needs a re-tile. Each areas archive stores the palette hash in its metadata; a unit test compares the sample archives with the code, and the app writes a console warning when an archive's hash differs.
- **The today era keeps its own colour rule** (Claude's call): its fills match on `name` against `countries.js` (`countryColourExpr`, `fillOpacityExpr`), fill all areas including peoples, and use no `ic`. A `match` on `name` works on vector tiles unchanged. The palette and its hash are only for the five older eras.
- **The today guard fixture** is the today style. Only its border source definitions change (from `geojson` to `vector` with the archive); its paint does not. This is a documented change. Everything else in the fixture stays byte-identical, and the today screenshots must match the Plan I set.
- **Failure paths stay:** an archive that does not load gives the same border message and empty borders as a GeoJSON file that does not load now (spec 4.5 of the first design).
- **Published data** (Claude's call): the app reads only the archives and `index.json`. The GeoJSON border files stay in the builder output as build input, but the app no longer loads them, and a later deploy uploads only the archives (no upload exists yet; the user said no Cloudflare upload for now). The 1.5 GB budget is for the archives alone.
- **The sample data** (`public/sample/borders`, 1500, 1783, 1900) gets archives too, so the e2e tests use the tiled path.

## 6. Left to the builder

- The tiling tool and its settings (tippecanoe in WSL, or a Node step with geojson-vt + vt-pbf + a PMTiles writer), provided that section 4 holds: no simplification beyond what geojson-vt does now at `maxzoom` 8 (tolerance 3 at 4096 extent, buffer 64), no feature dropping, label points not copied.
  (2026-10-25: the tile buffer is now 16 px, not 128 px; the tolerance is the same. See `web/scripts/borders/README.md` and `docs/perf/2026-10-25-workers-buffer.md`.)
- How the app changes the archive of a source (a new source per year, `setUrl`, or `setTiles` with the `pmtiles://` URL), and how it keeps the start/end/areas sources apart when start and end are the same year.
- Whether the start lines, the end lines and the areas use one archive with two source layers through two sources, or other splits.
- The run time of the full tiling (264 snapshots) and where it runs (WSL if needed).
- Whether the `paintAreas` code and the GeoJSON load path are removed or kept for a fallback (remove them if nothing uses them).

## 7. Checks

- Unit: every area feature in the archives with an identity has `ic` equal to its `identityOf` colour; peoples have none; the palette hash matches the code; the toned tables equal `paintAreas`' results for all eras (a test over the colour fixture names).
- Unit: the today style equals the guard fixture except the documented source lines.
- E2E: borders, names, fills and the dashed start lines show in each era on the sample data; no fill on a people's area; failure path (archive missing) shows the message.
- Screenshots: the Plan I set (25 shots) again, compared by eye and by a pixel diff with the Plan I shots. Any difference above the noise is explained.
- Speed: the Plan I perf scripts (`load.mjs`, `era-h.mjs`, `smooth-i.mjs`), 3 runs, medians, today in the same run; report against goals 1–3.
- Size: the total archive size against the 1.5 GB budget.
