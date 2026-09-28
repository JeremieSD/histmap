#!/bin/bash
# Builds the marker sample in web/public/sample/ from builder/tests/fixtures/sample-dump.json. Run in WSL.
# Only the builder's own files are replaced; web/public/sample/basemaps/ is kept.
set -euo pipefail
ROOT=/mnt/c/Users/Jerem/Projects/histmap
export CARGO_TARGET_DIR=$HOME/.cache/histmap-target
WORK=$(mktemp -d)
cd "$ROOT/builder"
cargo run -q --release -- extract --dump tests/fixtures/sample-dump.json --out "$WORK/items.parquet" > /dev/null
cargo run -q --release -- tiles --items "$WORK/items.parquet" --out "$WORK/tiles" --current-year 2026 > /dev/null
DEST=$ROOT/web/public/sample
mkdir -p "$DEST"
rm -f "$DEST"/*.pmtiles "$DEST"/globes.json "$DEST"/groups.json
cp "$WORK"/tiles/* "$DEST"/
rm -rf "$WORK"
ls -la "$DEST"
