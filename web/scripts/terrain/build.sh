#!/bin/bash
# Usage: build.sh [--maxzoom N] [--out FILE] [--cache DIR]  (WSL)
# Makes the painted world raster (Natural Earth II with shaded relief and water) as a PMTiles archive.
# Tiles are 512 px (a third of the tile requests of 256 px tiles at the same sharpness), so zoom N has
# 512 * 2^N pixels around the world. Defaults: max zoom 5 (16384 px, about the source resolution),
# output web/public/data/terrain/ne2.pmtiles.
# The small sample for git: build.sh --maxzoom 2 --out ../../public/sample/terrain/ne2.pmtiles
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export PATH=$PATH:$HOME/.local/bin
MAXZOOM=5
OUT=$HERE/../../public/data/terrain/ne2.pmtiles
CACHE=$HERE/../../../../histmap-cities-cache/terrain
while [ $# -gt 0 ]; do
  case $1 in
    --maxzoom) MAXZOOM=$2; shift 2 ;;
    --out) OUT=$2; shift 2 ;;
    --cache) CACHE=$2; shift 2 ;;
    *) echo "unknown option: $1"; exit 1 ;;
  esac
done

for tool in gdal_translate gdalwarp gdaladdo pmtiles curl unzip sha256sum; do
  command -v "$tool" >/dev/null || { echo "missing tool: $tool (install GDAL and pmtiles in WSL)"; exit 1; }
done
case $MAXZOOM in [0-9]|1[0-2]) ;; *) echo "--maxzoom must be 0 to 12"; exit 1 ;; esac

NAME=NE2_HR_LC_SR_W_DR
SHA256=e4a6e27c121cab119835ac38f17695768011d12a2a7d9e57d5cddf65566fcec0
mkdir -p "$CACHE" "$(dirname "$OUT")"
ZIP=$CACHE/$NAME.zip
if [ ! -f "$ZIP" ]; then
  curl -fsSL -C - -o "$ZIP.part" "https://naciscdn.org/naturalearth/10m/raster/$NAME.zip" \
    || curl -fsSL -C - -o "$ZIP.part" "https://www.naturalearthdata.com/http//www.naturalearthdata.com/download/10m/raster/$NAME.zip"
  mv "$ZIP.part" "$ZIP"
fi
GOT=$(sha256sum "$ZIP" | cut -d' ' -f1)
echo "$NAME.zip sha256 $GOT"
if [ "$GOT" != "$SHA256" ]; then echo "checksum mismatch (expected $SHA256)"; exit 1; fi

# Heavy work happens in the WSL home, not on the Windows disk. Only a complete archive reaches $OUT.
WORK=$(mktemp -d -p "$HOME")
trap 'rm -rf "$WORK"' EXIT
unzip -q -o "$ZIP" -d "$WORK/src"
TIF=$(find "$WORK/src" -name '*.tif' | head -n 1)

N=$((512 * (1 << MAXZOOM)))
E=20037508.342789244
gdalwarp -q -t_srs EPSG:3857 -te -$E -$E $E $E -ts $N $N -r average -multi -wo NUM_THREADS=ALL_CPUS \
  -co TILED=YES -co COMPRESS=DEFLATE -co BIGTIFF=IF_SAFER "$TIF" "$WORK/merc.tif"
gdal_translate -q -of MBTILES -co BLOCKSIZE=512 -co TILE_FORMAT=WEBP -co QUALITY=85 "$WORK/merc.tif" "$WORK/out.mbtiles"
LEVELS=""
for ((f = 2; f <= (1 << MAXZOOM); f *= 2)); do LEVELS="$LEVELS $f"; done
# gdaladdo writes MBTiles overview tiles as PNG (about 100 KB each) unless the tile format is given
# again as open options: then z0 to MAXZOOM-1 are WebP like the full level.
if [ -n "$LEVELS" ]; then
  gdaladdo -q -r average -oo TILE_FORMAT=WEBP -oo QUALITY=85 "$WORK/out.mbtiles" $LEVELS
fi
pmtiles convert "$WORK/out.mbtiles" "$WORK/out.pmtiles"
mv "$WORK/out.pmtiles" "$OUT"
echo "ne2: max zoom $MAXZOOM, $(du -h "$OUT" | cut -f1) -> $OUT"
