#!/bin/bash
# Usage: build.sh <slug>  (WSL). Makes $BASEMAP_OUT/<slug>.pmtiles from a USGS global mosaic.
# PROJ does not transform between bodies, so the mosaic gets an Earth geographic reference
# (EPSG:4326) with the same longitude/latitude grid. The tiles are only pictures on a sphere.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export PATH=$HOME/.local/bin:$PATH
SLUG=$1
OUT=${BASEMAP_OUT:-$HOME/histmap-data/basemaps}
mkdir -p "$OUT/src"
WORK=$(mktemp -d -p "$OUT"); trap 'rm -rf "$WORK"' EXIT

if [ -n "${BASEMAP_SOURCE:-}" ]; then
  FILE=$BASEMAP_SOURCE
else
  NAME=$(python3 -c "import json; print(json.load(open('$HERE/sources.json'))['$SLUG']['file'])")
  FILE=$OUT/src/$NAME
  if [ ! -f "$FILE" ]; then
    curl -fL -C - -o "$FILE.part" "https://planetarymaps.usgs.gov/mosaic/$NAME"
    mv "$FILE.part" "$FILE"
  fi
fi

# Source geometry: origin x (-180 or 0 in degrees, or the same in metres), pixel width sign,
# size, data type, band count.
read -r X0 PXW W H DT BANDS < <(gdalinfo -json "$FILE" | python3 -c "
import json, sys
j = json.load(sys.stdin)
g = j['geoTransform']
print(g[0], g[1], j['size'][0], j['size'][1], j['bands'][0]['type'], len(j['bands']))")
python3 -c "import sys; sys.exit(0 if float('$PXW') > 0 else 1)" || { echo "positive-west source: not supported"; exit 1; }

if [ "$BANDS" -ge 3 ]; then BANDSEL="-b 1 -b 2 -b 3"; else BANDSEL="-b 1"; fi
SCALE=""
if [ "$DT" != "Byte" ]; then
  read -r MIN MAX < <(gdalinfo -json -approx_stats "$FILE" | python3 -c "
import json, sys
b = json.load(sys.stdin)['bands'][0]
print(b['minimum'], b['maximum'])")
  SCALE="-ot Byte -scale $MIN $MAX 1 255"
fi

if python3 -c "import sys; sys.exit(0 if float('$X0') < -1 else 1)"; then
  gdal_translate -q -of VRT $BANDSEL $SCALE -a_srs EPSG:4326 -a_ullr -180 90 180 -90 "$FILE" "$WORK/geo.vrt"
else
  HALF=$((W / 2))
  gdal_translate -q -of VRT $BANDSEL $SCALE -srcwin $HALF 0 $((W - HALF)) "$H" -a_srs EPSG:4326 -a_ullr -180 90 0 -90 "$FILE" "$WORK/west.vrt"
  gdal_translate -q -of VRT $BANDSEL $SCALE -srcwin 0 0 "$HALF" "$H" -a_srs EPSG:4326 -a_ullr 0 90 180 -90 "$FILE" "$WORK/east.vrt"
  gdalbuildvrt -q "$WORK/geo.vrt" "$WORK/west.vrt" "$WORK/east.vrt"
fi

if [ -n "${BASEMAP_MAXZOOM:-}" ]; then
  Z=$BASEMAP_MAXZOOM
else
  Z=$(python3 -c "import math; print(max(0, min(6, int(math.log2($W / 256)))))")
fi
N=$((256 * (1 << Z)))
E=20037508.342789244
gdalwarp -q -t_srs EPSG:3857 -te -$E -$E $E $E -ts $N $N -r average -multi -wo NUM_THREADS=ALL_CPUS \
  -co TILED=YES -co COMPRESS=DEFLATE -co BIGTIFF=IF_SAFER "$WORK/geo.vrt" "$WORK/merc.tif"
gdal_translate -q -of MBTILES -co TILE_FORMAT=JPEG -co QUALITY=85 "$WORK/merc.tif" "$WORK/out.mbtiles"
LEVELS=""
for ((f = 2; f <= (1 << Z); f *= 2)); do LEVELS="$LEVELS $f"; done
if [ -n "$LEVELS" ]; then gdaladdo -q -r average "$WORK/out.mbtiles" $LEVELS; fi
pmtiles convert "$WORK/out.mbtiles" "$OUT/$SLUG.pmtiles"
echo "$SLUG: max zoom $Z, $(du -h "$OUT/$SLUG.pmtiles" | cut -f1)"
