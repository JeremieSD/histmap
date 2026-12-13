# SQL Search and Cloudflare Hosting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search over all 1.42 million items and the item panel data come from a D1 (SQLite) database through two Pages Functions, and the whole site runs on Cloudflare Pages + R2.

**Architecture:** `builder db` (Rust, WSL) writes the database as SQL text files from `items.parquet`. A Node script makes a local SQLite file from them (size check, tests, local D1); `wrangler` loads the same files into D1. Pages Functions in `web/functions/` answer `/api/search` and `/api/item/<qid>` and serve the six files above 25 MiB from R2 with range requests. The app asks the API while the user types and merges the answer with its local search; with no API or an API failure it works as today.

**Tech Stack:** Rust (builder, existing crates only), Node 26 (`node:sqlite` with FTS5, checked), Vitest, Playwright, Cloudflare Pages Functions, D1, R2, `wrangler` 4.x (dev dependency, exact version pinned at install).

**Spec:** `docs/superpowers/specs/2026-12-13-sql-search-cloudflare-design.md`

## Global Constraints

- Panel unchanged: no new panel fields, no copy of Wikipedia summaries in the database (spec 3).
- Row values equal the tile values for the same item (`builder/src/tiles.rs` `encode_tile`): `label` = label, `title` = title, `s` only when the start year exists, `e` only when `s` exists, `g` = group, `i` = importance.
- Search: under 2 letters → empty list; `limit` default 10, at most 25; bad input → HTTP 400 with `{ "error": "<short text>" }`, never a stack trace.
- Read budget: search reads FTS matches in `rowid` order with `LIMIT` (rows stored by importance desc, then qid). Target: at most 300 rows read for each search (Task 6 measures it).
- No account id, token or secret in any committed file. `database_id` and the bucket name may be committed (they are not secrets). `wrangler login` is the user's action.
- Nothing is published to Cloudflare and nothing is pushed to GitHub without the user's word in chat (Task 8 waits for it, step by step).
- `npm run dev`, `npm run dev:data`, all current unit and e2e tests keep working with no Cloudflare account and no network.
- No change to tiles, borders, basemaps, styles or the first-view path; the perf numbers in `docs/perf/` must not get worse.
- Files keep LF line ends. Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The Rust builder runs only in WSL: `wsl -e bash -lc 'export CARGO_TARGET_DIR=$HOME/.cache/histmap-target; cd /mnt/c/Users/Jerem/Projects/histmap-wt/sql-search/builder && cargo test --release -q'`.
- Never stop node processes that this work did not start; dev servers for this work use ports 5197–5199.

## Review Focus

1. Search text with FTS5 syntax (`"`, `*`, `-`, `:`, `(`, `AND`, `NEAR`, a lone `^`) must never cause a 500 or a different query; it is treated as plain words. Test in Task 3.
2. Fast typing: an older API answer that arrives after a newer one must not replace the newer results. Test in Task 5.
3. A Range request at or past the file end, a suffix range (`bytes=-500`) and a request with no Range header on the R2 path must answer like a static host (416 / 206 / 200). Test in Task 4.
4. Names with accents, non-Latin scripts and one-letter words ("Château d'If", "Ō", "Москва") are found by the same query typed without accents. Test in Task 2.
5. `#item=Q123` with a QID that does not exist, or with the API missing, opens nothing and shows no error. Test in Task 5.

---

## File Structure

- `builder/src/db.rs` (new): `builder db` — rows from items, SQL text files.
- `builder/src/main.rs`, `builder/src/lib.rs`: new subcommand / module.
- `builder/tests/db.rs` (new).
- `web/functions/_lib/search-sql.js` (new): pure query text building, shared by the API, the tests and the reads check.
- `web/functions/api/search.js`, `web/functions/api/item/[qid].js` (new): Pages Functions on `env.DB`.
- `web/functions/data/[[path]].js` (new): R2 range server for the large files.
- `web/public/_routes.json` (new): Function routes only for `/api/*` and the six large files.
- `web/scripts/db/local.mjs` (new): SQL files → `histmap.sqlite` (node:sqlite) + size report.
- `web/scripts/db/reads.mjs` (new): rows-read check on local D1.
- `web/scripts/deploy/deploy.mjs` (new): build check, R2 upload of changed large files, Pages deploy.
- `web/src/search-api.js` (new): client for the API (debounce-free, cancel, time limit, stale-answer guard).
- `web/src/main.js`, `web/src/hash.js`, `web/src/config.js`: wiring, `item=` key, `SEARCH_API`.
- `web/wrangler.toml` (new), `web/package.json`: scripts, `wrangler` dev dependency.
- `web/test/unit/helpers/fake-d1.js` (new): D1-shaped wrapper over `node:sqlite` for unit tests.
- `web/README.md`, `builder/README.md`, `docs/deploy/cloudflare.md` (new): commands and the user's steps.

---

### Task 1: `builder db` writes the database as SQL files

**Files:**
- Create: `builder/src/db.rs`, `builder/tests/db.rs`
- Modify: `builder/src/main.rs` (new `Cmd::Db`), `builder/src/lib.rs` (`pub mod db;`), `builder/README.md` (one section)

**Interfaces:**
- Consumes: `store::read_items(&Path) -> Result<Vec<Item>>`, `Globes::load(&Path)`, `Globes::slug_and_name(u32) -> (String, String)`.
- Produces: `pub struct DbOptions { items: PathBuf, out_dir: PathBuf, globes: PathBuf, batch: usize }`; `pub fn run(o: &DbOptions) -> Result<DbReport>`; `#[derive(Serialize)] pub struct DbReport { items: u64, files: Vec<String>, by_globe: BTreeMap<String, u64> }`. Output directory content (later tasks rely on it):
  - `schema.sql` — exactly the schema below.
  - `items-0001.sql`, `items-0002.sql`, … — `INSERT INTO items VALUES (...),(...);` statements of `batch` rows each (default 2,000), at most 50,000 rows a file.
  - `fts-0001.sql`, … — `INSERT INTO items_fts(rowid, label, title, globe) SELECT rid, label, COALESCE(title, label), globe FROM items WHERE rid BETWEEN a AND b;` one statement for each 50,000 rows (no `rebuild`: one huge statement can pass D1's time limit).
  - `report.json` — the `DbReport`.

Schema (`schema.sql`, verbatim):

```sql
DROP TABLE IF EXISTS items_fts;
DROP TABLE IF EXISTS items;
CREATE TABLE items (
  rid   INTEGER PRIMARY KEY,
  qid   INTEGER NOT NULL UNIQUE,
  globe TEXT    NOT NULL,
  label TEXT    NOT NULL,
  title TEXT,
  norm  TEXT    NOT NULL,
  lat   REAL    NOT NULL,
  lon   REAL    NOT NULL,
  s     INTEGER,
  e     INTEGER,
  g     INTEGER NOT NULL,
  i     INTEGER NOT NULL
);
CREATE INDEX items_globe_norm ON items (globe, norm, rid);
CREATE VIRTUAL TABLE items_fts USING fts5(
  label, title, globe UNINDEXED,
  content='items', content_rowid='rid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
```

Rules: `rid` = 1-based position after sort by `importance` desc, then `qid` asc. `title` is NULL when equal to `label`. `norm` = label in NFD, combining marks (U+0300–U+036F) removed, lower case, trimmed — the same as `normalizeQuery` in `web/src/search.js`. `e` is NULL when `s` is NULL (as the tiles). SQL text escaping: single quotes doubled; reals with at most 5 decimals. An item with no group → error (as `tiles::run`).

Note: `globe UNINDEXED` means the globe filter is applied after the FTS match on joined rows. If Task 6 shows too many rows read for small globes, change `globe` to an indexed FTS column and add `globe:<slug>` to the MATCH (record the change in the plan's Result).

- [ ] **Step 1: Write failing tests in `builder/tests/db.rs`**
  - `db_rows_match_tile_values`: for the sample items (`tests/fixtures`, as `tests/sample.rs` uses), every row (parsed back from the SQL text) has the same `label`, `title` (NULL rule), `s`, `e`, `g`, `i`, globe slug as the item; `e` is NULL when `s` is NULL.
  - `db_rid_is_importance_order`: rid 1 has the highest importance; ties by smaller qid.
  - `db_norm_strips_accents`: `"Château d'If"` → `"chateau d'if"`; `"Ōsaka"` → `"osaka"`.
  - `db_files_split`: with `batch = 2` and 5 items: 3 INSERT statements, one `fts-0001.sql` with `BETWEEN 1 AND 5`.
  - `db_quotes_escaped`: label `O'Brien's Tower` gives `'O''Brien''s Tower'`.
  - `db_schema_loads`: not in Rust (Task 2 loads it in SQLite).
- [ ] **Step 2: Run** the WSL cargo test command (Global Constraints). Expected: FAIL (no `db` module).
- [ ] **Step 3: Implement** `db.rs` and `Cmd::Db { items, out, globes (default "globes.toml"), batch (default 2000) }`; print the report JSON on stdout like `Cmd::Tiles`. Normalization: implement NFD fold without a new crate only if exact; otherwise add `unicode-normalization` (small, widely used) — the implementer chooses and says why in the report.
- [ ] **Step 4: Run** the tests. Expected: all pass, and the old 80 tests still pass.
- [ ] **Step 5: Commit** `builder db: write the search database as SQL files`.

---

### Task 2: Local SQLite file and the shared query module

**Files:**
- Create: `web/scripts/db/local.mjs`, `web/functions/_lib/search-sql.js`, `web/test/unit/helpers/fake-d1.js`, `web/test/unit/search-sql.test.js`, `web/test/fixtures/db/` (output of `builder db` on the sample items, committed; small)
- Modify: `web/package.json` (`"db:local": "node scripts/db/local.mjs"`)

**Interfaces:**
- Consumes: Task 1 output directory.
- Produces:
  - `node scripts/db/local.mjs --sql <dir> --out <file.sqlite>`: runs `schema.sql`, all `items-*.sql`, all `fts-*.sql` in name order in one transaction each file; prints `{ items, bytes, ftsBytes }` (FTS size from `dbstat` if available, else omitted). Exit 1 if `count(*)` differs from `report.json`.
  - `search-sql.js` exports:
    - `normalizeQuery(text: string): string` — same rules as `web/src/search.js` (import it from there is not possible from Functions; copy the 5-line body and add a unit test that both give the same output for 20 strings).
    - `ftsMatch(q: string): string | null` — words = normalized text split on anything that is not a letter or digit (`/[^\p{L}\p{N}]+/u`); empty → null; each word double-quoted (`"word"`), the last word as a prefix (`"word"*`), joined with spaces (FTS5 implicit AND). No other FTS syntax can come through.
    - `SEARCH_SQL`: `SELECT i.qid, i.label AS name, COALESCE(i.title, i.label) AS title, i.lat, i.lon, i.s, i.e, i.g, i.i FROM items_fts f JOIN items i ON i.rid = f.rowid WHERE items_fts MATCH ?1 AND i.globe = ?2 ORDER BY f.rowid LIMIT ?3`
    - `EXACT_SQL`: `SELECT <same columns> FROM items i WHERE i.globe = ?1 AND i.norm = ?2 ORDER BY i.rid LIMIT 5`
    - `ITEM_SQL`: `SELECT i.qid, i.label AS name, COALESCE(i.title, i.label) AS title, i.lat, i.lon, i.s, i.e, i.g, i.globe FROM items i WHERE i.qid = ?1`
    - `async function searchItems(db, { q, globe, limit }): Promise<Row[]>` — `db` is D1-shaped (`db.prepare(sql).bind(...args).all() → { results }`); runs EXACT then SEARCH, exact rows first, no duplicate qid, at most `limit`.
  - `fake-d1.js`: `fakeD1(sqlitePath | ':memory:')` → D1-shaped object over `node:sqlite` (`prepare/bind/all/first`), for tests only.

- [ ] **Step 1: Failing tests** in `search-sql.test.js` (load `test/fixtures/db` into `:memory:` through `local.mjs`'s exported `loadSqlDir(db, dir)`):
  - `ftsMatch('Château d\'If')` → `'"chateau" "d" "if"*'`; `ftsMatch('  ')` → `null`; `ftsMatch('a" OR 1 NEAR(x) -y *:^')` → only quoted words, and running it in SQLite does not throw.
  - Review Focus 4: an item labelled `Москва` is found by `моск`; `Château d'If` by `chateau d`; `Ōsaka` by `osa`.
  - exact name first: a less important item whose norm equals the query comes before a more important prefix match.
  - globe filter: a Moon item is not in Earth results.
  - `limit` respected; no duplicate qid between exact and FTS rows.
  - `normalizeQuery` equals `web/src/search.js` `normalizeQuery` for 20 sample strings.
  - `local.mjs` on the fixture: item count equals `report.json`.
- [ ] **Step 2: Run** `npx vitest run test/unit/search-sql.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Make the fixture with the Task 1 command on the builder sample items (record the command in `web/test/fixtures/db/README.md`); add two hand-made rows (Москва, Château d'If) to the fixture only if the sample has none — as a separate `items-9999.sql` + matching `fts-9999.sql`, and say so in the fixture README.
- [ ] **Step 4: Run** the test file and the full unit suite. Expected: PASS, nothing else changes.
- [ ] **Step 5: Commit** `Search SQL module and local SQLite build`.

---

### Task 3: API Functions `/api/search` and `/api/item/<qid>`

**Files:**
- Create: `web/functions/api/search.js`, `web/functions/api/item/[qid].js`, `web/test/unit/api.test.js`

**Interfaces:**
- Consumes: `searchItems`, `ITEM_SQL` (Task 2); `fakeD1`.
- Produces (HTTP contract the client relies on):
  - `GET /api/search?q=&globe=&limit=` → 200 `[{ qid, name, title, lat, lon, s, e, g, i }]` (JSON numbers/null), header `Cache-Control: public, max-age=86400`. `q` under 2 letters after normalize → 200 `[]`. Missing or bad `globe` (not `/^[a-z0-9-]{1,40}$/`) → 400. `limit` not an integer 1..25 → 400; absent → 10. `q` longer than 100 characters → 400.
  - `GET /api/item/<qid>` (`qid` digits, or `Q` + digits) → 200 `{ qid, name, title, lat, lon, s, e, g, globe }` with the same cache header; unknown → 404 `{ "error": "not found" }`; bad → 400.
  - Any thrown error → 500 `{ "error": "internal" }` (message logged with `console.error`, not returned).
  - `onRequestGet({ request, env, params })` per Pages Functions; `env.DB` is the D1 binding.

- [ ] **Step 1: Failing tests** in `api.test.js` calling the exported `onRequestGet` with `new Request(...)` and `env = { DB: fakeD1(...) }`:
  - happy path search returns the fixture's top item first for its own prefix; JSON shape exactly the keys above.
  - Review Focus 1: `q` = `"`, `*`, `NEAR(a b)`, `^`, `a:b`, `(x`, `AND` each → 200 (list, maybe empty), never 500.
  - 400 cases: no globe, `globe=../x`, `limit=0`, `limit=26`, `limit=abc`, `q` of 101 characters.
  - item: `Q<top qid>` and `<top qid>` → 200; `Q999999999` → 404; `Qabc` → 400.
  - a DB that throws → 500 `{ error: 'internal' }` and no stack text in the body.
- [ ] **Step 2: Run** `npx vitest run test/unit/api.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the two Functions (plain ES modules, no dependencies).
- [ ] **Step 4: Run** the test file and the full unit suite. Expected: PASS.
- [ ] **Step 5: Commit** `API: /api/search and /api/item on D1`.

---

### Task 4: R2 range server for the large files and the routes file

**Files:**
- Create: `web/functions/data/[[path]].js`, `web/public/_routes.json`, `web/test/unit/r2-files.test.js`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `LARGE_FILES` (exported array, single source of truth, also used by Task 7): `['earth.pmtiles', 'basemaps/mercury.pmtiles', 'basemaps/moon.pmtiles', 'basemaps/venus.pmtiles', 'basemaps/ganymede.pmtiles', 'basemaps/europa.pmtiles']` — the files above 25 MiB today. Task 7 checks the build output against the 25 MiB limit and fails with the file name if another file is above it (the list then needs an update).
  - `onRequestGet({ request, env, params })` with `env.DATA` = R2 bucket binding: only paths in `LARGE_FILES` (else 404); `Range: bytes=a-b`, `bytes=a-`, `bytes=-n` → 206 with `Content-Range`, `Content-Length`, `Accept-Ranges: bytes`, `ETag`; no Range → 200 whole object; unsatisfiable → 416 with `Content-Range: bytes */<size>`; `If-Range` with a different ETag → 200 whole; headers `Cache-Control: public, max-age=86400`, `Access-Control-Allow-Origin: *`. Uses the Cache API (`caches.default`) keyed on URL + Range when `caches` exists (absent in tests).
  - `_routes.json`: `{ "version": 1, "include": ["/api/*", "/data/earth.pmtiles", "/data/basemaps/mercury.pmtiles", "/data/basemaps/moon.pmtiles", "/data/basemaps/venus.pmtiles", "/data/basemaps/ganymede.pmtiles", "/data/basemaps/europa.pmtiles"], "exclude": [] }` and a unit test that it equals `LARGE_FILES` + `/api/*` (so the two cannot drift).
- Note: Vite copies `public/_routes.json` to the build root; the data base path on Cloudflare is `./data/` (the `data` mode of `.env.data`), so the URLs above match the app's URLs.

- [ ] **Step 1: Failing tests** with a fake R2 bucket (`get(key, { range, onlyIf })` → `{ body, size, httpEtag, range }` per the R2 Workers API): Review Focus 3 cases (past end → 416, `bytes=-500` → last 500 bytes, no Range → 200), `bytes=0-15` → 16 bytes 206, unknown path → 404, path traversal `../x` → 404, routes-file test.
- [ ] **Step 2: Run** `npx vitest run test/unit/r2-files.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the file and the full unit suite; also `npm run build` and check `dist/_routes.json` exists. Expected: PASS.
- [ ] **Step 5: Commit** `R2 range server for the six large files`.

---

### Task 5: App uses the API (search and `#item=`)

**Files:**
- Create: `web/src/search-api.js`, `web/test/unit/search-api.test.js`
- Modify: `web/src/config.js` (`export const SEARCH_API = import.meta.env.VITE_SEARCH_API ?? ''`, `export const DATA_VERSION = import.meta.env.VITE_DATA_VERSION ?? ''`), `web/src/main.js` (search wiring around `loadSearchIndex` / `onSearch`, `item` hash), `web/src/hash.js` (+ `web/test/unit/hash.test.js`), `web/test/e2e/improvements.spec.js` (one new test)

**Interfaces:**
- Consumes: HTTP contract of Task 3.
- Produces:
  - `createSearchApi({ base, version, fetchFn = fetch, timeoutMs = 1500 })` → `{ search(q, globe): Promise<Row[] | null>, item(qid): Promise<Row | null> }`. `null` means "no answer" (error, time out, aborted, no `base`). A new `search` call aborts the previous one. `version` goes into the query as `v=<version>`.
  - Rows are passed to `parseSearchIndex` as tuples `[qid, name, title === name ? null : title, lat, lon, s, e, g, i]`, so `searchPlaces` stays unchanged.
  - Hash key `item=Q123` (or digits): parsed to `state.item` (number) and written back while a panel from search/hash is open; removed when the panel closes. Unknown value → ignored (as other bad hash values).
- Behaviour in `main.js`:
  - `SEARCH_API` empty → today's code path exactly (`search.json`).
  - `SEARCH_API` set → `search.json` is not loaded; on each `onSearch(query)` the local result renders at once; the API call for `(query, current globe slug)` runs; when it answers and `query` is still the input value (Review Focus 2: compare with the latest query, drop older answers), store the rows as the `index` for that query and call `searchCtrl.refresh()`. On `null` keep local results only, no message.
  - The API also searches other globes (`index` is passed for every globe when it came from the API; the `search.json` path stays Earth-only).
  - `#item=` on load: `api.item(qid)`; on a row whose `globe` is the current globe (or switch to it, as the globe select does), fly to it and `openItem` with a feature built like `onPick` builds it today; on `null` do nothing (Review Focus 5).

- [ ] **Step 1: Failing tests**
  - `search-api.test.js`: maps rows to tuples; aborts previous call (first promise → `null`); time out → `null`; HTTP 500 → `null`; no base → `null` without fetch; `v=` present.
  - `hash.test.js`: `item=Q42` and `item=42` → 42; `item=Qx` ignored; round trip.
  - e2e (sample data, preview build with `VITE_SEARCH_API=/api`): stub `**/api/search**` with `page.route` → one Moon item while on the Moon globe → it shows in results; stub that answers late for an old query and early for a new one → only the new query's item shows; stub 500 → local results only and no `#message`; `#item=Q<qid>` with a stubbed `/api/item` opens the panel heading; unknown QID (404) → no panel, no message.
  - Existing e2e search test still passes with no `VITE_SEARCH_API`.
- [ ] **Step 2: Run** the new unit files and the new e2e test. Expected: FAIL.
- [ ] **Step 3: Implement.** For the e2e build with the API flag, add a third Playwright web server on port 4175 only if the project's config pattern needs it; prefer reusing the main build with a query-string override only if the app already has such a hook (it has not today: use the extra server).
- [ ] **Step 4: Run** `npx vitest run` and `npx playwright test`. Expected: all pass (1911+ unit, 117+ e2e).
- [ ] **Step 5: Commit** `App: search and item links through the API, local fallback`.

---

### Task 6: Full database build, local D1 and the read check

**Files:**
- Create: `web/wrangler.toml`, `web/scripts/db/reads.mjs`, `web/scripts/db/queries.json`
- Modify: `web/package.json` (dev dependency `wrangler` exact version; scripts `"db:d1:local"`, `"db:reads"`, `"dev:api"`), `web/.gitignore` (`.wrangler/`, `db-out/`)

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  - `wrangler.toml`: `name = "histmap"`, `pages_build_output_dir = "dist"`, `compatibility_date` = the install date, `[[d1_databases]] binding = "DB", database_name = "histmap", database_id = "local-placeholder"` (Task 8 puts the real id), `[[r2_buckets]] binding = "DATA", bucket_name = "histmap-data"`. No `account_id`.
  - `npm run db:d1:local -- --sql <dir>`: `wrangler d1 execute histmap --local --file <f>` for each file in order.
  - `npm run dev:api`: `vite build --mode data` with `VITE_SEARCH_API=/api`, then `wrangler pages dev dist --port 5198` (local D1 and a local R2 with the large files put in by a `--seed-r2` step in the same script).
  - `npm run db:reads`: for each query in `queries.json` (at least: 2-letter `ch`, `sa`; 3-letter `san`, `chu`; 5-letter `paris`, `rome `; common words `church`, `battle of`; non-Latin `моск`; one on `moon`), calls the real Function code through `wrangler pages dev` (or `wrangler d1 execute --json` with the same SQL) and reads `meta.rows_read`; prints a table; exit 1 if any query reads more than 300 rows.
- Full data: in WSL run `builder db --items ~/histmap-data/items.parquet --out <worktree>/web/db-out` (git-ignored), then `npm run db:local -- --sql db-out --out db-out/histmap.sqlite`.

- [ ] **Step 1:** Install `wrangler` as an exact-version dev dependency; write `wrangler.toml`; run `npx wrangler --version`.
- [ ] **Step 2:** Run the full `builder db` (record time, `report.json` counts: must equal 1,423,699 items and per-globe counts equal `tiles-globes.json`).
- [ ] **Step 3:** `npm run db:local` on it; record file size and FTS size. If above 500 MB: record it; the user's answer applies (paid plan), no index cuts.
- [ ] **Step 4:** Load into local D1; run `npm run db:reads`. If a query reads more than 300 rows, apply the `globe`-column change of Task 1's note or another fix, re-run, and record what changed.
- [ ] **Step 5:** `npm run dev:api` on port 5198; in the browser pane: search `chu` on Earth and a Moon crater name on the Moon; open `#item=Q90` (Paris); screenshot. Stop only the server this step started.
- [ ] **Step 6:** Write the numbers (items, file sizes, rows read per query, timings) into `docs/perf/2026-12-13-sql-search.md` and a row in `docs/perf/README.md`. Commit `Local D1, read check and numbers`.

---

### Task 7: Deploy script and documents

**Files:**
- Create: `web/scripts/deploy/deploy.mjs`, `web/test/unit/deploy.test.js`, `docs/deploy/cloudflare.md`
- Modify: `web/package.json` (`"deploy": "node scripts/deploy/deploy.mjs"`), `web/README.md`

**Interfaces:**
- Consumes: `LARGE_FILES` (Task 4), `wrangler.toml` (Task 6).
- Produces: `deploy.mjs` steps, each a function exported for tests, run in this order by `main()`:
  1. `build()` — `vite build --mode data` with `VITE_SEARCH_API=/api` and `VITE_DATA_VERSION=<git short sha>`.
  2. `splitLarge(distDir)` — moves each `LARGE_FILES` entry out of `dist/data/` into `deploy-out/r2/` (git-ignored); then `checkLimits(distDir)` fails with the path of any file above 25 MiB (26,214,400 bytes) or a total file count above 20,000.
  3. `uploadChanged(r2Dir, { dryRun })` — for each large file, compares local MD5 with the R2 object's ETag (`wrangler r2 object get --json` metadata or a `HEAD` through the deployed Function); uploads only changed files with `wrangler r2 object put histmap-data/<path> --file <f> --remote`.
  4. `deployPages({ dryRun })` — `wrangler pages deploy dist --project-name histmap`.
  - `--dry-run` prints every command and changes nothing; default is dry run unless `--yes` is given.
- `docs/deploy/cloudflare.md`: the user's one-time steps (`npx wrangler login`; create D1 `histmap`; put its id in `wrangler.toml`; create R2 bucket `histmap-data`; create Pages project `histmap`; bind `DB` and `DATA` in the Pages project settings), the data update steps (`builder db` → `db:local` → load to D1 remote → `npm run deploy -- --yes`), the free-plan limits and when to take the Workers paid plan (D1 above 500 MB, or Function requests near 100,000 a day).

- [ ] **Step 1: Failing tests** in `deploy.test.js` on a temp folder: `splitLarge` moves exactly the listed files; `checkLimits` fails on a 26,214,401-byte file with its path in the message and passes at 26,214,400; dry run of `main(['--dry-run'])` calls no child process (inject a fake runner) and lists the 4 steps in order.
- [ ] **Step 2: Run** `npx vitest run test/unit/deploy.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run `npm run deploy -- --dry-run` on the real data and check: no file above the limit, file count, the six R2 files listed.
- [ ] **Step 4: Run** the full unit suite. Expected: PASS.
- [ ] **Step 5: Commit** `Deploy script and Cloudflare steps`.

---

### Task 8: Real Cloudflare (each step waits for the user's word)

**Files:**
- Modify: `web/wrangler.toml` (real `database_id`), `docs/deploy/cloudflare.md` (what was done, the URL)

This task is done by the controller, not a subagent, one step at a time, each after the user says yes in chat. Before each step, tell the user what it creates or changes and what it costs.

- [ ] **Step 1:** Ask the user to run `npx wrangler login` in `web/` (their action), then `npx wrangler whoami` to check.
- [ ] **Step 2 (spike):** create D1 `histmap`; put the id in `wrangler.toml`; load `schema.sql`, one `items-*.sql` file (50,000 rows) and its `fts-*.sql`; run two searches with `wrangler d1 execute --remote --json` and record time and `rows_read`. If the FTS insert passes a D1 limit, reduce the rows of each `fts-*.sql` statement (Task 1 option) and record it.
- [ ] **Step 3:** full load to remote D1 (`schema.sql` again, then all files); check `count(*)` = 1,423,699.
- [ ] **Step 4:** create R2 bucket `histmap-data`; `npm run deploy -- --yes` uploads the six files and deploys Pages; the user binds `DB` and `DATA` in the dashboard if `wrangler` cannot (record which).
- [ ] **Step 5:** open the `*.pages.dev` URL in the browser pane: first view, an era change, a search for `chu` and a Moon name, `#item=Q90`; check network for 206 answers on `earth.pmtiles`; screenshot.
- [ ] **Step 6:** commit `wrangler.toml` and the doc; ask the user before any `git push`.
