# histmap web site

MapLibre globe with the markers from the builder (`../builder`). Live: https://histmap-1nn.pages.dev (Cloudflare
Pages, D1 and R2; see "Deploy" below). A push to `master` also publishes a build with the sample data on GitHub Pages
(`.github/workflows/deploy.yml`).
Design: `docs/superpowers/specs/2026-09-28-histmap-design.md`, section 5; search and hosting:
`docs/superpowers/specs/2026-12-13-sql-search-cloudflare-design.md`.

## Develop

```bash
cd web
npm install
npm run dev        # http://localhost:5173, uses public/sample/
npm run dev:data   # the same on the full set in public/data/ (not in git; see "Map data of the era styles")
npm test           # unit tests (Vitest)
npx playwright install chromium
npm run e2e        # end-to-end tests (Playwright, offline base map)
```

`public/sample/` is made from the builder's real sample fixture:
`wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/build-sample-tiles.sh'`.

## Countries tab

The tab is a set of static HTML pages that load no map code (`src/countries/`, `scripts/pages/`):

| Address | What it shows |
|---|---|
| `countries` | The list of 197 countries, the search and the next national votes |
| `country/<id>` | One country: the current situation, how it got here (five to eight turning points, most of them with a small map of the borders of that year), the armed groups, the outlook, the long term (population, fertility, AI and work, economy, climate), and the political parties with their aims |
| `compare` | A world map coloured by one of 14 numbers, up to four countries side by side, and a table to sort. The address keeps the choice: `compare?by=gdp&region=Europe&with=poland,germany` |
| `groups`, `group/<id>` | All armed groups by country; one page for each group that is active in more than one |
| `forecasts` | Each "likely" and "possible" statement as a sentence that will be right or wrong on a certain day, with a percentage, the results and the score |
| `states`, `state/<id>` | The list of 402 old states; one page for each: how it began and ended, a small map, and the countries that are on its land now |

`src/countries/site.js` makes a page from the files below as HTML text (`html.js`). The build (`scripts/pages/plugin.mjs`)
takes `countries.html` as the form and writes one file for each address, with its own title, link preview and canonical
address, and `sitemap.xml`, `robots.txt` and `404.html`. `npm run dev` makes the pages when you open them. So a page opens
without a script; the script adds the search, the pointer on the charts, the page `compare`, and it hides what is over
(`clock.js`). Old links `countries.html#poland` go to the new address. `HISTMAP_SITE` changes the address in the previews
and in the sitemap (default: the live site).

A country name of the today map opens its page; "Show on the map" goes back. On the maps of older years a click on a name or on the
land of a state opens the info panel with a link to its page (`src/state-panel.js`). The texts are static files in
`public/briefings/` (in git):

| File | Contents |
|---|---|
| `pages/<id>.json` | One country: texts, parties, seats, sources, and `asOf`, the day it was written |
| `history/<id>.json` | The turning points of one country: texts, own sources, and the small maps as SVG paths |
| `groups/<id>.json` | One armed group that is active in more than one country, and `groups/index.json`, the list |
| `forecasts.json` | The claims that we test later, how sure we are of each one (`p`), and their results |
| `states/<id>.json` | One old state, with its small map as SVG paths; `states/index.json`, the list; `states/map.json`, what a click on a name of an old border map opens |
| `world.json` | The world map as SVG paths (Natural Earth, Equal Earth projection) |
| `cards/<id>.jpg` | The pictures of the link previews (`npm run briefings:cards`; the build has no browser) |
| `index.json` | The list, the search words and the next votes (made from the pages) |
| `figures.json` | Population, GDP per person, inflation, unemployment, growth with forecast (World Bank, OECD) |
| `long-term.json` | Population, fertility rate and age from 1950 to 2100, users of generative AI, jobs that it can change, deaths in armed conflicts |

The page says so when its text is more than 180 days old, or when the vote that it calls the next one is over; events of
the calendar that are over do not show. **To keep the pages up to date**, `scripts/briefings/UPDATING.md` has the weekly
run (an AI agent does it, a person approves it):

```bash
npm run briefings:due                            # which pages are out of date, and the news since the last run
npm run briefings:renew -- france germany        # new source texts, a draft from the live page, and only what is new
npm run briefings:claims                         # which forecasts to test now, and new statements without a claim
npm run briefings:changes                        # what differs from the live site (origin/master)
```

`due` compares the leaders and the election dates on Wikipedia with `scripts/briefings/watch.json` (in git, the last look).
The run starts each week in the cloud and ends with a pull request. Its work files (source texts and proofs of the live pages) are on
the branch `claude/briefings-work`.
A run has at most 10 pages: the wrong ones first, then the oldest, so that each page gets its turn about every 24 weeks.
To write pages from nothing (all, or only some ids):

```bash
npm run briefings:figures                        # figures.json
npm run briefings:long-term                      # long-term.json
npm run briefings:dossiers -- france germany     # source text from English Wikipedia -> briefings-work/ (not in git)
npm run briefings:dossiers-long -- france germany   # the same for the armed groups and the long term
# an AI agent (or a person) writes briefings-work/drafts/<id>.json by the rules of scripts/briefings/WRITING.md
# a second one checks each draft by scripts/briefings/REVIEWING.md
# parties with too few aims: scripts/briefings/RESEARCHING.md (web search, party programmes, local Wikipedia);
#   the sources that it finds are in scripts/briefings/programmes/<id>.json (in git)
# armed groups: each statement gets the exact words of its source by scripts/briefings/PROVING.md
npm run briefings:quotes -- france germany       # is each statement proved, and is each quote in its source?
npm run briefings:finish -- france germany       # checks the drafts, writes the pages and index.json
```

`briefings:finish` refuses a draft with a leader, a party or a number that is not in its source text, a wrong seat sum,
or a text that is too long. It cannot check the meaning: a second reader must compare each draft with its dossier.
All countries at once take about 40 minutes of requests, because Wikipedia limits clients with no contact address (do
not put a personal address in `fetch.mjs`). The texts are based on Wikipedia (the aims of
many parties on programmes and news reports): they are under CC BY-SA 4.0.

**The histories** have their own files and sources, so the weekly run does not touch them. They need the full border set
(`npm run borders`, or `HISTMAP_BORDERS` = `public/data/borders` of another checkout):

```bash
npm run history:land                             # who held the land of each country in each year of the border data
npm run history:dossiers -- france germany       # source text from English Wikipedia -> briefings-work/history/
# an AI agent writes briefings-work/history/drafts/<id>.json by scripts/briefings/history/WRITING.md
# a second one checks each draft by scripts/briefings/history/REVIEWING.md
npm run history:finish -- --check france         # checks a draft and says which states its maps show
npm run history:look -- france                   # the small maps as a picture
npm run history:finish -- france germany         # writes public/briefings/history/<id>.json with the maps
```

`history:finish` refuses a year, a number or a name that is not in the sources, and a statement without a quote. The
border data has errors: the maps are illustrations, never a source for a text. Correct a wrong name of a legend in
`names.mjs`, and a wrong outline of today's country in `outlines.mjs` (Natural Earth; then `npm run history:outlines`).

**The old states** are in `scripts/old-states/list.txt`: the id, the name, the article, and the names of the border data that belong to it
(with years or a place, when one name means two states). A line with `~` has no page: a click opens its article. The weekly run does not
touch them:

```bash
npm run old-states:land                          # the land of each state in each year -> briefings-work/states/land.json
npm run old-states:dossiers -- sumer elam        # source text from English Wikipedia -> briefings-work/states/dossiers/
# an AI agent writes briefings-work/states/drafts/<id>.json by scripts/old-states/WRITING.md
# a second one checks each draft by scripts/old-states/REVIEWING.md
npm run old-states:finish -- --check sumer       # checks a draft and says which countries are on its land now
npm run old-states:finish                        # writes all pages, the list and the names of the map
```

Sources of `long-term.json` (all CC BY 4.0): UN World Population Prospects 2024 (medium projection), Microsoft AI Diffusion
and the Uppsala Conflict Data Program, from Our World in Data; ILOSTAT (employment by exposure to generative AI). The
Uppsala numbers of the running year are provisional. Many texts on the long term also use the country overviews of the
World Bank and the OECD.AI list of national AI policies.

## Build for production

The Cloudflare site is built by `npm run deploy` (see "Deploy" below): mode `data` with `VITE_SEARCH_API=/api`. To
build for an other static host:

```bash
VITE_DATA_BASE=https://<tiles-host>/ npm run build
```

- `VITE_SEARCH_API`: the URL of the search API (for example `/api`). When it is empty (the default), search uses
  `search.json` of the data directory, and item links (`#item=`) are off.

- `VITE_DATA_BASE`: the URL of the directory with `globes.json`, `groups.json` and the `.pmtiles` files
  (default `./sample/`).
- `VITE_EARTH_STYLE`: Earth base map style URL (default OpenFreeMap Positron; `none` = fallback grid).

Upload `dist/` to the static host. The tile host must allow range requests and CORS
(spec 2.3: methods GET/HEAD, headers `range` and `if-match`, exposed header `etag`).

### GitHub Pages

`.github/workflows/deploy.yml` runs the unit tests, builds the site and publishes `dist/` on GitHub Pages
(`https://<owner>.github.io/histmap/`) on each push to `master` that changes `web/`, and on a manual run
(Actions > Deploy to GitHub Pages > Run workflow). Set it up once: Settings > Pages > Source: "GitHub Actions".
The site shows the sample data (`public/sample/`). For the full set, put it on a tile host and set the repository
variables `VITE_DATA_BASE` and `VITE_BASEMAP_BASE` (Settings > Secrets and variables > Actions > Variables).

MapLibre v6 starts its web worker from a separate file. Vite bundles that worker
(`src/main.js` imports it with `?worker&url` and calls `setWorkerUrl`); do not remove this.
MapLibre 6 uses one worker (Safari: up to 3), so the tiles of an era change are parsed one after another; the
app sets half the logical processors, 1 to 4 (`src/workers.js`, `setWorkerCount`). On a 16-thread PC the era
changes took about half the time with 4 workers (2026-10-25, `docs/perf/2026-10-25-workers-buffer.md`).

## Search database (Cloudflare D1)

Place search and item links can go through `/api` (Pages Functions in `functions/`, D1 database). All `.pmtiles`
files come from R2 through `functions/data/[[path]].js`: Pages answers a Range request for a static asset with 200
and the whole file, and the app reads PMTiles files with range requests. The other data files stay static.
`wrangler.toml` holds the bindings (`DB`, `DATA`); it has no account id.

```bash
# 1. In WSL: the SQL files (git-ignored db-out/)
wsl -e bash -lc 'export CARGO_TARGET_DIR=$HOME/.cache/histmap-target; cd /mnt/c/Users/Jerem/Projects/histmap/builder && cargo run --release -q -- db --items $HOME/histmap-data/items.parquet --out /mnt/c/Users/Jerem/Projects/histmap/web/db-out'
npm run db:local -- --sql db-out --out db-out/histmap.sqlite   # optional: one SQLite file, sizes
npm run db:d1:local -- --sql db-out   # 2. load into the local D1 (.wrangler/state, git-ignored); prints rows written
npm run db:reads                      # 3. rows read per search (scripts/db/queries.json); exit 1 above 300
npm run dev:api -- --seed-r2          # 4. build (mode data, VITE_SEARCH_API=/api), local R2, http://localhost:5198
```

The local D1 data is kept for each `database_id` of `wrangler.toml`. After you change `database_id` (for example from
`local-placeholder` to the id of the real database), run `npm run db:d1:local -- --sql db-out` again: until then the
local D1 is empty. `db:d1:local` prints the rows written for one full load (5,694,802 on 2026-12-13); the D1 free plan
permits 100,000 rows written a day, so the remote load needs the Workers Paid plan (see `docs/deploy/cloudflare.md`).

`--seed-r2` puts every `.pmtiles` file of `public/data` (578 files, one `wrangler r2 bulk put`) into the local R2
bucket; it is necessary one time only, and again after the data changes (later: `npm run dev:api`, or
`npm run dev:api -- --no-build` to use the `dist/` that is there). `dev:api` writes `dist/_routes.json` from
`public/data`. `public/_routes.json` is the output for the full data set: after the set of root `.pmtiles` files
changes, run `node scripts/deploy/routes.mjs` (a unit test compares the two when `public/data` is there).

`dev:api` needs the full data in `public/data/`. In a git worktree you can make `public/data` a directory junction
to the data of the main checkout (`New-Item -ItemType Junction -Path public\data -Target <main>\web\public\data`).
**WARNING:** do not recursive-delete through the junction and do not delete files in it: they are the files of the
main checkout. To remove the junction, remove only the link: `cmd /c rmdir public\data`. While the junction is
there, each `vite build` copies the full data (about 1.9 GB) into `dist/`.

## Deploy (Cloudflare Pages, D1, R2)

```bash
npm run deploy             # dry run (the default): prints each step and command, runs nothing, changes nothing
npm run deploy -- --yes    # build, upload changed R2 files, pages deploy, check each R2 file through the site
```

The one-time steps (Workers Paid plan, login, D1, bucket, Pages project), the D1 load, the steps of the script and
the plan limits are in `docs/deploy/cloudflare.md`. The script removes the `.pmtiles` files only from `dist/data/` (never
through a link or junction), and keeps the last verified upload in the git-ignored `deploy-out/r2-manifest.json`.

## Base maps and Earth style

- `VITE_BASEMAP_BASE`: the URL of the directory with the planet base maps `<slug>.pmtiles`
  (default `./sample/basemaps/`, which has only Moon and Mars at zoom 0–2). See `../scripts/basemaps/README.md`.
- `VITE_EARTH_STYLE`: `atlas` (default, the site's own style on OpenFreeMap tiles), `none`, or a style URL.

## Era map styles

The Earth globe of the atlas has six era styles (`src/era-styles/`, one per era of the time slider). The
today era is the strategy map of Plan H; Plan I gives the five older eras (Ptolemaic, Mappa mundi, Blaeu,
Imperial, Pictorial) the same "map first" build, each in its own paper, sea pattern, lettering, drawings
and ornaments (spec `docs/superpowers/specs/2026-10-22-historical-strategy-map-design.md`):

- Terrain: every era reads the Natural Earth II raster (`terrain/ne2.pmtiles`, `src/era-styles/terrain.js`),
  toned to its paper, and the relief shading of the AWS Terrain Tiles over the fills. Without the raster the
  era shows on its paper; without the relief host the relief is flat. Neither gives a message.
- Borders: the app reads the border tiles (`borders/tiles/<year>.lines.pmtiles` and `<year>.areas.pmtiles`,
  keys `linesTiles` and `areasTiles` of `borders/index.json`) as vector sources (`borders-start`, `borders-end`,
  `borders-areas`); it does not read or cut the GeoJSON border files. When the snapshot of a shown source
  changes (a year or an era change), the new archive loads in a second source (id with the suffix `~n`) whose
  layers wait below the opaque background; the old borders and fills stay on screen until the new tiles are
  in, then the new layers move into place and the old source goes, in one frame (`src/border-swap.js`; no
  frame without borders). An empty source is made again in place. The archives read their byte ranges through
  an in-memory cache of 64 MB (`src/archive-cache.js`), so a revisit makes no request; the store keeps the
  last 32 archives open (and all archives of the border sources on the map) and removes the others from the
  pmtiles protocol. In idle time a prefetch (`src/border-prefetch.js`) puts raw byte ranges into that cache, at
  most 3 requests at once and 8 MB per shown era: first the start and end archives of the era buttons next
  to the shown era (areas before lines) with their tiles of the view, each followed by the glyph PBFs (the
  text layers shown at the zoom, all range files; they count against the 8 MB) and the GeoJSON files of that
  era's style (`src/style-assets.js` reads them from the built style), then the first 16 KB (header, root,
  metadata) of the archives of every other era button, and after all of them the same tiles of the view and
  style files for each of those buttons, the nearest era first, one button per idle time. The tiles of a view
  are about 0.1-0.3 MB per button; the glyphs load once a page, at most about 3 MB for all fonts (at zoom 2 and
  more, where the city names show). In idle time the drawings of the other eras are rasterised too, the
  nearest first (with the data saver on or above pixel ratio 2, only those of the next eras). So a click into
  any era, also a far one such as Antiquity from Today, finds its files. It pauses on a hidden page and does
  not run with the data saver on. The palette check of an areas archive reads its metadata after the source is set. The glyph
  PBFs of the page and the old-water file go through an in-memory cache (`src/request-cache.js`, the map's
  `transformRequest` and a protocol; the styles keep their URLs), so each loads at most once a page. A glyph
  range with no file (letters of other scripts in a name) fails there at once, with no request; MapLibre then
  draws those letters itself, as after a failed request.
- Speed (2026-10-25, after Plan K: 4 workers, 32 px tile buffer, prefetch of all eras; budget 1.25 x the
  today numbers; `npm run perf`, `docs/perf/2026-10-25-workers-buffer.md`): every era change at CPU 1x
  (first visits 72-164 ms, budget 208) and at NET20 (73-171 ms, budget 231) is in the budget, also the
  revisits, the year change (62 ms, budget 150), the NET20 cold load (at most 1432 ms, budget 1500), drag
  (144 fps) and the blank check (0 frames). Two cells can be over: the first Antiquity visit at NET20 (238 ms)
  when the click comes before the idle prefetch of that far era is done (about 1 s after the page shows; else
  about 175 ms), and the CPU 4x first visit of Blaeu (577, budget 556), where the rest of an era change is
  main-thread work (style, labels, drawing). The idle prefetch loads about 1.2-1.4 MB after the page shows.
  (Plan K alone, accepted 2026-10-23, had NET20 first visits up to 287 ms and 1x up to 253 ms.)
- Identity colours: each state has one colour in all eras (`src/era-styles/identity.js`: lineages, the modern
  states of `countries.js`, else a computed colour). The border tiler writes the colour into each area of the
  border tiles as `ic` (lowercase hex; absent for peoples and unclaimed land); the five older era styles turn
  `ic` into their fill, border band and opacity with `match` expressions (`identityPaint`; the today era keeps
  its name match), so nothing is painted at run time and the GeoJSON border files do not change. An era may
  change only the lightness and saturation of a colour (its `tone`, `areaOpacity`). The sea rule (`eraTone`'s `sea`
  option, `seaOpacity`): a colour that would read as the era's sea at the common opacity (France on the blue
  Pictorial sea, Argentina on the pale Imperial sea) gets a stronger tint, then darker steps if needed
  (Pictorial: the full poster tint, and darker steps only under a lower limit, `inkDeltaE`).
- Peoples: the peoples, cultures and tribal areas of the border data (`src/era-styles/peoples.js`) get no
  fill, only the terrain.
- Old water: the five older eras paint drained, silted and reclaimed land as water while the end year of the
  range is in the water years of the area (`src/era-styles/old-water.json`, [scripts/coasts/README.md](scripts/coasts/README.md)).
- Historical provinces (Plan J): the five older styles draw the provinces of four states in the border snapshots (spec
  `docs/superpowers/specs/2026-10-26-historical-provinces-design.md`): Rome (241 BCE to 698 CE), China (the Han from 106
  BCE, the Jin, Tang, Song, Yuan, Ming and Qing, up to 1916), the Holy Roman Empire (the stem duchies 936 to 1190, the ten
  circles 1500 to 1806) and the Ottoman Empire (eyalets and vilayets, 1393 to 1918): faint lines between the provinces and
  their names (Aegyptus, Swabian Circle, Damascus, Sichuan; in capitals in the Ptolemaic style, in italics in the others).
  A solid line follows an open source (an OpenHistoricalMap shape, CC0, or a boundary line of the Ancient World Mapping
  Center, ODbL); a dotted line is only approximate: the build computes it between the capitals, or takes it from a group
  of modern provinces (Natural Earth). The lines show from zoom 3. A name shows from the first zoom (4 to 8) at which its
  text, in the lettering of the style, has room: at most 5 % of the text on the land of another area of the border data (a
  neighbour state, a people, unclaimed land); the build writes one such zoom for each lettering (`fz_ptolemaic`,
  `fz_mappa`; the later styles use that of Mappa); at zoom 4 only the provinces of 40,000 km2 and more. The names are
  placed before the city and country names. Each line and each name point lies inside the area of the state in that
  snapshot of the border data (the units of the Holy Roman Empire lie across the borders of its states). The province
  build (`npm run historical-provinces -- --out public/data`, `scripts/historical-provinces/`) reads one table for each
  state (`states/*.json`) and divides the area of the state in each snapshot between its provinces on a grid. It writes
  `borders/<year>.provinces.json`, and the border tiler puts those features into the lines archive of that year (key
  `provinces` of `borders/index.json`). So the layers read the `borders-end` source, and the swap of the border sources
  (`src/border-swap.js`) moves them with the borders. Run the build after the border build and again after every border
  rebuild (step 1b below). Speed of the Roman provinces (2026-10-27, `docs/perf/plan-j.md`): no cell of the speed batch
  is more than 15 % slower than without provinces in the same session.
- Quiet markers in all eras: smaller, fainter markers at low zoom, labels by importance, no marker label for
  the states (`states.json`) and, below zoom 7, the languages (`languages.json`); the marker labels sit below
  the city and country names. Each era keeps its own marker colours. The province items get no marker label
  either: in the today era (`provinces.json`) and, for the Roman province items, in the older eras
  (`historical-provinces.json`, loaded like `states.json`; a failed load leaves the labels). The province names on
  the map are the modern provinces in the today era and the historical provinces in the older styles (above).

The colour fixtures and the neighbour repairs of the computed colours are made from the full border set
(`public/data/borders/`). After a border rebuild, run them again and commit the changed files
(`test/fixtures/colours/`, `src/era-styles/colour-repairs.json`). Run `repair.mjs` again also after any change
to the lineages in `src/era-styles/identity.js` (`LINEAGES`, `LINEAGE_NAMES`, `NAME_LINEAGE`, `RULER_LINEAGE`):
they decide which names take a computed colour, and so which computed colours need a repair.

```bash
cd web
node scripts/colours/extract.mjs && node scripts/colours/repair.mjs
```

## Map data of the era styles

The era styles read their own data next to the markers (`VITE_DATA_BASE`): border snapshots and their tiles (with the
historical provinces), city names, province names and lines of the today era, the state and
language lists and the terrain raster. The full set goes to `public/data/`
(ignored by git); the sample in `public/sample/` is in git. Each step reads the output of the steps
before it, so build them in this order (details and options in each script's README):

```bash
cd web
# 1. Borders: the snapshots of all years and their tiles (PMTiles archives with the identity colour;
#    about 11 minutes for the tiles; scripts/borders/README.md)
npm run borders -- --out public/data --cache ../../histmap-borders-cache
# 1b. Historical provinces: the provinces of four old states (lines and names); reads the borders and tiles
#     again the lines archives of the years it changes (scripts/historical-provinces/README.md); run it again after
#     every border rebuild
npm run historical-provinces -- --out public/data
# 2. Cities: the city names per year; reads the borders (scripts/cities/README.md)
npm run cities -- --out public/data
# 3. Provinces: the province names and lines of the today era; reads the borders (scripts/provinces/README.md)
npm run provinces -- --out public/data
# 4. States and languages: the items without a marker label in the quiet look (all eras); the states
#    read the cities (scripts/cities/README.md)
npm run states -- --out public/data
npm run languages -- --out public/data
# 5. Terrain: the painted world raster of all eras, in WSL (scripts/terrain/README.md)
wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/web/scripts/terrain/build.sh'
```

For the sample, use `--out public/sample --bbox -12,34,42,62` in steps 2-4 (the borders and the terrain
have their own sample commands in their READMEs). The province build of the sample (step 1b) has no `--bbox`:
`npm run historical-provinces -- --out public/sample` (run it after the sample border build: the sample has the
snapshots 117, 1500, 1783 and 1900, and this command adds their provinces). The relief of the eras is not built: the style reads
the Terrain Tiles of AWS Open Data at run time. The old coasts of the older eras (`src/era-styles/old-water.json`)
are built into the app, not into the data folder: `npm run coasts` (scripts/coasts/README.md). After a change
to the identity colours, `npm run borders:tiles -- --out public/data` tiles the present border set again
(no border rebuild). To run the dev server on the full set: `npm run dev:data` (the settings are in `.env.data`).
