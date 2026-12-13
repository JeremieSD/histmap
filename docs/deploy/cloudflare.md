# Deploy histmap to Cloudflare (Pages + D1 + R2)

The site runs on Cloudflare Pages. The static files (HTML, JS, JSON data) are Pages assets. Two Pages Functions
(`web/functions/`) do the rest:

- `/api/*`: place search and item links on the D1 database `histmap` (binding `DB`).
- `/data/<key>.pmtiles`: every `.pmtiles` file (578 files, about 1.6 GB) from the R2 bucket `histmap-data`
  (binding `DATA`). Pages answers a Range request for a static asset with 200 and the full file, and the map reads
  PMTiles files with Range requests, so these files cannot be static assets.

There is no custom domain. The site is at `https://histmap.pages.dev` (or the name that Cloudflare gives to the
project when `histmap` is not free; then use `--site <url>` with the deploy script).

The deploy script never creates Cloudflare resources. Nothing in the repository holds an account id, a token or an
email address: `wrangler login` (or an API token in the environment) selects the account.

## One-time steps (the user does these)

Run them in `web/`.

0. Plan: take the Workers Paid plan (5 USD a month) before the first remote D1 load. It is necessary, not optional.
   The Workers Free plan permits D1 100,000 rows written a day (Cloudflare enforces this limit since 2026-09-01),
   and one full load writes about 5.7 million rows (see "Rows written for one full load" below). The Paid plan
   includes 50 million rows written a month.
1. Log in: `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` in the environment; do not commit it).
2. Create the D1 database: `npx wrangler d1 create histmap`. Put the `database_id` that it shows into
   `web/wrangler.toml` (`[[d1_databases]]`, in place of `local-placeholder`) and commit it. The id is not a secret.
   Then run `npm run db:d1:local -- --sql db-out` again: the local D1 data (`.wrangler/state`) is kept for each
   `database_id`, so after the change the local database is empty until you load it again.
3. Create the R2 bucket: `npx wrangler r2 bucket create histmap-data`.
4. Create the Pages project with `main` as the production branch:
   `npx wrangler pages project create histmap --production-branch main`.
   The deploy script deploys with `--branch main`, so each deploy goes to production, not to a preview URL.
5. Bindings: `web/wrangler.toml` has `pages_build_output_dir`, so it is the source of the bindings (`DB` = D1
   `histmap`, `DATA` = R2 `histmap-data`); `wrangler pages deploy` applies them. The dashboard cannot edit these
   bindings. If a binding is wrong, check `database_id` and `bucket_name` in `web/wrangler.toml`, then deploy again.
6. Load the database (see "Load D1" below), then deploy (see "Deploy").

## Data update steps

Do these each time the data changes.

1. In WSL, make the SQL files (`builder db`; see `web/README.md`, "Search database").
2. Optional local check: `npm run db:local -- --sql db-out --out db-out/histmap.sqlite`, then
   `npm run db:d1:local -- --sql db-out`, `npm run db:reads` and `npm run dev:api -- --seed-r2`.
3. Load D1 (remote). See below.
4. Deploy: `npm run deploy` (dry run), read the output, then `npm run deploy -- --yes`.

### Load D1

Do not load D1 on the Workers Free plan: one full load writes about 5.7 million rows, and the Free plan stops D1
writes at 100,000 rows a day. Take the Workers Paid plan first (see "Plan limits").

`schema.sql` starts with `DROP TABLE IF EXISTS items_fts; DROP TABLE IF EXISTS items;` and then makes the tables
again, so search gives no results until the last file is loaded (some minutes). Load the files in this order:
`schema.sql`, then `items-*.sql`, then `fts-*.sql` (Git Bash or WSL, in `web/`). The builder writes the numbers with
4 digits (`items-0001.sql`, `fts-0001.sql`), so the shell glob sorts them in the correct order.

```bash
for f in db-out/schema.sql db-out/items-*.sql db-out/fts-*.sql; do
  echo "$f"; npx wrangler d1 execute histmap --remote --yes --file "$f" || break
done
npx wrangler d1 execute histmap --remote --command "SELECT count(*) AS n FROM items"
```

The count must be equal to `items` in `db-out/report.json`.

After a failure, run the whole loop again from the start: `schema.sql` drops and makes the tables again, so a
partly loaded database is cleared. Do not start again at the file that failed. Each full run (also a run again after
a failure) writes all rows again: about 5.7 million rows written.

Search can fail or give wrong results between the D1 load and the Pages deploy, when the data of the new database
and the deployed site are not the same version. Deploy soon after the load.

## Deploy

```bash
npm run deploy                     # dry run: prints each step and command; runs nothing, changes nothing
npm run deploy -- --yes            # deploys
npm run deploy -- --yes --site https://<name>.pages.dev   # when the project has an other name
```

`--dry-run` always wins over `--yes`. The steps (`web/scripts/deploy/deploy.mjs`):

1. `build`: `vite build --mode data` with `VITE_SEARCH_API=/api` and `VITE_DATA_VERSION=<git short sha>`.
2. `splitLarge`: removes each R2 file (every `.pmtiles` file of `public/data`) from `dist/data/`. Before it deletes,
   it makes sure that `dist/`, `dist/data/` and each folder below it are real folders, not links or junctions
   (`public/data` can be a junction to the data of the main checkout). Then it writes `dist/_routes.json` and checks
   the Pages limits: no file above 25 MiB (26,214,400 bytes), at most 20,000 files, at most 100 route rules. It also
   checks that no R2 file is above 300 MiB (314,572,800 bytes), the largest file that wrangler 4.173.1 uploads
   (`earth.pmtiles` is 297,798,567 bytes).
3. `uploadChanged`: compares the size and MD5 of each R2 file with `deploy-out/r2-manifest.json` (git-ignored; the
   files that passed the last check). Only new and changed files go up, with one
   `wrangler r2 bulk put histmap-data --remote`. Keys that are gone from the data stay in the bucket (the script
   prints them; remove them by hand if necessary).
   `r2 bulk put` is a hidden wrangler command (not in `wrangler r2 --help`). After a wrangler upgrade, make sure
   that it is still there and that its options are the same (`npx wrangler r2 bulk put --help`).
4. `deployPages`: `wrangler pages deploy dist --project-name histmap --branch main` (also uploads `functions/`).
5. `verifyRemote` (only with `--yes`): for each R2 file, `GET <site>/data/<key>` with `Range: bytes=0-0` (8 at a
   time, 30 s time-out for each request). Each answer must be 206 with a `Content-Range` total equal to the local
   size. `bulk put` does not report each file, so this is the upload check. A network error, a time-out, a 404 or a
   5xx gets 3 tries (1 s, then 3 s between them); a 200 or a wrong size fails at once.
   The first try starts 10 s after `pages deploy`, so that the new deployment can answer.
   The script then writes the manifest: the old entries of the files that this run did not upload and that did not
   change (same size and MD5), plus the files that this run uploaded and that passed. A file that this run uploaded
   and that failed gets no entry, so the next run uploads it again (and the changed files). Files that this run did
   not upload keep their entries also when the check fails for all files (for example, a wrong binding).

If the check fails, Pages is already deployed: the site is live, and the files in the list do not load. The script
prints "Pages is already deployed; the site is live and these R2 files failed the check: ..." (the first 20 files and
the count) and stops with exit 1. Fix the cause and run `npm run deploy -- --yes` again now. On a first deploy, a 404
or 500 on every file usually means that the `DATA` (R2) or `DB` (D1) binding is wrong: check `database_id` and
`bucket_name` in `web/wrangler.toml`. With `pages_build_output_dir`, `wrangler.toml` is the source of the bindings;
the dashboard cannot edit them.

If `pages deploy` fails after the R2 upload, the uploaded files are not verified: the script does not write the
manifest, and the next run uploads them again.

On the first deploy, all 578 files (about 1.6 GB) go up. After that, only the changed files go up.

## Plan limits

| Item | Free plan | histmap |
|---|---|---|
| D1 rows written | 100,000 a day (enforced since 2026-09-01); Paid plan: 50 million a month included | one full load: 5,694,802 rows written (measured locally; see below) |
| Workers / Pages Functions requests | 100,000 a day (all Functions of the account) | each search and each map tile read |
| R2 Class B operations (reads) | 10 million a month | 2 for each tile that is not in the cache (`head` + `get`) |
| Pages static files | 20,000 files, 25 MiB each | about 724 files, largest about 2.7 MB |
| Pages `_routes.json` | 100 rules | 40 rules |
| R2 storage | 10 GB a month | about 1.6 GB |
| D1 database size | 500 MB for each database | 322,281,472 bytes (307 MiB, local SQLite) |

Every map tile read is a Function request: Pages static assets do not support Range requests, so all `.pmtiles`
reads go through `functions/data/[[path]].js`. One map view reads many tiles, so the 100,000 requests a day come
sooner than with static tiles. When the daily limit is reached, the Functions fail until the next day (UTC).

Each tile read that is not in the Cache API costs 2 R2 Class B operations (`head`, then `get`). The free amount is
10 million Class B operations a month, so about 5 million tile reads that are not in the cache.

### Rows written for one full load

`npm run db:d1:local -- --sql db-out` adds the `meta.rows_written` of each statement and prints the total (wrangler
4.173.1 `d1 execute --local --json` prints only `duration`, so the script runs the same batches through
`getPlatformProxy`). Measured on 2026-12-13 with 1,423,699 items:

| Part | Rows written |
|---|---|
| `schema.sql` | 6 |
| `items-*.sql` (table + `qid` UNIQUE index + `items_globe_norm` index: 3 for each item) | 4,271,097 |
| `fts-*.sql` (1 for each item, as the local count gives it) | 1,423,699 |
| Total | 5,694,802 |

The local count does not include the writes to the FTS5 shadow tables (`items_fts_docsize`: 1 row for each item;
`items_fts_data` and `items_fts_idx`: about 38,000 rows at the end, more during the load). If remote D1 counts them,
one full load is about 7.2 million rows or more. Each data update reloads all rows (`schema.sql` drops the tables).
With the Paid plan, 50 million rows written a month are included: about 7 to 8 full loads a month.

### Workers Paid plan (5 USD a month)

It is necessary before the first remote D1 load (rows written, see above). It also removes these limits:

- the Function requests near 100,000 a day (the paid plan has no daily limit; see the Workers usage in the
  dashboard), and
- a D1 database larger than 500 MB.

Cloudflare can change these numbers: look at the Cloudflare pricing pages before a decision.
