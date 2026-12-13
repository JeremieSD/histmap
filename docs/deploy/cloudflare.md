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

1. Log in: `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` in the environment; do not commit it).
2. Create the D1 database: `npx wrangler d1 create histmap`. Put the `database_id` that it shows into
   `web/wrangler.toml` (`[[d1_databases]]`, in place of `local-placeholder`) and commit it. The id is not a secret.
3. Create the R2 bucket: `npx wrangler r2 bucket create histmap-data`.
4. Create the Pages project with `main` as the production branch:
   `npx wrangler pages project create histmap --production-branch main`.
   The deploy script deploys with `--branch main`, so each deploy goes to production, not to a preview URL.
5. Bindings: `wrangler pages deploy` applies the bindings of `web/wrangler.toml` (`DB` = D1 `histmap`,
   `DATA` = R2 `histmap-data`). After the first deploy, look at the Pages project, Settings, Bindings. If `DB` or
   `DATA` is not there, add it there with the same name.
6. Load the database (see "Load D1" below), then deploy (see "Deploy").

## Data update steps

Do these each time the data changes.

1. In WSL, make the SQL files (`builder db`; see `web/README.md`, "Search database").
2. Optional local check: `npm run db:local -- --sql db-out --out db-out/histmap.sqlite`, then
   `npm run db:d1:local -- --sql db-out`, `npm run db:reads` and `npm run dev:api -- --seed-r2`.
3. Load D1 (remote). See below.
4. Deploy: `npm run deploy` (dry run), read the output, then `npm run deploy -- --yes`.

### Load D1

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
partly loaded database is cleared. Do not start again at the file that failed.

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
   The script then writes the manifest with only the files that passed, so the next run uploads the failed files
   again (and the changed files).

If the check fails, Pages is already deployed: the site is live, and the files in the list do not load. The script
prints "Pages is already deployed; the site is live and these R2 files failed the check: ..." (the first 20 files and
the count) and stops with exit 1. Fix the cause and run `npm run deploy -- --yes` again now. On a first deploy, a 404
or 500 on every file usually means that the `DATA` (R2) or `DB` (D1) binding is not set in the Pages project
settings (Settings, Bindings).

If `pages deploy` fails after the R2 upload, the uploaded files are not verified: the script does not write the
manifest, and the next run uploads them again.

On the first deploy, all 578 files (about 1.6 GB) go up. After that, only the changed files go up.

## Free plan limits

| Item | Free plan | histmap |
|---|---|---|
| Workers / Pages Functions requests | 100,000 a day (all Functions of the account) | each search and each map tile read |
| Pages static files | 20,000 files, 25 MiB each | about 724 files, largest about 2.7 MB |
| Pages `_routes.json` | 100 rules | 40 rules |
| R2 storage | 10 GB a month | about 1.6 GB |
| D1 database size | 500 MB for each database | 322,281,472 bytes (307 MiB, local SQLite) |

Every map tile read is a Function request: Pages static assets do not support Range requests, so all `.pmtiles`
reads go through `functions/data/[[path]].js`. One map view reads many tiles, so the 100,000 requests a day come
sooner than with static tiles. When the daily limit is reached, the Functions fail until the next day (UTC).

Take the Workers paid plan (5 USD a month) when:

- the Function requests come near 100,000 a day (the paid plan has no daily limit; see the Workers usage in the
  dashboard), or
- the D1 database must be larger than 500 MB.

Cloudflare can change these numbers: look at the Cloudflare pricing pages before a decision.
