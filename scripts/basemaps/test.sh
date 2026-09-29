#!/bin/bash
# Tests build.sh with two synthetic single-band global mosaics. Run in WSL.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export PATH=$HOME/.local/bin:$PATH
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

# Moon-like planetocentric equirectangular CRS (not Earth), 720x360 px.
SRS='+proj=eqc +lon_0=0 +R=1737400 +units=m +no_defs'
read -r HALF QUARTER FULL < <(python3 -c "import math; r = 1737400; print(math.pi * r, math.pi * r / 2, 2 * math.pi * r)")
python3 - "$T" <<'EOF'
import sys
d = sys.argv[1]
w, h = 720, 360
with open(f"{d}/m180.pgm", "wb") as f:        # -180..180: west dark, east bright
    f.write(f"P5 {w} {h} 255\n".encode())
    f.write(bytes(([40] * (w // 2) + [200] * (w // 2)) * h))
with open(f"{d}/m360.pgm", "wb") as f:        # 0..360: first half = east (bright)
    f.write(f"P5 {w} {h} 255\n".encode())
    f.write(bytes(([200] * (w // 2) + [40] * (w // 2)) * h))
EOF
gdal_translate -q -a_srs "$SRS" -a_ullr -"$HALF" "$QUARTER" "$HALF" -"$QUARTER" "$T/m180.pgm" "$T/m180.tif"
gdal_translate -q -a_srs "$SRS" -a_ullr 0 "$QUARTER" "$FULL" -"$QUARTER" "$T/m360.pgm" "$T/m360.tif"

check() {   # $1 = slug; the z0 tile must be dark on the left and bright on the right
  pmtiles tile "$T/out/$1.pmtiles" 0 0 0 > "$T/$1.jpg"
  gdal_translate -q -srcwin 16 100 96 56 "$T/$1.jpg" "$T/$1-left.tif"
  gdal_translate -q -srcwin 144 100 96 56 "$T/$1.jpg" "$T/$1-right.tif"
  # The JPEG tile can have 3 bands; band 1 is enough.
  L=$(gdalinfo -stats "$T/$1-left.tif" | grep -oP 'STATISTICS_MEAN=\K[0-9.]+' | head -1)
  R=$(gdalinfo -stats "$T/$1-right.tif" | grep -oP 'STATISTICS_MEAN=\K[0-9.]+' | head -1)
  echo "$1: left mean $L, right mean $R"
  python3 -c "import sys; l, r = float('$L'), float('$R'); sys.exit(0 if l < 80 and r > 160 else 1)" \
    || { echo "FAIL $1: expected dark left, bright right"; exit 1; }
  pmtiles show "$T/out/$1.pmtiles" --header-json | python3 -c "
import json, sys
h = json.load(sys.stdin)
assert h['minzoom'] == 0 and h['maxzoom'] == 1, h
assert h['tile_type'] in ('jpeg', 'jpg'), h
print('header ok')"
}

# Central meridian 180 (as Europa, Pluto, Titan …): origin x = -half, but the left edge is real
# longitude 0, so the first half of the image is the east (bright).
SRS180='+proj=eqc +lon_0=180 +R=1737400 +units=m +no_defs'
gdal_translate -q -a_srs "$SRS180" -a_ullr -"$HALF" "$QUARTER" "$HALF" -"$QUARTER" "$T/m360.pgm" "$T/lon180.tif"

mkdir -p "$T/out"
BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/m180.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" t180
BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/m360.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" t360
BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/lon180.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" tlon180
check t180
check t360
check tlon180

# An interrupted or failed conversion must not leave a file that build-all.sh would skip.
mkdir -p "$T/fakebin"
cat > "$T/fakebin/pmtiles" <<'SHIM'
#!/bin/bash
if [ "$1" = convert ]; then echo partial > "$3"; exit 1; fi
exec "$HOME/.local/bin/pmtiles" "$@"
SHIM
chmod +x "$T/fakebin/pmtiles"
if PATH="$T/fakebin:$PATH" BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/m180.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" tfail; then
  echo "FAIL tfail: build.sh succeeded with a failing converter"; exit 1
fi
[ ! -e "$T/out/tfail.pmtiles" ] || { echo "FAIL tfail: partial tfail.pmtiles left in the output"; exit 1; }
echo "partial output: ok"
echo "ALL OK"
