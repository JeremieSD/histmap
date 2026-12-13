# histmap — Design Specification

- Date: 2026-09-28
- Status: Draft, for review
- Languages: Rust (data builder), JavaScript (web site)

## 1. Aim

histmap is a public web site. It shows English Wikipedia articles as markers on a 3D globe. It shows Earth and also other bodies (for example, the Moon, Mars, Io, Titan).

A time filter shows the articles for a selected period (for example, 1500–1600). Items with no date also show, and a checkbox controls them.

### 1.1 Decisions from the user

| Topic | Decision |
|---|---|
| Content | All geotagged articles, plus a time filter for dated items |
| Data source | Offline bulk import from the Wikidata JSON dump |
| Audience | Public web site |
| Hosting | Static files only (no live server) |
| Language | English Wikipedia only |
| Types | A small fixed set of type groups, each with a colour and a checkbox |
| Globe engine | MapLibre GL JS (globe view) with PMTiles vector tiles |
| Visual style | "Celestial atlas" (Section 7). It can change later. |

### 1.2 Success criteria

1. The site loads from a static host and shows the Earth globe with markers.
2. The globe menu changes to the Moon, Mars, and each other body that has items.
3. The time slider and the type checkboxes change the visible markers immediately, with no new download.
4. At low zoom, each era in the time slider still shows markers.
5. A click on a marker opens the info panel with the Wikipedia summary and a link to the article.
6. A URL keeps the view, so a user can share it.
7. The builder makes all tiles from one Wikidata dump on one home computer.

### 1.3 Not in version 1

- Title search.
- Languages other than English.
- A space view with all planets together.
- Automatic data updates.

## 2. Architecture

One Git repository `histmap` has two parts.

```
                      offline (your computer)                         public
 ┌──────────────────────┐   ┌─────────────┐   ┌──────────────────┐   ┌───────────────────┐
 │ latest-all.json.gz   │──▶│ builder     │──▶│ items.parquet    │──▶│ builder tiles     │
 │ (Wikidata, ~155 GB)  │   │ extract     │   │ (~100–200 MB)    │   │ → <globe>.pmtiles │
 └──────────────────────┘   └─────────────┘   └──────────────────┘   └─────────┬─────────┘
                                                                               │ upload
                                         ┌─────────────────────────────────────▼─────────┐
                                         │ Cloudflare R2 (PMTiles) + Cloudflare Pages (web)│
                                         └─────────────────────────────────────┬─────────┘
                                                                               │ HTTP range requests
                                                                     ┌─────────▼─────────┐
                                                                     │ Browser: MapLibre │──▶ Wikipedia REST API
                                                                     └───────────────────┘   (summary on click)
```

### 2.1 `builder` — Rust command-line tool

It runs offline on the developer's computer. It has two subcommands:

- `builder extract --dump <path> --out items.parquet`
- `builder tiles --items items.parquet --out <dir>`

### 2.2 `web` — JavaScript site

Vite, MapLibre GL JS v6 (globe projection, available since v5), and the `pmtiles` JavaScript library. The build output is static files.

### 2.3 Hosting

- Site files: Cloudflare Pages.
- PMTiles files: Cloudflare R2, on a custom domain (not `r2.dev`) for production. R2 supports HTTP range requests and has no download cost. The free tier is 10 GB of storage and 10 million Class B reads for each month (one tile fetch is one read). The estimated total size of all PMTiles files is 0.3–1 GB.
- R2 CORS policy: allowed methods `GET`, `HEAD`; allowed headers `range`, `if-match`; exposed header `etag`; allowed origin: the site domain (and `http://localhost:5173` for development).

### 2.4 Requirements on the developer's computer

- Rust (stable) in WSL (Ubuntu). Installed: cargo 1.97.1. The builder is built and run in WSL.
- The repository stays at `C:\Users\Jerem\Projects\histmap` (`/mnt/c/...` in WSL). To keep builds fast, `CARGO_TARGET_DIR` points into the WSL file system (for example `~/.cache/histmap-target`).
- The dump and the builder output go into the WSL file system (for example `~/histmap-data/`), because file access through `/mnt/c` is slow. The dump is approximately 155 GB (August 2026). Approximately 170 GB of free disk space is necessary (949 GB is free). The builder reads the dump as a stream and does not unpack it to disk.
- Node.js (v26 is installed on Windows) for the web site.
- The first `extract` run takes some hours (estimate 2–6 hours with the pre-filter; the gzip decompression on one thread is the limit). A `tiles` run takes minutes.

## 3. Data extraction (`builder extract`)

### 3.1 Input

The Wikidata JSON dump `latest-all.json.gz` from `https://dumps.wikimedia.org/wikidatawiki/entities/`. The file has one JSON entity on each line, in one large JSON array.

The builder decompresses the stream with `flate2` (feature `zlib-rs`, a fast pure-Rust backend that needs no CMake). Decompression is on one thread. Worker threads process the lines in parallel.

Fast pre-filter: before the JSON parse, a worker tests each line for the substrings `"P625"` and `"enwiki"` (item candidate) or `"P279"` (class candidate). It parses only lines that pass one of these tests. Other lines are skipped without a parse.

### 3.2 Item filter

The builder keeps an item only if:

1. It has a coordinate (P625), and
2. It has an English Wikipedia sitelink (`enwiki`).

If an item has more than one P625 value, the builder uses the value with "preferred" rank. If no value has "preferred" rank, it uses the first value with "normal" rank. It ignores "deprecated" values.

### 3.3 Subclass links

In the same pass, the builder collects all "subclass of" (P279) links from all entities (also entities that do not pass the item filter). It writes them to an edge file (`p279.bin`, pairs of u32). The graph is complete only at the end of the pass. Thus classification (Section 3.6) is a separate stage after the pass (Section 3.7). The graph has approximately 4–5 million edges and uses less than 1 GB of memory.

### 3.4 Record fields

| Field | Type | Source |
|---|---|---|
| `qid` | u32 | Entity ID without the `Q` |
| `title` | string | `enwiki` sitelink title |
| `label` | string | English label. If there is no English label, use `title`. |
| `lat` | f64 | P625 latitude |
| `lon` | f64 | P625 longitude |
| `globe` | u32 | P625 globe QID (Q2 = Earth, Q405 = Moon, Q111 = Mars, …) |
| `start_year` | i32 or null | Section 3.5 |
| `end_year` | i32 or null | Section 3.5. Null with a start year means "open" (still exists). |
| `p31` | list of u32 | P31 (instance of) QIDs. Only in the stage A parts (Section 3.7). |
| `group` | u8 | Section 3.6. Only in the final `items.parquet`. |
| `importance` | u16 | Number of Wikipedia sitelinks (all languages) |

**Year numbering.** The stored years use astronomical numbering: year 0 = 1 BCE, year −489 = 490 BCE. The web site shows BCE/CE labels.

The Wikidata dump uses historical numbering: 1 BCE is `-0001`, and there is no year 0. Conversion: for a dump year y < 0, stored year = y + 1. For y > 0, stored year = y. Examples: `-0490` → −489, `-0001` → 0, `+0001` → 1.

### 3.5 Dates

- **Start year:** the first value found, in this order: P585 (point in time), P571 (inception), P580 (start time), P1619 (date of official opening).
- **End year:** the first value found, in this order: P582 (end time), P576 (dissolved, abolished or demolished).
- If the start year came from P585 and there is no end year, the end year is the same as the start year.
- If there is a start year and no end year (and the start is not from P585), the end year is null ("open").
- If there is no start year, the item is "undated". An end year alone is ignored.
- **Rank:** for each date property, use the same rank rule as P625 (Section 3.2): "preferred" first, then the first "normal" value. "Deprecated" values are ignored.
- **Parse:** the builder reads the year with a regular expression on the time string: `^([+-]\d+)-`. It does not use a date library, because month and day can be `00`.
- **Precision:** Wikidata time precision 9 (year) or finer gives that year. Precision 8 (decade), 7 (century), and 6 (millennium) give the middle year of that period. Precision coarser than 6 is ignored.
- **Middle year formula.** Calculate on the historical year h (the dump value, no year 0), with a = |h| and sign = the sign of h. Then convert the result to astronomical numbering (Section 3.4).
  - Precision 8 (decade): m = floor(a / 10) × 10 + 5.
  - Precision 7 (century): m = floor((a − 1) / 100) × 100 + 50.
  - Precision 6 (millennium): m = floor((a − 1) / 1000) × 1000 + 500.
  - Result: sign × m.
  - Examples: `+1801` p7 → 1850. `+1800` p7 → 1750 (Wikidata shows this value as "18th century"). `-0450` p7 → historical −450 → astronomical −449. `+1995` p8 → 1995.
- **Calendar:** the builder uses the year as written in the Wikidata value. It does not convert between Julian and Gregorian calendars (the difference is less than one year in most cases).

### 3.6 Type groups

The file `builder/groups.toml` lists the groups. Each group has an ID, a name, a colour, and a list of root class QIDs. Example:

```toml
[[group]]
id = "buildings"
name = "Buildings & Monuments"
color = "#…"
roots = ["Q41176", "Q4989906", "Q57821"]   # building, monument, fortification
```

Initial groups (the list can change in `groups.toml` without Rust code changes):

1. Settlements
2. Battles & Military
3. Buildings & Monuments
4. Archaeological Sites
5. Natural Features
6. Events
7. Transport
8. Religion
9. Education & Science
10. Space Features (craters, maria, mountains on other bodies)
11. Other

Classification:

1. For each P31 (instance of) value of the item, do a breadth-first search up the P279 graph.
2. Stop at the first class that is a root of a group. The search depth limit is 10.
3. If more than one P31 value gives a group, use the group with the smallest search depth. If the depths are equal, use the group that comes first in `groups.toml`.
4. If no group is found, the group is "Other".
5. **Globe rule:** "impact crater" and other natural features match both "Natural Features" and "Space Features". On a globe other than Earth, a natural feature goes to "Space Features". On Earth, an item never goes to "Space Features".

### 3.7 Stages, output, and restart

`extract` has two stages:

- **Stage A — stream pass.** The builder reads the dump. It writes item parts (`items-NNNN.parquet`, with the raw `p31` list and no `group`) and appends P279 edges to `p279.bin`. It writes one part for each N million input lines, and a small progress file. If the run stops, `extract --resume` continues from the last complete part. It also truncates `p279.bin` to the length recorded for that part.
- **Stage B — classify.** After the pass, the builder loads `p279.bin` as a graph. It classifies each item (Section 3.6) and writes the final `items.parquet` with `group` and without `p31`. Stage B takes minutes. The command `extract --classify-only` runs Stage B again (for example, after a change to `groups.toml`).
- At the end, the builder writes a report: number of items read, number of items kept, number of items skipped for each reason (bad JSON, bad coordinates, bad dates), and the number of items in each globe and each group.

## 4. Tile generation (`builder tiles`)

### 4.1 Output

One PMTiles file for each globe that has items. The file name is `<slug>.pmtiles`.

**Globe slugs.** The file `builder/globes.toml` maps globe QIDs to slugs and names. Initial entries include Q2 = `earth`, Q405 = `moon`, Q111 = `mars`, Q308 = `mercury`, Q313 = `venus`, Q3123 = `io`, Q3143 = `europa`, Q3169 = `ganymede`, Q3134 = `callisto`, Q2565 = `titan`, Q3303 = `enceladus`, Q339 = `pluto`, Q596 = `ceres`, Q3030 = `vesta`. The QIDs are checked during implementation. A globe QID that is not in the file gets the slug `q<qid>` and the name from its Wikidata label if available, or else `Q<qid>`.

**`globes.json`** — the contract between the builder and the site:

```json
[
  { "qid": 2,   "slug": "earth", "name": "Earth", "count": 1400000, "file": "earth.pmtiles" },
  { "qid": 111, "slug": "mars",  "name": "Mars",  "count": 2100,    "file": "mars.pmtiles" }
]
```

The array is sorted by `count`, largest first. If two counts are equal, the smaller QID comes first.

**`groups.json`** — also written by `builder tiles`. It gives the meaning of the tile property `g`: `[{ "index": 0, "id": "settlements", "name": "Settlements", "color": "#E8DFC8" }, …]`, in the order of `groups.toml`.

### 4.2 Tile content

This section and `globes.json` (Section 4.1) are the fixed contract between the builder and the web site.

- Format: Mapbox Vector Tiles (MVT) in PMTiles v3.
- One layer `items`. Point features.
- Properties on each feature: `qid`, `title`, `label` (only when it is different from `title`), `s` (start year, absent if undated), `e` (end year, absent if open or undated), `g` (group index), `i` (importance), `u` (1 if undated).
- Zoom levels: 0 to 12. At zoom 12, a tile keeps all its items. The site uses overzoom above 12.

### 4.3 Marker density (thinning)

A tile below zoom 12 cannot keep all its items. Each tile keeps a limited number of items **for each era**, so that each time period shows markers at low zoom.

Eras:

| Era | Years |
|---|---|
| Undated | — |
| 1 | before -1500 |
| 2 | -1500 to -500 |
| 3 | -499 to 499 |
| 4 | 500 to 999 |
| 5 | 1000 to 1149 |
| 6 | 1150 to 1329 |
| 7 | 1330 to 1499 |
| 8 | 1500 to 1619 |
| 9 | 1620 to 1729 |
| 10 | 1730 to 1799 |
| 11 | 1800 to 1829 |
| 12 | 1830 to 1849 |
| 13 | 1850 to 1866 |
| 14 | 1867 to 1884 |
| 15 | 1885 to 1899 |
| 16 | 1900 to 1919 |
| 17 | 1920 to 1934 |
| 18 | 1935 to 1949 |
| 19 | 1950 to 1962 |
| 20 | 1963 to 1974 |
| 21 | 1975 to 1987 |
| 22 | 1988 to 1999 |
| 23 | 2000 to 2011 |
| 24 | 2012 and later |

Each slider tick and each era button starts an era. The other cuts are the cheapest partition for the real data (docs/perf/2026-11-01-optimal-thinning.md).

- An item that starts after the current year has its own bucket, and it shows only with the option "Show future items" (off by default). The slider ends at the current year.
- An item belongs to each era that its date range touches. An "open" end continues to the current year.
- In each tile and each era, the builder keeps the items with the highest importance, up to a limit (default 60 for each era for each tile, chosen after the first full build; the value is a command-line option).
- An item kept for one era is kept one time only in the tile (no duplicate features).
- An item kept at zoom z is also kept at all higher zoom levels. This needs no rule of its own: a tile at a higher zoom is a part of a tile at a lower zoom, so an item has fewer items in front of it (`optimal_monotone`).
- The builder does not count parent items first. All items of a tile count toward its top list. This changed on 2026-11-01: the earlier rule could keep a less important item in place of a more important one.

The result is the optimal solution in `proofs/Histmap/Premise.lean`: it holds the top items of each tile and each era, and no smaller set does. A window made of whole eras (each era button and the window between two slider ticks) shows its true top items. A window that ends inside an era has the weaker promise of `free_window_guarantee` in `proofs/Histmap/Windows.lean`; on the real data such a window holds about 99.7 % of its true top items.

### 4.4 Other bodies

The coordinate values for other bodies are used as they are. The builder does not correct for the east/west longitude convention of each body. It writes the coordinates in the same Web Mercator tile scheme as Earth. (The display size of the body does not change the tiles.)

### 4.5 Polar limit (known limit)

Web Mercator tiles stop at latitude ±85.05°. Items nearer to a pole (for example Shackleton crater on the Moon, the Mars polar caps, Antarctic stations) are clamped to ±85.0°. The report counts them. Their markers show at the edge of the tile area, not at the true pole.

## 5. Web site

### 5.1 Globe configuration

`web/src/globes.js` lists each globe that the site knows, by slug (Section 4.1): QID, name, base map (style URL or raster tile URL), and attribution. The PMTiles URL comes from the `file` field in `globes.json`. The site reads `globes.json` from the tile host to know which globes have data. A globe with data but no entry in `globes.js` shows with the fallback base map.

### 5.2 Base maps

- **Earth:** OpenFreeMap vector tiles, with a custom histmap style (Section 7).
- **Moon, Mars, and 11 other bodies:** raster PMTiles made by `scripts/basemaps/` from USGS Astrogeology public-domain global mosaics (list and attributions in `scripts/basemaps/sources.json`), maximum zoom 6. We host them on R2 with the marker tiles. Reason: NASA Trek WMTS uses an equirectangular projection, which MapLibre cannot use, and OpenPlanetaryMap gives no usage terms. PROJ does not transform between bodies, so the script gives each mosaic an Earth geographic reference with the same longitude/latitude grid before it warps it to Web Mercator.
- **Fallback:** a plain dark sphere with a latitude/longitude grid.

Each base map shows its attribution.

### 5.3 Layout

- The globe fills the screen.
- Top left: globe menu, grouped by planetary system. A thin gilt line under it shows while tiles load.
- Left panel: type group checkboxes (with colours) and the checkbox "Show undated items". On narrow screens, the panel folds into a button.
- Bottom: time slider with two handles. Range: 3000 BCE to the current year. The scale is not linear. Recent centuries get more space. The left handle at its minimum (3000 BCE) means "no lower limit", so items before 3000 BCE also show.
- Right panel: info panel for the selected marker.
- Under the slider: era shortcuts (Antiquity, Middle Ages, Early modern, 19th c., 20th c., Today, All); the active one is underlined. The slider handles tell screen readers their year.

### 5.4 Markers and filters

- Circle markers in the group colour. The radius increases with importance.
- Labels show at higher zoom levels.
- The filters are MapLibre filter expressions on the tile properties:
  - Group: `["in", ["get", "g"], ["literal", selectedGroups]]`.
  - Time: the expression below. The `has` guards are necessary. Without them, a comparison on an absent property gives a runtime type error and the feature disappears silently (MapLibre issue #7856).

    ```js
    ["any",
      ["all", undatedOn, ["==", ["get", "u"], 1]],
      ["all",
        ["has", "s"],
        ["<=", ["get", "s"], to],
        ["any", ["!", ["has", "e"]], [">=", ["get", "e"], from]]]]
    ```

    `undatedOn` is the literal `true` or `false`. When the left handle is at its minimum, `from` is −1000000.
- A filter change does not download new data.
- Default values: all groups selected, "Show undated items" on, time range 3000 BCE to the current year. When the user moves the slider, "Show undated items" does not change.

### 5.5 URL state

The URL hash keeps: globe, latitude, longitude, zoom, time range, selected groups, and the undated checkbox. Example: `#globe=mars&lat=4.5&lon=137.4&z=5&y=1500,1600&g=1,2,3&u=1`. When the site opens, it reads the hash. When the view changes, it updates the hash (without new history entries for each small move).

### 5.6 Info panel

When the user clicks a marker:

1. The panel shows the label, the dates (with BCE/CE), and the group, from the tile data.
2. The browser requests `https://en.wikipedia.org/api/rest_v1/page/summary/<title>`. The title has spaces changed to underscores and is encoded with `encodeURIComponent`. When the answer arrives, the panel shows `extract` (summary text) and `thumbnail` (image), and uses `content_urls.desktop.page` for the link.
3. A link opens the full article in a new tab.
4. A gilt ring marks the selected place on the map. Escape or the close button closes the panel and removes the ring; the keyboard focus moves into the panel and back.
5. On devices with a mouse, a small label with the name and the dates shows when the pointer is on a marker. Points outside the globe disc never hit a marker (in globe view MapLibre maps them to the globe edge).
6. Spider wheel: when two or more markers lie within 12 px of a click, they fan out into a ring (one ring up to 12, two rings up to 32, then "+N more — zoom in"), on a dark disc, with gold lines to the centre. A wheel marker opens the info panel; Escape, a click outside, or any map movement closes the wheel. The wheel markers are buttons (keyboard and touch).

If the API request fails, the panel keeps the data from step 1 and the link.

## 6. Errors

### 6.1 Builder

| Condition | Action |
|---|---|
| A line is not valid JSON | Skip the line. Count it. Continue. |
| Latitude not in −90…90 or longitude not in −180…360 | Skip the item. Count it. (Longitude 180…360 is changed to −180…180.) |
| Latitude beyond ±85.0° | Clamp to ±85.0°. Count it (Section 4.5). |
| A date cannot be parsed | Ignore that date value. Count it. |
| A P31 class is not in the P279 graph | Group "Other". |
| The run stops | `extract --resume` continues from the last complete part. |

### 6.2 Web site

| Condition | Action |
|---|---|
| A PMTiles file does not load | Show a short message on the globe, for example "Markers for Mars are not available now." |
| A base map does not load | Use the fallback base map. |
| The Wikipedia API does not answer | The info panel shows only the tile data and the link. |
| The URL hash has bad values | Ignore the bad values. Use the default values. |

## 7. Visual style — "Celestial atlas"

The site looks like an old astronomer's atlas, but it stays modern and clean. The style can change later.

The atlas Earth now wears a map style per era (Ptolemaic to Today) with historical borders and drawings; see the era-styles spec, `docs/superpowers/specs/2026-10-19-era-styles-design.md`. This section stays valid for the "Today" era and for the other globes.

- **Space background:** very dark lapis blue-black, with a fine and quiet star field.
- **Earth base map:** seas deep indigo, land warm umber, coasts and borders thin gilt lines, labels in Noto Sans Italic (OpenFreeMap provides no serif glyphs). The base map is quiet so that the markers are easy to see.
- **Other bodies:** MapLibre raster paint properties reduce the saturation and add a warm tint, so the images match the Earth style.
- **Globe halo:** a faint gold glow.
- **Marker colours:** historical mineral pigments (lapis, vermilion, malachite, ochre, verdigris, madder rose, orpiment yellow, bone white, and others). The colours must be different for colour-blind users and have sufficient contrast on the dark map. A test checks this. If two groups are too similar, one colour changes.
- **Fonts:** Cormorant Garamond (titles), EB Garamond (body text), IBM Plex Mono (years and numbers).
- **Time slider:** looks like an engraved brass ruler, with fine tick marks, era names in small capitals, and two diamond-shaped handles.
- **Panels:** dark, semi-transparent, with a thin gilt border.
- **Info panel:** like a catalogue card, with a large first letter, the image in a thin frame, and the dates in the mono font.
- **Motion:** a slow camera turn when the globe changes. No other animation. If the system setting "reduce motion" is on, there is no animation.

## 8. Tests

### 8.1 Rust

- Unit tests: date parsing (all precisions, BCE, deprecated rank, month/day `00`), year conversion (`-0490` → −489, `-0001` → 0, `+0001` → 1), the middle year examples in Section 3.5, coordinate selection, validation and polar clamp, type-group classification (depth, ties, cycles in the P279 graph, the globe rule), era assignment, and tile thinning (parent items count first).
- Integration tests on a synthetic dump that the tests generate (13 entities in the exact dump format, with known expected results). The tests run `extract` (Stage A, Stage B, and `--resume` after a stop) and `tiles`, and check the PMTiles content, `globes.json`, and `groups.json`.
- Smoke test on a real sample dump `builder/tests/fixtures/sample-dump.json` (approximately 60 real Wikidata items, trimmed, including Moon and Mars items and BCE dates), made by `scripts/make-sample-fixture.mjs`.

### 8.2 JavaScript

- Unit tests (Vitest): filter expressions (including features with no `s` or no `e`, and the slider minimum), slider scale, URL state parse and write, and the title encoding for the summary API.
- One end-to-end test (Playwright): open the site with the sample tiles, change the globe, move the slider, click a marker, and check the info panel.

## 9. Repository layout

```
histmap/
  builder/                  Rust workspace
    src/
    groups.toml
    globes.toml
    tests/fixtures/sample-dump.json
  web/                      Vite + MapLibre site
    src/globes.js
  scripts/basemaps/         One-time scripts for planetary raster PMTiles
  docs/superpowers/specs/
```

## 10. Implementation plans

The work is split into three plans. Sections 4.1 and 4.2 are the fixed contract between Plan A and Plan B.

- **Plan A — builder:** `extract` (Stage A, Stage B, resume), `tiles`, `groups.toml`, `globes.toml`, test fixtures, and the report.
- **Plan B — web site:** Vite, globe, globe menu, filters, slider, URL state, info panel, error messages, and Playwright test. Plan B uses the sample tiles from the Plan A integration test.
- **Plan C — visual style and base maps:** Section 7 and the planetary raster PMTiles (Section 5.2). It can start after Plan B.

## 11. Licences and attribution

- Wikidata data is CC0.
- Wikipedia summaries and images have their own licences. The info panel shows the source link.
- OpenFreeMap data is © OpenStreetMap contributors (ODbL). USGS planetary mosaics are public domain; each base map shows its source.
- The site has an "About" link with all attributions.
