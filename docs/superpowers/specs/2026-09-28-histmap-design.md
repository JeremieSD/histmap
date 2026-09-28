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
 │ (Wikidata, ~140 GB)  │   │ extract     │   │ (~100–200 MB)    │   │ → <globe>.pmtiles │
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

Vite, MapLibre GL JS v5 (globe projection), and the `pmtiles` JavaScript library. The build output is static files.

### 2.3 Hosting

- Site files: Cloudflare Pages.
- PMTiles files: Cloudflare R2. R2 supports HTTP range requests and has no download cost. The free tier is 10 GB. The estimated total size of all PMTiles files is 0.3–1 GB.

### 2.4 Requirements on the developer's computer

- Rust (stable) in WSL (Ubuntu). Installed: cargo 1.97.1. The builder is built and run in WSL.
- The repository stays at `C:\Users\Jerem\Projects\histmap` (`/mnt/c/...` in WSL). To keep builds fast, `CARGO_TARGET_DIR` points into the WSL file system (for example `~/.cache/histmap-target`).
- The dump and the builder output go into the WSL file system (for example `~/histmap-data/`), because file access through `/mnt/c` is slow. Approximately 150 GB of free disk space is necessary (949 GB is free). The builder reads the dump as a stream and does not unpack it to disk.
- Node.js (v26 is installed on Windows) for the web site.
- The first `extract` run takes approximately 3–8 hours. A `tiles` run takes minutes.

## 3. Data extraction (`builder extract`)

### 3.1 Input

The Wikidata JSON dump `latest-all.json.gz` from `https://dumps.wikimedia.org/wikidatawiki/entities/`. The file has one JSON entity on each line, in one large JSON array.

The builder decompresses the stream and parses lines in parallel (worker threads).

### 3.2 Item filter

The builder keeps an item only if:

1. It has a coordinate (P625), and
2. It has an English Wikipedia sitelink (`enwiki`).

If an item has more than one P625 value, the builder uses the value with "preferred" rank. If no value has "preferred" rank, it uses the first value with "normal" rank. It ignores "deprecated" values.

### 3.3 Subclass links

In the same pass, the builder collects all "subclass of" (P279) links from all entities (also entities that do not pass the item filter). It keeps them in memory as a graph for type classification (Section 3.6).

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
| `group` | u8 | Section 3.6 |
| `importance` | u16 | Number of Wikipedia sitelinks (all languages) |

Year numbering: astronomical numbering. Year 0 = 1 BCE, year −489 = 490 BCE. The web site shows BCE/CE labels.

### 3.5 Dates

- **Start year:** the first value found, in this order: P585 (point in time), P571 (inception), P580 (start time), P1619 (date of official opening).
- **End year:** the first value found, in this order: P582 (end time), P576 (dissolved, abolished or demolished).
- If the start year came from P585 and there is no end year, the end year is the same as the start year.
- If there is a start year and no end year (and the start is not from P585), the end year is null ("open").
- If there is no start year, the item is "undated". An end year alone is ignored.
- **Precision:** Wikidata time precision 9 (year) or finer gives that year. Precision 8 (decade), 7 (century), and 6 (millennium) give the middle year of that period. Precision coarser than 6 is ignored.
- **Calendar:** the builder uses the year as written in the Wikidata value. It does not convert between Julian and Gregorian calendars (the difference is less than one year in most cases).
- Dates with "deprecated" rank are ignored.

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

### 3.7 Output and restart

- The output is `items.parquet`.
- The builder writes the output in parts (one part for each N million input lines). It writes a small progress file. If the run stops, `extract --resume` continues from the last complete part.
- At the end, the builder writes a report: number of items read, number of items kept, number of items skipped for each reason (bad JSON, bad coordinates, bad dates), and the number of items in each globe and each group.

## 4. Tile generation (`builder tiles`)

### 4.1 Output

One PMTiles file for each globe that has items: `earth.pmtiles`, `moon.pmtiles`, `mars.pmtiles`, and so on. The builder also writes `globes.json` with the list of globes, their names, and their item counts.

### 4.2 Tile content

- Format: Mapbox Vector Tiles (MVT) in PMTiles v3.
- One layer `items`. Point features.
- Properties on each feature: `qid`, `title`, `label`, `s` (start year, absent if undated), `e` (end year, absent if open or undated), `g` (group index), `i` (importance), `u` (1 if undated).
- Zoom levels: 0 to 12. At zoom 12, a tile keeps all its items. The site uses overzoom above 12.

### 4.3 Marker density (thinning)

A tile below zoom 12 cannot keep all its items. Each tile keeps a limited number of items **for each era**, so that each time period shows markers at low zoom.

Eras:

| Era | Years |
|---|---|
| Undated | — |
| 1 | before −499 (before 500 BCE) |
| 2 | −499 to 499 |
| 3 | 500 to 999 |
| 4 | 1000 to 1499 |
| 5 | 1500 to 1799 |
| 6 | 1800 to 1899 |
| 7 | 1900 to 1949 |
| 8 | 1950 and later |

- An item belongs to each era that its date range touches. An "open" end continues to the current year.
- In each tile and each era, the builder keeps the items with the highest importance, up to a limit (initial value: 200 for each era for each tile; the value is a command-line option).
- An item kept for one era is kept one time only in the tile (no duplicate features).
- An item kept at zoom z is also kept at all higher zoom levels.

### 4.4 Other bodies

The coordinate values for other bodies are used as they are. The builder does not correct for the east/west longitude convention of each body. It writes the coordinates in the same Web Mercator tile scheme as Earth. (The display size of the body does not change the tiles.)

## 5. Web site

### 5.1 Globe configuration

`web/src/globes.js` lists each globe that the site knows: ID (QID), name, base map (style URL or raster tile URL), attribution, and PMTiles URL. The site reads `globes.json` from the tile host to know which globes have data. A globe with data but no entry in `globes.js` shows with the fallback base map.

### 5.2 Base maps

- **Earth:** OpenFreeMap vector tiles, with a custom histmap style (Section 7).
- **Moon and Mars:** raster tiles from OpenPlanetaryMap or NASA Trek.
- **Other bodies:** a USGS global mosaic if one is available as tiles.
- **Fallback:** a plain dark sphere with a latitude/longitude grid.

The exact tile URLs and their usage terms are checked during implementation. Each base map shows its attribution.

### 5.3 Layout

- The globe fills the screen.
- Top left: globe menu.
- Left panel: type group checkboxes (with colours) and the checkbox "Show undated items". On narrow screens, the panel folds into a button.
- Bottom: time slider with two handles. Range: 3000 BCE to the current year. The scale is not linear. Recent centuries get more space.
- Right panel: info panel for the selected marker.

### 5.4 Markers and filters

- Circle markers in the group colour. The radius increases with importance.
- Labels show at higher zoom levels.
- The filters are MapLibre filter expressions on the tile properties:
  - Group: `g` is in the set of selected groups.
  - Time: `(u = 1 and undated is on) or (s <= to and (e is absent or e >= from))`.
- A filter change does not download new data.
- Default values: all groups selected, "Show undated items" on, time range 3000 BCE to the current year. When the user moves the slider, "Show undated items" does not change.

### 5.5 URL state

The URL hash keeps: globe, latitude, longitude, zoom, time range, selected groups, and the undated checkbox. Example: `#globe=mars&lat=4.5&lon=137.4&z=5&y=1500,1600&g=1,2,3&u=1`. When the site opens, it reads the hash. When the view changes, it updates the hash (without new history entries for each small move).

### 5.6 Info panel

When the user clicks a marker:

1. The panel shows the label, the dates (with BCE/CE), and the group, from the tile data.
2. The browser requests `https://en.wikipedia.org/api/rest_v1/page/summary/<title>`. When the answer arrives, the panel shows the summary text and the image.
3. A link opens the full article in a new tab.

If the API request fails, the panel keeps the data from step 1 and the link.

## 6. Errors

### 6.1 Builder

| Condition | Action |
|---|---|
| A line is not valid JSON | Skip the line. Count it. Continue. |
| Latitude not in −90…90 or longitude not in −180…360 | Skip the item. Count it. (Longitude 180…360 is changed to −180…180.) |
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

- **Space background:** very dark lapis blue-black, with a fine and quiet star field.
- **Earth base map:** seas deep indigo, land warm umber, coasts and borders thin gilt lines, labels in a small serif font. The base map is quiet so that the markers are easy to see.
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

- Unit tests: date parsing (all precisions, BCE, deprecated rank), coordinate selection and validation, type-group classification (depth, ties, cycles in the P279 graph), era assignment, and tile thinning.
- Integration test: a small sample dump `builder/tests/fixtures/sample-dump.json` (approximately 50 real Wikidata items, including Moon and Mars items and BCE dates). The test runs `extract` and `tiles` and checks the PMTiles content.

### 8.2 JavaScript

- Unit tests (Vitest): filter expressions, slider scale, URL state parse and write.
- One end-to-end test (Playwright): open the site with the sample tiles, change the globe, move the slider, click a marker, and check the info panel.

## 9. Repository layout

```
histmap/
  builder/                  Rust workspace
    src/
    groups.toml
    tests/fixtures/sample-dump.json
  web/                      Vite + MapLibre site
    src/globes.js
  docs/superpowers/specs/
```

## 10. Licences and attribution

- Wikidata data is CC0.
- Wikipedia summaries and images have their own licences. The info panel shows the source link.
- OpenFreeMap data is © OpenStreetMap contributors (ODbL). Planetary base maps show their sources.
- The site has an "About" link with all attributions.
