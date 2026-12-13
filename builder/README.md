# histmap builder

Rust tool that makes the histmap marker tiles from the Wikidata JSON dump.
Design: `docs/superpowers/specs/2026-09-28-histmap-design.md`.

Rust is installed in WSL (Ubuntu) only. Run all commands in WSL.

## Build and test

```bash
cd /mnt/c/Users/Jerem/Projects/histmap/builder
export CARGO_TARGET_DIR=$HOME/.cache/histmap-target
cargo test
cargo build --release
```

The binary is `$CARGO_TARGET_DIR/release/builder`.

## Full run

1. Download the dump (about 155 GB) into the WSL file system, not into `/mnt/c`:

   ```bash
   mkdir -p ~/histmap-data && cd ~/histmap-data
   wget -c https://dumps.wikimedia.org/wikidatawiki/entities/latest-all.json.gz
   ```

2. Extract (some hours). The run writes `items.parquet.work/` with parts and a progress file.

   ```bash
   B=$CARGO_TARGET_DIR/release/builder
   cd /mnt/c/Users/Jerem/Projects/histmap/builder
   $B extract --dump ~/histmap-data/latest-all.json.gz --out ~/histmap-data/items.parquet
   ```

   If the run stops, run the same command with `--resume` added.
   After a change to `groups.toml`, run it with `--classify-only` (minutes).
   The report is `~/histmap-data/items.report.json`.

3. Tiles (minutes):

   ```bash
   $B tiles --items ~/histmap-data/items.parquet --out ~/histmap-data/tiles
   ```

   Output: `<globe>.pmtiles` for each globe, `globes.json`, `groups.json`.

4. Search database (seconds). Writes SQL files for SQLite or Cloudflare D1:

   ```bash
   $B db --items ~/histmap-data/items.parquet --out ~/histmap-data/db
   ```

   Output: `schema.sql`, `items-NNNN.sql` (INSERTs of 2,000 rows, 50,000 rows a file),
   `fts-NNNN.sql` (one FTS statement for each 50,000 rows) and `report.json`.
   Run the files in this order: schema, items, fts.

## Checks

- `node scripts/verify-qids.mjs` (from Windows, in the repository root) checks the QIDs in
  `groups.toml` and `globes.toml`.
- `node scripts/make-sample-fixture.mjs` makes `tests/fixtures/sample-dump.json` again.
