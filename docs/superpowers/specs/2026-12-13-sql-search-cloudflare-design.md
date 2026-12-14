# SQL search and item details, hosted on Cloudflare — design

Date: 2026-12-13. Status: draft for the user's approval.

Starting point: `main` after the open work of branch `proof-optimal-thinning` (the client search feature
`web/src/search.js`, `web/scripts/search/`, `search.json`, the other web changes and the Lean thinning work) is
committed and merged (user's answer, 2026-12-13). This design builds on that search code.

## 1. Intent

histmap is a static site today: no server, no database. The user wants two things:

1. Put the site on the internet, on Cloudflare (Pages for the site, R2 for large files).
2. Put the data for **search** and for the **item panel** into an SQL database (Cloudflare D1), and let the app
   ask the database through two small API calls.

Why: search today covers only the 25,000 most important items (`web/public/data/search.json`, 1.7 MB, downloaded
whole and searched in the browser), but the builder has 1,423,699 items. A small church or a minor battle is not
found unless its marker is already on the screen. With the database, search covers every item on every globe, and
the browser no longer downloads the 1.7 MB list.

The item panel stays as it is (heading, dates, group, Wikipedia summary and link). The user said the panel is good;
its data goes into SQL so that the panel does not depend on a loaded tile.

## 2. Goals

1. Search finds any of the 1.42 million items by its name (label) or its Wikipedia title, accent- and
   case-insensitive, prefix matches while the user types, ranked so that important items come first.
2. Search works on the current globe (Earth, Moon, Mars, …), not only on Earth.
3. One API call returns the panel data of one item by its QID.
4. The site, the tiles and the API run on Cloudflare: Pages (site + Functions), R2 (files above the Pages limit),
   D1 (database).
5. Local work stays as it is: `npm run dev` (sample) and `npm run dev:data` work with no Cloudflare account and
   no network to Cloudflare.
6. One command builds the database file from `items.parquet`; one command loads it into D1; one command deploys.

## 3. Non-goals

- No new panel fields. No Wikidata descriptions, aliases, or links between items.
- No copy of the Wikipedia summaries in the database: the panel keeps its call to the Wikipedia summary API.
- No change to the map tiles, borders, basemaps, styles or speed work. Tiles stay PMTiles files.
- No user accounts, no writes from the browser, no analytics.
- No custom domain (the user has none); the site uses its `*.pages.dev` address.

## 4. Anti-goals (a failure even if it works)

- The map gets slower: first view, era change or drag time worse than the numbers in `docs/perf/`.
- The free D1 read limit is used up by normal use, so the fallback becomes the usual state (see the read budget in
  7.1).
- Search gets worse for the things it finds today: cities, provinces, country names and visible markers must still
  come first and still work with no network to the API.
- Search becomes unusable when the API is down or the free-plan limit is reached: the app must fall back to the
  local search (loaded cities, provinces, countries, visible markers) with no error on the screen.
- The deploy needs the user's credentials in the repo, or a secret in any committed file.
- The database or the deploy sends personal data anywhere.

## 5. Constraints (facts found in the project and in Cloudflare's limits)

- Item source: `~/histmap-data/items.parquet` in WSL (49 MB, 1,423,699 items, Earth 1,420,393). Fields
  (`builder/src/model.rs` `Item`): qid u32, title, label, lat, lon, globe u32, start_year, end_year, group u8,
  importance u16. The group and the globe slug come from `groups.toml` / `globes.toml` through the builder, as for the
  tiles (`builder tiles`). The Rust builder runs only in WSL.
- Panel fields today (`web/src/panel-model.js`, `openItem` in `web/src/main.js`): qid, label, title, s, e, g, plus
  lat/lon for the camera. Search result fields today (`parseSearchIndex` in `web/src/search.js`): qid, name, title,
  lat, lon, s, e, g, i.
- Data folder: `web/public/data`, 1.9 GB, 1,165 files. 6 files are larger than 25 MiB (`earth.pmtiles` 298 MB and the
  basemaps of Mercury, Moon, Venus, Ganymede, Europa). The largest border file is 5.5 MB.
- Cloudflare Pages: at most 25 MiB for each file, 20,000 files for each deploy. Static requests are free and have no
  count limit.
- Cloudflare R2: 10 GB storage free, no download cost. Public access through a custom domain (cached by Cloudflare)
  or through `r2.dev` (rate-limited, for development only). Range requests work.
- Cloudflare D1: SQLite with FTS5. Free plan: 500 MB for each database, 5 GB in total, 5 million rows read each day.
  Workers paid plan (5 USD a month): 10 GB for each database, 25 billion rows read each month.
- D1 rows written: Workers Free plan 100,000 a day (enforced since 2026-09-01); Workers Paid plan 50 million a month
  included. One full load writes 5,694,802 rows (measured locally with `npm run db:d1:local`, 1,423,699 items: items
  + 2 indexes = 4,271,097, FTS 1,423,699; the FTS5 shadow-table writes are not in the local count, so remote can be
  about 7.2 million). `schema.sql` drops the tables, so every data update reloads all rows. So the Workers Paid plan
  (5 USD a month) is REQUIRED before the first remote D1 load; the free plan cannot load the database.
- Pages Functions are Workers: free plan 100,000 requests a day.
- No `wrangler` on the PC now; it comes as a dev dependency of `web/`. Login (`wrangler login`) is the user's action.

## 6. Approaches considered

- **A. Pages + R2 + D1 with two API calls (chosen by the user).** One call for each search, all items, fast. Cost:
  Workers Paid plan, 5 USD a month (one full D1 load writes about 5.7 million rows; the free plan permits 100,000
  rows written a day; see section 5).
- **B. One SQLite file on R2, read by the browser with range requests (sql.js-httpvfs or similar).** No server, no
  D1 limits, free; but 3 to 6 requests one after the other for each search (0.3 to 1 s), a 1 MB WASM engine, and
  libraries with little maintenance.
- **C. Other host with Postgres (Vercel + Neon or similar).** More parts, and free plans limit the traffic of 1.9 GB of
  tiles. Rejected.

## 7. Design

### 7.1 Database

One SQLite database, made offline, loaded into D1.

```sql
CREATE TABLE items (
  rid   INTEGER PRIMARY KEY,   -- row order: 1 = most important item (importance desc, then qid)
  qid   INTEGER NOT NULL UNIQUE, -- Wikidata number without "Q"
  globe TEXT    NOT NULL,      -- globe slug, as in globes.json ("earth", "moon", ...)
  label TEXT    NOT NULL,      -- name shown (label, else title)
  title TEXT    NOT NULL,      -- English Wikipedia title (for the summary and the link)
  lat   REAL    NOT NULL,
  lon   REAL    NOT NULL,
  s     INTEGER,               -- start year, NULL when undated
  e     INTEGER,               -- end year, NULL when open or undated
  g     INTEGER NOT NULL,      -- group index, as in groups.json and the tiles
  i     INTEGER NOT NULL       -- importance, as in the tiles
);
CREATE VIRTUAL TABLE items_fts USING fts5(
  label, title, content='items', content_rowid='rid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
```

- Read budget (Claude's call, after the builder check): D1 counts rows read. A short prefix such as "ch" can match
  tens of thousands of rows, so a query that sorts all matches by importance can use the free 5 million reads a day
  in a few hundred searches. Rows are therefore stored in importance order (`rid`), and the search reads FTS matches
  in `rowid` order with `LIMIT`, so it stops after the first matches. Exact-name matches come from a second, indexed
  lookup. The build measures `rows_read` for a fixed set of test queries (2-, 3- and 5-letter prefixes, common
  words) on local D1 and fails above a limit set in the plan (target: at most a few hundred rows a search).
- The values are the same values the tiles carry for the same item (`builder/src/tiles.rs` properties), so a
  panel opened from search and a panel opened from a marker show the same data.
- `title` is stored only when it differs from `label`? Builder's call: store both, or store `title` NULL when equal,
  if the size estimate in 7.5 needs it.

### 7.2 Build of the database

- A new builder subcommand in Rust: `builder db --items items.parquet --out <dir>`. It reuses the classification
  and globe mapping of `builder tiles`, so groups and globes cannot drift from the tiles.
- Output: `histmap.sqlite` (for local tests and for the local API) and the SQL text that `wrangler d1 execute
  --file` loads (D1 limits the size of one statement and one file; the builder splits the inserts into batches and,
  if needed, into several files).
- An optional local API mode (`npm run dev:api`: Vite build + `wrangler pages dev` with local D1 from the same
  files) lets the user try the real API on the PC. `npm run dev` and `npm run dev:data` keep using `search.json`.
- A script in `web/scripts/db/` (Node) loads the files into D1 (local or remote, by a flag) and checks the row count.

### 7.3 API (Pages Functions, `web/functions/api/`)

- `GET /api/search?q=<text>&globe=<slug>&limit=<n>` → `[{ qid, name, title, lat, lon, s, e, g, i }, ...]`, the same
  shape that `parseSearchIndex` makes today. Rules: `q` is normalized like `normalizeQuery`; fewer than 2 letters →
  empty list; the last word is a prefix match; order by FTS rank and importance (exact name first, then prefix, then
  importance); `limit` default 10, at most 25. Bad input → 400 with a short JSON error, never a stack trace.
- `GET /api/item/<qid>` → `{ qid, name, title, lat, lon, s, e, g, globe }` or 404.
- Answers carry `Cache-Control` so that Cloudflare's cache and the browser keep them (the data changes only at a
  new deploy); the deploy changes a version value in the query or the path so old answers are not used.
- Only parameterized SQL; FTS query text is escaped (quotes, operators) so user text cannot change the query.

### 7.4 App changes (`web/src`)

- `search.js` / `main.js`: the global index comes from `/api/search` when the API is configured
  (`VITE_SEARCH_API`, set for the deploy build), with a short debounce and cancel of the older request while the
  user types. The local sources (cities, provinces, country names, visible markers) stay and merge with the API
  results as today. When the API is not configured (dev, tests) the app uses `search.json` as today. When the API
  fails or is slow (time limit), the app shows the local results only, with no error.
- Search on other globes: the API call sends the current globe; the local fallback stays Earth-only as today.
- Panel: unchanged for a marker click. For a search result the API answer already has the panel fields.
  `/api/item/<qid>` is used for an item link: a new hash key `item=Q123` opens the panel of that item and moves the
  camera to it. (Claude's call: without a user of `/api/item`, the call has no reason to exist; a link to one item is
  the natural user.)

### 7.5 Size and plan check

Before the first load, the build prints the SQLite file size and the FTS index size. Estimate: 1.42 million rows ×
about 100 bytes + FTS index ≈ 300–600 MB. Cheap size cuts that change nothing for the user are fine (NULL title when equal
to the label). If the file is still above 500 MB, the deploy notes say that the Workers paid plan is needed (user's
answer); the index is not made smaller for this reason.

### 7.6 Hosting

- Pages project for `web/dist` (Vite build) plus `web/functions`.
- All `.pmtiles` files (globes, basemaps, `terrain/ne2.pmtiles`, the 528 border archives in `borders/tiles/`): in R2.
  The other data files (JSON, fonts, …) stay in the Pages deploy (free static requests). Why all `.pmtiles` files and
  not only the files above 25 MiB: Pages answers a Range request for a static asset with 200 and the whole file, never
  206 (Cloudflare docs: Pages "serving pages" and Workers static-assets limits), and the app reads every `.pmtiles`
  file with range requests (ruling R7). The user has no domain on Cloudflare (answer 2026-12-13), and `r2.dev` is for
  development only, so a Pages Function with an R2 binding (`functions/data/[[path]].js`) serves these files at the
  same paths (`/data/earth.pmtiles`, `/data/borders/tiles/<year>.lines.pmtiles`, …), with HTTP range requests (206,
  `Content-Range`, `Accept-Ranges`, `ETag`, `If-Range`) and the Cache API in front. The Function serves only keys
  `<seg>(/<seg>)*.pmtiles` (at most 4 segments of `[A-Za-z0-9_.-]`, no `.` or `..`). `_routes.json` sends `/api/*`,
  `/data/basemaps/*`, `/data/terrain/*`, `/data/borders/tiles/*` and one rule for each root `data/*.pmtiles` file to
  the Functions (Pages limit: 100 rules); `scripts/deploy/routes.mjs` makes it from the data folder, and the deploy
  writes it again into `dist/` before each deploy. The app URLs do not change. Risk: each range request is a Function
  request; the free plan has 100,000 a day. The Workers paid plan (10 million a month included) removes this risk; the
  user accepts that plan if the database is above 500 MB (answer 2026-12-13), and the deploy notes tell the user to
  take it also if the request count gets near the free limit.
- A deploy script (`npm run deploy` in `web/`): build, check that no file in the Pages output is above 25 MiB,
  upload the `.pmtiles` files to R2 only when changed and remove them from `dist/`, `wrangler pages deploy`. Nothing in the repo holds an account id or a
  token; `wrangler` reads the user's login.
- Each publish step to Cloudflare is done only after the user says so (push/publish rule). The plan includes the
  real steps (create D1, load, create R2 bucket, upload, deploy) as tasks that wait for the user's word, and starts
  them with a small spike on real D1 (FTS5 external-content table and its `rebuild`, import of a 50,000-row batch
  within D1's statement and time limits) before the full load. `wrangler login` is the user's action.

### 7.7 Tests

- Builder: unit test that `builder db` writes the same group, globe, dates and importance as the tiles for the
  sample items; FTS finds an item by a prefix and with/without accents.
- API: unit tests of the query building and the input checks (Vitest, with a local SQLite or Miniflare/wrangler
  local D1).
- App: unit tests for the merge and the fallback (API ok, API error, API slow, no API configured); e2e (Playwright)
  keeps passing with no API (sample data), plus one e2e with a stubbed `/api/search`.
- Speed: the `docs/perf/` load and era runs show no change (the search path is not on the first-view path).

## 8. Answers from the user (2026-12-13)

1. Open work on `proof-optimal-thinning`: commit it, then merge it to `main`; this work starts from there.
2. No domain on Cloudflare: the R2 files go through a Pages Function (7.6; since ruling R7: all `.pmtiles` files).
3. If the database is above the free 500 MB: take the Workers paid plan (5 USD a month), not a smaller index.

## 9. Left to the builder

The exact ranking formula, the debounce and time-limit values, the batch size of the SQL load files, the per-file
data map or the base-URL split, and the cache version scheme.
