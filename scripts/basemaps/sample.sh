#!/bin/bash
# Copies zoom 0-2 of the Moon and Mars base maps into web/public/sample/basemaps/ (WSL).
set -euo pipefail
export PATH=$HOME/.local/bin:$PATH
DEST=/mnt/c/Users/Jerem/Projects/histmap/web/public/sample/basemaps
mkdir -p "$DEST"
for slug in moon mars; do
  pmtiles extract "$HOME/histmap-data/basemaps/$slug.pmtiles" "$DEST/$slug.pmtiles" --maxzoom=2
done
ls -la "$DEST"
