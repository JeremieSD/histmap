#!/bin/bash
# Builds web/public/sample/ from builder/tests/fixtures/sample-dump.json. Run in WSL.
set -euo pipefail
ROOT=/mnt/c/Users/Jerem/Projects/histmap
export CARGO_TARGET_DIR=$HOME/.cache/histmap-target
WORK=$(mktemp -d)
cd "$ROOT/builder"
cargo run -q --release -- extract --dump tests/fixtures/sample-dump.json --out "$WORK/items.parquet" > /dev/null
rm -rf "$ROOT/web/public/sample"
cargo run -q --release -- tiles --items "$WORK/items.parquet" --out "$ROOT/web/public/sample" --current-year 2026 > /dev/null
rm -rf "$WORK"
ls -la "$ROOT/web/public/sample"
