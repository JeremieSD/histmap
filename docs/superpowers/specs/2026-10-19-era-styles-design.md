# histmap — Era map styles, historical borders, and drawings

- Date: 2026-10-19
- Status: Final (on 2026-10-19 the user told Claude to continue without explicit approval; builder check done)
- Changes: the Earth base map of the web site (`web/`). It adds a data script for borders. The builder (`builder/`) does not change.
- Base spec: `2026-09-28-histmap-design.md` (sections 5.2 and 7 change for Earth).
- Later spec: `2026-10-20-early-borders-and-city-names-design.md` changes the border data (Cliopatria merge, more snapshots), the city labels (era names from `cities.json`) and the layer order (city labels above drawings).

## 1. Aim

Today, the Earth globe has one style ("Celestial atlas") with modern borders and modern country names. Old maps look very different from era to era. The user wants the Earth map to look like a map **made in the selected era**, with the borders and names of that time, and with small drawings that show what each country was like at that time.

Two maps from the user show the intent:

- A Dutch double-hemisphere world map of the 1600s: hand-coloured paper, coloured washes along the borders, decorative corners, compass roses.
- "La Carta del Atlántico" (1940s pictorial map): blue sea with wave lines, cream land, red ribbons with names, many small pictures of products, buildings, animals, ships and planes, and a patterned frame.

### 1.1 Decisions from the user

| Topic | Decision |
|---|---|
| Style | Each era has its own map style, based on real maps of that era |
| Drawings | Small drawings of country features at their locations; the set of drawings changes with the era |
| Who draws | Claude, as vector art in code (no image generator, no artist) |
| Borders and names | Historical borders and country names, not modern ones |
| Range of years | Dashed line = borders at the **start** year of the slider range; solid line = borders at the **end** year |
| Process | The user approved the summary in chat and told Claude to continue without more approval. Claude makes the remaining decisions (marked "Claude's call"). |

### 1.2 Goals

1. Each era preset gives a map that a person can recognise as "a map of that time".
2. Historical borders and names show for all eras, from 3000 BCE (the slider minimum) to today.
3. The start and end borders of the range show at the same time, so changes in the range are easy to see.
4. Drawings make the map rich and fun to look at, and they help the user to understand each country in each era.

### 1.3 Non-goals

- No change to the other globes (Moon, Mars, and the other bodies). They keep the current style.
- No change to the marker data, the builder, the tiles, the filters or the info panel content.
- No new historical research tool: the borders are only as good as the data set (Section 4). We do not correct the data set by hand in version 1.
- No flat (non-globe) map projection. The map stays a globe.

### 1.4 Anti-goals (these make the work a failure, even if it works)

- The markers (the main content) become hard to see or hard to click because of the style or the drawings.
- A drawing or a name is clearly wrong for its era (for example, a factory in 1300, a plane in 1850, "Germany" in 1700).
- The styles look like one style with different colours. Each era must have its own character.
- The map becomes slow: moving the slider or turning the globe must stay smooth.
- The drawings look like clip-art from a modern icon set.

## 2. Eras and styles

The style follows the **end year** of the slider range (Claude's call). The "All" preset ends today, so it uses the "Today" style. The era boundaries are the same as the era presets in `web/src/timescale.js`.

| Era | End year | Style name | Based on | Main features |
|---|---|---|---|---|
| Antiquity | ≤ 499 | **Ptolemaic** | Renaissance copies of Ptolemy's *Geography*, Tabula Peutingeriana | Warm papyrus land, pale faded sea, brown-black ink, red-ink names, simple wind heads in the sea, no country fills |
| Middle Ages | 500–1499 | **Mappa mundi** | Hereford and Ebstorf maps, Catalan Atlas | Vellum land, green-blue sea, red and gold ink, rubric (red) names, castles with towers for cities, gold-leaf touches |
| Early modern | 1500–1799 | **Blaeu** | Dutch and French atlases (Blaeu, Visscher, Danckerts — the user's sample) | Cream paper, light sea with engraved stipple, a coloured watercolour band along the inner side of each border, compass roses with rhumb lines, sea monsters, galleons |
| 19th c. | 1800–1899 | **Imperial atlas** | Victorian and German school atlases (Stieler, Johnston) | Pale pastel fills per country (colonies take the colour of their ruler), fine steel-engraved lines, hachured coasts, small steamships and railway lines |
| 20th c. | 1900–1999 | **Pictorial** | "La Carta del Atlántico" (the user's sample), MacDonald Gill | Blue sea with wave lines, cream land, red ribbons with country names, many pictograms (products, buildings, planes, ships), patterned frame |
| Today | ≥ 2000 | **Celestial atlas** | The current style | No change to the look, but the borders and names come from the historical data (2000 or 2010 snapshot) like in the other eras |

Each style is a full MapLibre style (colours, line patterns, fill patterns, label font and look, drawing set, frame). The style spec in Section 7 of the base spec stays valid for "Today" and for the other globes.

### 2.0 Which Earth mode uses the era styles (Claude's call)

The era styles replace only the `atlas` Earth mode (`VITE_EARTH_STYLE=atlas`, the default). The modes `none` (fallback grid) and an external style URL do not change, and the current e2e tests (which use `none`) do not change.

Each era style must work when the OpenFreeMap tiles do not load: the background colour is the land colour, and the local sources (borders, drawings, fonts) still show. A new e2e file (`era.spec.js`) runs against a second Playwright web server with `VITE_EARTH_STYLE=atlas`, blocks `tiles.openfreemap.org` (as `atlas.spec.js` does), and checks the era styles with the sample data.

### 2.1 Style changes

- When the end year moves into another era, the map changes its style. The change uses `map.setStyle(style, { diff: true })`, so that the marker source does not load again (Claude's call; if `diff` reloads the markers, the builder can change only the layers that differ with `setPaintProperty`/`setLayoutProperty` and add/remove layers).
- While the user moves a slider handle, the style changes only when the handle stops for 250 ms or is released (Claude's call). This keeps the drag smooth.
- The marker filter changes at once, as now.

### 2.2 Common parts of all era styles

- The base data for land, sea, ice and rivers stays the OpenFreeMap vector tiles (modern coasts). The modern country borders and modern country labels are **not** shown in the era styles.
- Modern city labels: hidden below zoom 6; above zoom 6 they show small, in the era ink colour (Claude's call: they help the user to find places when zoomed in, and markers already show labels from zoom 5).
- Markers keep their group fill colours from `builder/groups.toml` (the colour-blind test stays; the builder does not change). On the light era styles, the marker stroke becomes the era's dark ink colour and 1.5 px wide (now 0.8 px), so a light fill (for example Settlements `#EDE3C8`) is still clear on cream land. The pass rule of the unit test (Claude's call): the ink stroke has a contrast of at least 3:1 against each era's land colour and sea colour. The fill colours have no minimum against the land.
- Layer order, bottom to top: background/land → sea pattern → country fills (if any) → rivers → dashed start borders → solid end borders → country names → city labels → drawings → markers → selection ring → marker labels. The drawings are above the names so that MapLibre places them first and the names move aside (`text-variable-anchor`); markers are always above the drawings and the names.
- The drawings use `icon-pitch-alignment: map` (and `icon-rotation-alignment: map`): they lie on the globe surface, so that a drawing near the horizon stays on the globe.

## 3. Fonts

OpenFreeMap gives only Noto Sans glyphs, which do not look old. The site generates its own MapLibre glyph files (SDF PBF, ranges 0–255 … as needed for Latin and Latin Extended) from open fonts and hosts them with the data (Claude's call):

- **EB Garamond** (Regular, Italic) — Blaeu, Imperial atlas, Today names.
- **Cormorant Garamond** (SemiBold, also in capitals) — country names in Blaeu and Imperial atlas.
- **UnifrakturMaguntia** or **Pirata One** (open Fraktur/blackletter) — Mappa mundi names.
- **Cinzel** (Roman capitals) — Ptolemaic names.
- A bold condensed sans or slab for the Pictorial ribbons (for example **Oswald** or **Alfa Slab One**).

All are SIL Open Font Licence fonts. A script (`scripts/glyphs/`) makes the glyph PBFs with a standard tool (for example `@maplibre/font-maker` or `fontnik`), only for the ranges 0–255 and 256–511 (Latin and Latin Extended-A), plus 512–767 if a name needs it.

Location (Claude's call): the glyphs go into the site itself, `web/public/fonts/{fontstack}/{range}.pbf`, and are in git. They deploy with the site, not with the data, so there is no gap in production. The era styles use `glyphs: './fonts/{fontstack}/{range}.pbf'` (resolved against the page URL). MapLibre allows one `glyphs` URL per style, so the script also makes **Noto Sans Italic** (OFL) glyphs for the marker labels and the city labels. The "Today" style also uses the local glyphs. The other globes keep the OpenFreeMap glyphs.

If a font file cannot load, MapLibre shows no label for that font; the e2e test checks that country names render in each era.

## 4. Historical borders

### 4.1 Source

**aourednik/historical-basemaps** on GitHub (GPL-3.0), pinned to commit `da7a4b735ecef70aebdc9c73e409d8a2500d50f3` (2026-09-15).

- 54 world snapshots: −123000, −10000, −8000, −5000, −4000, −3000, −2000, −1500, −1000, −700, −500, −400, −323, −300, −200, −100, −1, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1279, 1300, 1400, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1878, 1880, 1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010.
- One GeoJSON file per snapshot (`geojson/world_<year>.geojson`, BCE as `world_bc<N>`); total about 71 MB without `places.geojson`.
- Polygon properties: `NAME` (label), `SUBJECTO` (ruling power, for colours), `PARTOF` (cultural area), `BORDERPRECISION` (1 approximate, 2 moderately precise, 3 by international law).
- Ancient areas can overlap; the data set accepts this.

Rejected: CShapes 2.0 (only 1886–2019, non-commercial licence), OpenHistoricalMap (CC0 but very uneven world coverage).

**Licence:** the derived border files are GPL-3.0 and the site must say so. The "About" attributions get: "Historical borders: historical-basemaps by A. Ourednik and contributors, GPL-3.0". The derived files go next to the data (not in git), with a `LICENSE-borders.txt` (GPL-3.0 text) and a link to the source.

### 4.2 Snapshot for a year

`snapshotFor(year)` = the latest snapshot with snapshot year ≤ year. A year before the first snapshot uses the first one. (Year numbering: astronomical, as in the rest of the site; `world_bc1` is year 0 in astronomical numbering — the script must map BCE names correctly: `bc<N>` → −N in historical numbering → 1 − N astronomical. Claude's call: treat the file label as the historical year, convert like the builder does for dates.)

Example: range 1650–1790 → dashed = 1650 snapshot, solid = 1783 snapshot.

### 4.3 Data script

`scripts/borders/build.mjs` (Node, run by the developer, like the base map scripts):

1. Download the pinned files (resumable, checksum per file in a committed `scripts/borders/files.json`).
2. For each snapshot:
   - Round coordinates to 4 decimals; drop empty or invalid geometries; fix ring orientation.
   - Make **line** features from the polygon rings (border lines), each line with `p` = `BORDERPRECISION`. Coast parts of the rings must not show as borders: the script removes the line parts that run along the coast (it clips the lines with a buffered land mask from Natural Earth 1:50m land, or it keeps only ring segments that two polygons share — the builder chooses; the result must not draw a second coastline).
   - Make one **label point** per country (pole of inaccessibility of its largest polygon, `polylabel`), with `name` = `NAME`, `ruler` = `SUBJECTO`, `area` (km², for label size and priority).
   - Keep the **polygons** with `name`, `ruler` and a `c` colour index (Section 4.4) for the fills.
3. Output to `<out>/borders/<year>.geojson` (one FeatureCollection with the three kinds, property `k` = `line` | `label` | `area`) and `<out>/borders/index.json` (`[{ year, file }]` sorted by year).
4. Copy the GPL-3.0 text and a short source note.

The developer copies the output into `web/public/data/borders/` for local work and uploads it with the tiles later (no upload in this project).

The sample data (`web/public/sample/`) gets 3 small snapshots (for example 1500, 1783, 1900, trimmed to Europe) so that unit and e2e tests run without the full set. These trimmed files are in git, with `LICENSE-borders.txt` (GPL-3.0) and a source note next to them (Claude's call: the repository is private and GPL allows this when the licence goes with the files). The full output stays out of git (`web/public/data` is already ignored).

Production: the full border files go to the data host with the tiles. Until they are uploaded, the site shows the message of Section 4.5 and no borders or names; this is acceptable (Claude's call, the user does not want an upload now).

### 4.4 Country colours

The Blaeu, Imperial atlas and Pictorial styles colour countries. The colour comes from `SUBJECTO`, so colonies have the colour of their ruler, like in real atlases. Each style has a palette of 6–8 colours. The script gives each `SUBJECTO` a colour index so that neighbouring countries (polygons that touch) have different indexes where possible (greedy graph colouring, stable: same ruler name → same index across snapshots where possible). The style maps the index to its own palette.

### 4.5 Web site

- `web/src/borders.js`: reads `index.json`, gives `snapshotFor(year)`, and loads snapshot files (cache: the last 6 files in memory).
- Two GeoJSON sources: `borders-start` and `borders-end`. When the start or end snapshot changes, the site calls `setData` on that source. Only the end source gives the country fills and names.
- Line look per style: the solid end border is drawn above the dashed start border, in the same colour, 0.5 px wider. Where the two borders are the same, the solid line covers the dashed line, so only the solid line is visible (user's rule in chat). When start and end use the same snapshot, the start source is empty.
- `BORDERPRECISION` 1 lines are thinner and more transparent than 2 and 3.
- Changes of the slider: border data changes after the same 250 ms stop rule as the style (Section 2.1).
- If the border index or a file cannot load, the map shows no borders and no names, and the message area says "Historical borders are not available now." The markers still work.

## 5. Drawings

### 5.1 What they show

Small pictures at real locations, like on the user's samples: famous buildings, typical products and work (grain, cattle, wine, fish, cotton, mines, oil), ways of travel (galleys, cogs, galleons, steamships, railways, planes), animals of the region, and sea decorations (wind heads, sea monsters, compass roses). Each drawing has a date range, so it shows only in the correct time.

### 5.2 How they are drawn

- Hand-written SVG in code: `web/src/drawings/<era>.js` exports a map `{ id: svgString }`. Each era has its **own** set in its own manner (anti-goal: no shared clip-art):
  - Ptolemaic: thin brown pen lines, little or no colour, wind heads with puffed cheeks.
  - Mappa mundi: flat red, blue, green and gold, strong black outlines, no perspective (towers, walls, figures).
  - Blaeu: fine engraving lines with cross-hatching, light watercolour wash.
  - Imperial atlas: very small, precise steel-engraving symbols (steamships, railway, mines).
  - Pictorial: bold flat colours with black outlines, like the Carta del Atlántico pictograms.
  - Today: gilt line art on the dark style, few drawings.
- Size: designed on a 64×64 view box (large set pieces, for example sea monsters and compass roses, may use 128×128).
- The site makes each SVG into a bitmap with a canvas at `devicePixelRatio` scale and adds it with `map.addImage` when the style loads (`styleimagemissing` as a fall-back). The drawings are a `symbol` layer from a GeoJSON source.
- Target numbers for version 1 (Claude's call): about 15–25 motifs per era (about 120 in total) and about 400 placements in total, spread over all inhabited continents, not only Europe.

### 5.3 Placement data

`web/src/drawings/placements.js`: a list of `{ motif, lon, lat, from, to, scale?, rank }`.

- `from`/`to`: years (astronomical) when the placement is valid; the drawing shows when the **end year** of the slider range is in `[from, to]`. A placement can use a motif of a different era set only if the era style of the end year is that era — the site picks the motif `<era>:<id>` from the current era; a placement names a **subject** (for example `castle`, `galleon`, `wheat`) and each era set draws the subjects that make sense for it. A placement without a motif for the current era does not show.
- `rank` 1–3: rank 1 shows from zoom 0, rank 2 from zoom 2, rank 3 from zoom 4, so the globe is not full at low zoom.
- The drawings do not take part in clicks (they are not interactive) and they allow overlap with markers, but they do not cover markers (layer order, Section 2.2). Drawings do not overlap each other: `icon-allow-overlap: false` on the drawing layer, with `symbol-sort-key` by rank.
- A unit test checks each placement: valid lon/lat, `from ≤ to`, the subject exists in at least one era set, and a list of rules against anachronism for subjects with known first dates (for example `plane` ≥ 1903, `steamship` ≥ 1807, `railway` ≥ 1825, `factory` ≥ 1760, `oil_derrick` ≥ 1859, `galleon` ≥ 1530, `cog` 1000–1500).

### 5.4 Sea and frame decorations

- Sea: a `fill-pattern` per style (stipple for Blaeu, wave lines for Pictorial, none for Today). If the pattern does not look good on the globe at low zoom (pattern scale is in screen pixels), the builder uses a plain colour below zoom 2.
- Blaeu: 2–4 compass roses in oceans with rhumb lines (GeoJSON lines from each rose, 16 directions, thin, faint).
- Frame: a decorative border around the map area, per era, made with CSS `border-image` from an SVG (for example the red-white-blue chevron frame of the Pictorial sample, a plain double rule for Blaeu, gold and red for Mappa mundi). It is 8–12 px wide and it does not cover the controls. "Today" has no frame.
- An era cartouche: a small decorative title near the slider that shows the era name in the era's font (for example "Orbis Terrarum" in Ptolemaic, "Mappa Mundi", "Nova Totius Terrarum Orbis Tabula" in Blaeu). It is decoration only (no new controls), it uses `aria-hidden`, and it hides on narrow screens (< 700 px).
  **Removed 2026-10-25** at the user's request (the titles looked too cliché); do not add a map title back. The frames stay.

## 6. Code structure (Claude's call; the builder can change names)

- `web/src/eras.js`: `eraFor(endYear)` → era id; era list with style factory, frame and cartouche.
- `web/src/era-styles/<era>.js`: style factory per era → MapLibre style JSON (uses the OpenFreeMap source, the border sources, the drawing source, the fonts).
- `web/src/borders.js`: index, `snapshotFor`, loader with cache.
- `web/src/drawings/`: motif sets, placements, image loader.
- `web/src/earth-style.js` stays as the "Today" style factory, with the modern borders and labels replaced by the historical layers.
- `main.js`: on slider change, compute era and snapshots; update style (diff) and border sources after the 250 ms stop rule.
- `web/src/hash.js`: no new state (the era follows the range).

## 7. Tests

- Unit: `eraFor` at each boundary; `snapshotFor` (before first, exact, between, after last, BCE); each era style passes the MapLibre style-spec validator (as `map-style.test.js` does now); contrast test for markers per era (Section 2.2); placement rules (Section 5.3); every motif SVG parses (DOMParser in the test environment) and has a `viewBox`.
- Border script: unit tests for BCE file names → years, line extraction (shared segments only / coast removed), colour indexes differ for touching polygons in a small fixture.
- E2E (Playwright, sample data): for each era preset, the map shows the era style (check the background colour or a layer id), country names render, start and end border sources have the expected snapshot after a range change, and a marker click still opens the panel. Screenshot per era for review (`screens.spec.js`).
- Manual check by Claude with the real data: each era at zoom 1, 3 and 5 in a screenshot; markers clearly visible; no anachronistic drawings seen.

## 8. Performance

- One snapshot file is about 1.3 MB raw (about 0.3 MB gzip). Only two load at a time.
- Drawings: about 120 images; the site rasterises only the current era's set (about 20) when the style loads.
- The slider drag stays smooth: no style or border change during the drag (Section 2.1).

## 9. What is left to the builder

- The exact colours, line widths, patterns and fonts of each style (inside the character of Section 2).
- The motif drawings and the placements, inside the rules of Section 5.
- The method to remove coasts from border lines (Section 4.3).
- The glyph tool and how one `glyphs` URL serves all fonts (Section 3).
