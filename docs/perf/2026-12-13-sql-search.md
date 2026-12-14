# SQL search on D1: full database, local D1 and the read check (2026-12-13)

Plan: `docs/superpowers/plans/2026-12-13-sql-search-cloudflare.md`, Task 6. All numbers are local (Windows 11 PC,
WSL for the builder, wrangler 4.173.1 with its local D1 and R2). The real D1 numbers come in Task 8.

## Database

| Item | Value |
|---|---|
| Items (`report.json`, `count(*)` in SQLite and in the local D1) | 1,423,699 |
| Per-globe counts (36 globes) against `~/histmap-data/tiles-globes.json` | all equal (Earth 1,420,393; Moon 1,805; Mars 728) |
| `builder db` (WSL, release, warm build) | 3.0 s |
| SQL files (`db-out/`: schema, 29 items, 29 fts) | 59 files, 155,233,030 bytes |
| `npm run db:local` (one SQLite file, node:sqlite) | 40.5 s |
| SQLite file | 322,281,472 bytes (307 MiB), below 500 MB |
| FTS5 index (`dbstat`, `items_fts%`) | 119,693,312 bytes (114 MiB) |
| `npm run db:d1:local` (59 × `wrangler d1 execute --local --file`) | 198 s (items files about 3 s each, fts files 3-6 s) |
| `npm run db:d1:local` after the final review (59 D1 batches through `getPlatformProxy`) | 70 s (items files 0.6-3.9 s, fts files 0.2-0.7 s) |
| Rows written for one full load (sum of `meta.rows_written`, local D1) | 5,694,802 (schema 6; items 4,271,097 = 3 for each item: table, `qid` UNIQUE index, `items_globe_norm`; fts 1,423,699) |
| Local D1 file (`.wrangler/state/v3/d1`) | 322,281,472 bytes |
| R2 seed (`dev:api --seed-r2`, 6 large files, `wrangler r2 object put --local`) | about 15 s (earth.pmtiles 285 MB: 5.3 s) |

Rows written: wrangler 4.173.1 `d1 execute --local --json` gives only `meta.duration`, so `db:d1:local` now runs
the same statement batches through `getPlatformProxy` and adds `meta.rows_written`. The local count has 1 row for
each FTS insert and does not include the FTS5 shadow tables (`items_fts_docsize` 1,423,699 rows; `items_fts_data`
25,485 and `items_fts_idx` 12,304 rows in the final SQLite file, more during the load). If remote D1 counts them,
a full load is about 7.2 million rows or more. Both numbers are far above the Workers Free plan limit (100,000 rows
written a day): the Workers Paid plan (50 million rows written a month included) is required before the first remote
load (`docs/deploy/cloudflare.md`).

`wrangler d1 execute --local --file` took every file (largest about 4.7 MB) with no change to the file layout.

## Rows read per search (`npm run db:reads`, limit 10)

The real `/api/search` Function code against the local D1 (wrangler `getPlatformProxy`); `rows_read` is the sum of
`meta.rows_read` of the two statements (exact name match + FTS). Budget: 300 rows a search.

| Query | Globe | Results | rows_read (exact + FTS) | First result |
|---|---|---|---|---|
| `ch` | earth | 10 | 29 (0 + 29) | People's Republic of China |
| `sa` | earth | 10 | 31 (2 + 29) | Sâ |
| `san` | earth | 10 | 34 (5 + 29) | San |
| `chu` | earth | 10 | 34 (5 + 29) | Chu |
| `paris` | earth | 10 | 34 (5 + 29) | Paris |
| `rome ` | earth | 10 | 34 (5 + 29) | Rome |
| `church` | earth | 10 | 34 (5 + 29) | Church |
| `battle of` | earth | 10 | 29 (0 + 29) | Battle of Stalingrad |
| `моск` | earth | 0 | 0 | (no Cyrillic "Moscow" label: labels are English) |
| `смол` | earth | 1 | 2 (0 + 2) | Национальный парк "Смоленское Поозерье" |
| `καθ` | earth | 1 | 2 (0 + 2) | Καθεδρικός Ναός Αγίας Τριάδος |
| `co` | moon | 10 | 29 (0 + 29) | Copernicus |
| `copernicus` | moon | 1 | 4 (2 + 2) | Copernicus |
| `ol` | mars | 4 | 8 (0 + 8) | Olympus Mons |

Highest: 34 rows. Final review (2026-12-13, after the FTS terms keep Greek and Cyrillic marks, `(nfc) OR (folded)`):
18 queries, still at most 34 rows; `new y` 29, `a e` 29, `Καθεδρικός` 2, `Национальный` 2 (each finds its item; the old
NFD-only terms found 0). No change to the SQL or the schema was necessary. The `globe` FTS column (ruling R2) keeps a Moon
search from reading Earth matches: `co` on the Moon reads 29 rows. For comparison, a full count of the `ch`
prefix matches on Earth reads 73,433 rows; `LIMIT` stops the FTS read after the first rows in `rowid` order.

The local D1 (workerd) counts one row read for each row that the FTS5 table gives, not the pages of its shadow
tables. Task 8 measures the same queries on the real D1.

## Local Pages run (`npm run dev:api`, port 5198)

- `vite build --mode data` with `VITE_SEARCH_API=/api`: 4.1 s (with the full data in `public/data`).
- `GET /data/earth.pmtiles` with `Range: bytes=0-15` → 206, 16 bytes (`PMTiles` magic), `Content-Range: bytes 0-15/297798567`.
  The first try gave 500: R2 refuses the quoted `httpEtag` in `onlyIf.etagMatches` ("Conditional ETag should not be
  wrapped in quotes"). Fix: `onlyIf: { etagMatches: head.etag }` (unquoted); the `ETag` header stays `httpEtag`.
- `/api/search?q=chu&globe=earth` → 10 rows (Chu (state) first); `q=copern&globe=moon` → Copernicus (lunar crater);
  `/api/item/90` → Paris, globe earth; unknown QID → 404 `{"error":"not found"}`; `globe=EARTH` → 400.

## Real D1 (2026-12-14, after the first deploy)

- Remote load: 59 files, about 4 s each; `SELECT count(*) FROM items` = 1,423,699.
- rows_read of the real SEARCH_SQL on the remote D1 (globe earth, LIMIT 25): chu 49, copern 36, paris 49, "new y" 49.
  EXACT_SQL paris: 5. The real D1 counts more than the local workerd counter (34 max), but each search stays far
  below the 300 limit.
- First verify after the first deploy: 16 of 578 R2 files gave 522 (Function cold start); all gave 206 a minute later,
  and a second `deploy --yes` uploaded only those 16 and verified 578 of 578.
