#!/bin/bash
# Builds every body in sources.json (WSL). Start detached: setsid nohup ./build-all.sh > build-all.log 2>&1 &
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
for slug in $(python3 -c "import json; print(' '.join(json.load(open('$HERE/sources.json'))))"); do
  if [ -f "$HOME/histmap-data/basemaps/$slug.pmtiles" ]; then echo "$slug: exists"; continue; fi
  echo "== $slug $(date -Is)"
  "$HERE/build.sh" "$slug" || echo "FAILED $slug"
done
echo "== done $(date -Is)"
