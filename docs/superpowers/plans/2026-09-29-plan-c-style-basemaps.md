# Plan C — "Celestial atlas" style and planetary base maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give histmap its "Celestial atlas" look (spec 7) and real base maps for the 13 other bodies (spec 5.2): raster PMTiles made from public-domain USGS global mosaics, reprojected to Web Mercator.

**Architecture:** A WSL shell script (`scripts/basemaps/build.sh`) downloads one USGS mosaic, gives it an Earth geographic reference (the planetary CRS cannot be transformed to EPSG:3857 by PROJ), splits 0–360° sources into −180…180°, warps to EPSG:3857 (clipped at ±85.05°), writes JPEG MBTiles with overviews, and converts to PMTiles. The web site gets one colour-token module shared by the map styles and the CSS, a hand-written Earth style on the OpenFreeMap vector tiles, a raster style for other bodies, a globe halo (`sky`), a camera turn on globe change, self-hosted fonts, and a restyled UI. A palette test checks marker contrast and colour-blind separation.

**Tech Stack:** GDAL 3.8 (`gdal-bin`, Ubuntu 24.04), go-pmtiles CLI 1.31, Python 3.12 (WSL, only to read JSON in the script), Vite 8, MapLibre GL JS 6.11, pmtiles 4.5, `@fontsource/cormorant-garamond`, `@fontsource/eb-garamond`, `@fontsource/ibm-plex-mono` 5.3, Vitest 5, Playwright 1.63.

**Spec:** `docs/superpowers/specs/2026-09-28-histmap-design.md` — Sections 5.2, 7, 11. Plans A and B are merged; read `web/README.md` and `web/src/main.js` first.

## Global Constraints

- WSL commands: `wsl -e bash -lc '…'`. npm commands: Windows, in `C:\Users\Jerem\Projects\histmap\web`. Git: `git -C /c/Users/Jerem/Projects/histmap …`; commit messages end with an empty line, then `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`.
- Long WSL jobs (downloads, builds over ~2 minutes) are started with `setsid nohup … &` inside WSL, never as a Claude Code background task, and never twice: check `pgrep -af "curl|gdal|pmtiles"` before a restart.
- Big files go to `~/histmap-data/basemaps/` in WSL, never into the repository. Only the small sample base maps (zoom 0–2) are committed, in `web/public/sample/basemaps/`.
- Base map sources: USGS Astrogeology mosaics under `https://planetarymaps.usgs.gov/mosaic/<name>.tif` (public domain). Maximum zoom for each body: `min(6, floor(log2(width_px / 256)))`.
- Tiles: Web Mercator (EPSG:3857), 256 px, JPEG quality 85, latitude clipped at ±85.0511°.
- Colour tokens (single source: `web/src/tokens.js`; CSS gets the same values as custom properties): space `#070b1a`, lapis `#101a3a`, land (warm umber) `#4a3a2a`, water (deep indigo) `#162347`, ice `#5d5f6b`, gilt `#c9a54a`, parchment `#efe3c4`, ink `#d8ccb0`.
- Fonts: titles Cormorant Garamond 600, body EB Garamond 400/400 italic, years and numbers IBM Plex Mono 400 — self-hosted with `@fontsource` (no requests to Google). Map labels: `Noto Sans Italic` (OpenFreeMap has no serif glyphs; checked: "Noto Serif Regular" returns 404).
- Motion: one slow camera turn on globe change (60° of longitude, 2500 ms). No other animation. With `prefers-reduced-motion: reduce`, no animation.
- Keep every Plan B behaviour and test. `VITE_EARTH_STYLE=none` must still give the fallback base map (the e2e tests use it).

## Review Focus

1. A source mosaic that uses 0–360° longitude must not be shifted by 180°: the prime meridian must stay at longitude 0. → Task 1 test `scripts/basemaps/test.sh` (checks that a 0–360 source and a −180 source give tiles whose left and right halves swap correctly).
2. A base map archive that fails to load must give the fallback grid, not a black globe. → Task 3 test `raster base map falls back when its archive fails`.
3. Two group colours that look the same to a colour-blind user must be caught. → Task 5 test `groups stay apart under colour-blind simulation`.
4. With reduced motion, a globe change must not animate. → Task 6 test `reduced motion jumps without animation`.
5. At phone width (390 px), no control may cover another one, and the time slider must stay usable. → Task 7 e2e `phone layout has no overlaps`.

---

## File Structure

```
histmap/
  scripts/basemaps/
    sources.json           slug → USGS file name + attribution
    build.sh               one body: download, reference, warp, MBTiles, PMTiles
    test.sh                builds two tiny synthetic mosaics and checks the result
    sample.sh              extracts zoom 0–2 samples into web/public/sample/basemaps/
    README.md
  web/
    public/sample/basemaps/moon.pmtiles, mars.pmtiles   (committed, small)
    src/
      tokens.js            colour tokens + sky (halo)
      earth-style.js       "Celestial atlas" Earth style on OpenFreeMap vector tiles
      basemap.js           (modify) raster style, atlas style, sky on every style
      globes.js            (modify) base map config for all bodies
      config.js            (modify) BASEMAP_BASE, EARTH_STYLE default "atlas"
      camera.js            camera move on globe change
      timescale.js         (modify) eraTicks()
      ui.js                (modify) era ticks on the slider
      main.js              (modify) fonts, archive check shared, camera, raster fallback
      items-layer.js       (modify) marker stroke and label colours from tokens
      style.css            (replace) atlas look, CSS custom properties
    test/unit/
      tokens.test.js, palette.test.js, camera.test.js, (modify) map-style.test.js, timescale.test.js
    test/e2e/
      app.spec.js (modify), atlas.spec.js (new)
  builder/groups.toml      (modify) pigment colours that pass the palette test
```

---

### Task 0: Tools in WSL

**Files:** none.

- [ ] **Step 1: Check GDAL**

Run: `wsl -e bash -lc 'gdalinfo --version'`
Expected: `GDAL 3.8.x, released …`.
If "command not found": STOP and ask the user to run in a WSL terminal (it needs the sudo password): `sudo apt install -y gdal-bin`. Then run Step 1 again.

- [ ] **Step 2: Install the pmtiles CLI (no sudo)**

Run:
```
wsl -e bash -lc 'mkdir -p ~/.local/bin && cd /tmp && curl -fsSL -o pmt.tgz https://github.com/protomaps/go-pmtiles/releases/download/v1.31.2/go-pmtiles_1.31.2_Linux_x86_64.tar.gz && tar xzf pmt.tgz pmtiles && mv pmtiles ~/.local/bin/ && ~/.local/bin/pmtiles version'
```
Expected: a version line with `1.31.2`.

- [ ] **Step 3: Read the CLI options that later tasks use**

Run: `wsl -e bash -lc '~/.local/bin/pmtiles show --help; ~/.local/bin/pmtiles extract --help; ~/.local/bin/pmtiles tile --help 2>&1 | head -3' | grep -E -- "--header-json|--maxzoom|tile"`
Expected: both flags are listed, and the `tile` command exists (`pmtiles tile <file> <z> <x> <y>`). If a flag has another name, use that name in Tasks 1 and 2 and write a ledger ruling.

---

### Task 1: Base map build script

**Files:**
- Create: `scripts/basemaps/sources.json`, `scripts/basemaps/build.sh`, `scripts/basemaps/test.sh`

**Interfaces:**
- Produces: `build.sh <slug>` → `$BASEMAP_OUT/<slug>.pmtiles` (default `$HOME/histmap-data/basemaps`). With `BASEMAP_SOURCE=<path>` it uses a local file instead of downloading. Environment `BASEMAP_MAXZOOM` overrides the computed maximum zoom (tests use it).
- `sources.json`: `{ "<slug>": { "file": "<name>.tif", "attribution": "<text>" } }` — Task 3 copies the attributions.

- [ ] **Step 1: Write `scripts/basemaps/sources.json`**

```json
{
  "moon":      { "file": "Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif", "attribution": "Moon: NASA/GSFC/ASU LRO LROC WAC, USGS Astrogeology (public domain)" },
  "mars":      { "file": "Mars_Viking_ClrMosaic_global_925m.tif", "attribution": "Mars: NASA Viking, USGS Astrogeology (public domain)" },
  "mercury":   { "file": "Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m.tif", "attribution": "Mercury: NASA/JHUAPL/CIW MESSENGER MDIS, USGS Astrogeology (public domain)" },
  "venus":     { "file": "Venus_Magellan_C3-MDIR_Global_Mosaic_2025m.tif", "attribution": "Venus: NASA Magellan, USGS Astrogeology (public domain)" },
  "io":        { "file": "Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif", "attribution": "Io: NASA Galileo SSI and Voyager, USGS Astrogeology (public domain)" },
  "europa":    { "file": "Europa_Voyager_GalileoSSI_global_mosaic_500m.tif", "attribution": "Europa: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)" },
  "ganymede":  { "file": "Ganymede_Voyager_GalileoSSI_global_mosaic_1km.tif", "attribution": "Ganymede: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)" },
  "callisto":  { "file": "Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif", "attribution": "Callisto: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)" },
  "titan":     { "file": "Titan_ISS_P19658_Mosaic_Global_4km.tif", "attribution": "Titan: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)" },
  "enceladus": { "file": "Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF.tif", "attribution": "Enceladus: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)" },
  "pluto":     { "file": "Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif", "attribution": "Pluto: NASA/JHUAPL/SwRI New Horizons, USGS Astrogeology (public domain)" },
  "ceres":     { "file": "Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif", "attribution": "Ceres: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)" },
  "vesta":     { "file": "Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif", "attribution": "Vesta: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)" }
}
```

All 13 names were checked with HTTP HEAD on 2026-09-28 (all `200 OK`).

- [ ] **Step 2: Write the failing test `scripts/basemaps/test.sh`**

The test makes two tiny synthetic global mosaics with GDAL: the west half dark (value 40) and the east half bright (value 200) in real longitude. One file uses −180…180 (origin x = −180), the other 0…360 (origin x = 0, so its first half is the bright east). After `build.sh`, both results must have a dark left half and a bright right half at zoom 0.

```bash
#!/bin/bash
# Tests build.sh with two synthetic 2-band-free mosaics. Run in WSL.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export PATH=$HOME/.local/bin:$PATH
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

# Moon-like planetocentric equirectangular CRS (not Earth), 720x360 px.
SRS='+proj=eqc +lon_0=0 +R=1737400 +units=m +no_defs'
HALF_M=5458203.07   # pi * 1737400 (half circumference)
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
gdal_translate -q -a_srs "$SRS" -a_ullr -$HALF_M $(python3 -c "print(3.14159265358979*1737400/2)") $HALF_M -$(python3 -c "print(3.14159265358979*1737400/2)") "$T/m180.pgm" "$T/m180.tif"
gdal_translate -q -a_srs "$SRS" -a_ullr 0 $(python3 -c "print(3.14159265358979*1737400/2)") $(python3 -c "print(2*3.14159265358979*1737400)") -$(python3 -c "print(3.14159265358979*1737400/2)") "$T/m360.pgm" "$T/m360.tif"

check() {   # $1 = slug; the z0 tile must be dark on the left and bright on the right
  pmtiles tile "$T/out/$1.pmtiles" 0 0 0 > "$T/$1.jpg"
  gdal_translate -q -srcwin 16 100 96 56 "$T/$1.jpg" "$T/$1-left.tif"
  gdal_translate -q -srcwin 144 100 96 56 "$T/$1.jpg" "$T/$1-right.tif"
  L=$(gdalinfo -stats "$T/$1-left.tif" | grep -oP 'STATISTICS_MEAN=\K[0-9.]+')
  R=$(gdalinfo -stats "$T/$1-right.tif" | grep -oP 'STATISTICS_MEAN=\K[0-9.]+')
  echo "$1: left mean $L, right mean $R"
  python3 -c "import sys; l, r = float('$L'), float('$R'); sys.exit(0 if l < 80 and r > 160 else 1)" \
    || { echo "FAIL $1: expected dark left, bright right"; exit 1; }
  pmtiles show "$T/out/$1.pmtiles" --header-json | python3 -c "
import json, sys
h = json.load(sys.stdin)
assert h['min_zoom'] == 0 and h['max_zoom'] == 1, h
assert h['tile_type'] in ('jpeg', 'jpg'), h
print('header ok')"
}

mkdir -p "$T/out"
BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/m180.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" t180
BASEMAP_OUT="$T/out" BASEMAP_SOURCE="$T/m360.tif" BASEMAP_MAXZOOM=1 "$HERE/build.sh" t360
check t180
check t360
echo "ALL OK"
```

Run: `wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/basemaps/test.sh'`
Expected: FAIL — `build.sh: No such file or directory`.

- [ ] **Step 3: Write `scripts/basemaps/build.sh`**

```bash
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

# Source geometry: origin x (-180 or 0 in degrees), pixel width sign, size, type, band count.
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/basemaps/test.sh'`
Expected: `t180: left mean <80, right mean >160`, the same for `t360`, two `header ok`, and `ALL OK`.

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add scripts/basemaps
git -C /c/Users/Jerem/Projects/histmap commit -m "basemaps: build script for USGS mosaics with longitude test

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Build all base maps and the committed samples

**Files:**
- Create: `scripts/basemaps/build-all.sh`, `scripts/basemaps/sample.sh`, `scripts/basemaps/README.md`, `web/public/sample/basemaps/moon.pmtiles`, `web/public/sample/basemaps/mars.pmtiles`

**Interfaces:**
- Produces: `~/histmap-data/basemaps/<slug>.pmtiles` for all 13 slugs; committed samples (zoom 0–2) for `moon` and `mars`.

- [ ] **Step 1: Write the scripts**

`scripts/basemaps/build-all.sh`:
```bash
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
```

`scripts/basemaps/sample.sh`:
```bash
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
```

`scripts/basemaps/README.md`:
````markdown
# Planetary base maps

Raster PMTiles for the bodies other than Earth, from USGS Astrogeology global mosaics
(public domain; attributions in `sources.json`). Tools (WSL): `gdal-bin`, `~/.local/bin/pmtiles`.

```bash
cd /mnt/c/Users/Jerem/Projects/histmap/scripts/basemaps
bash test.sh                     # longitude handling test
setsid nohup ./build-all.sh > ~/histmap-data/basemaps/build-all.log 2>&1 &
bash sample.sh                   # zoom 0-2 samples for the web tests
```

Output: `~/histmap-data/basemaps/<slug>.pmtiles`. Upload them next to the marker tiles and set
`VITE_BASEMAP_BASE` when you build the site.
````

- [ ] **Step 2: Start the full build (detached) and wait for it**

Run: `wsl -e bash -lc 'pgrep -af "gdal|pmtiles convert|curl -fL" || echo idle; mkdir -p ~/histmap-data/basemaps; cd /mnt/c/Users/Jerem/Projects/histmap/scripts/basemaps && chmod +x *.sh && setsid nohup ./build-all.sh > ~/histmap-data/basemaps/build-all.log 2>&1 < /dev/null & echo started'`
Expected: `idle` then `started`.

Check with: `wsl -e bash -lc 'grep -E "^==|FAILED|max zoom" ~/histmap-data/basemaps/build-all.log'` (use the Monitor tool with an until-loop on `== done`, not sleep). The Moon source is 6 GB; the total download is about 10 GB.
Expected at the end: 13 lines `<slug>: max zoom <z>, <size>`, no `FAILED`, and `== done`.
If a body fails: read its error, fix `build.sh` (with a new case in `test.sh` first if it is a longitude or data-type problem), delete nothing else, and run `build-all.sh` again (it skips finished bodies).

- [ ] **Step 3: Check the result visually**

For Moon and Mars, save the zoom 1 tiles and look at them with the Read tool:
`wsl -e bash -lc 'cd ~/histmap-data/basemaps && for s in moon mars; do for x in 0 1; do ~/.local/bin/pmtiles tile $s.pmtiles 1 $x 0 > /mnt/c/Users/Jerem/Projects/histmap/.superpowers/sdd/$s-1-$x-0.jpg; done; done'`
Expected: Moon: the dark maria are on the near side, centred near longitude 0 (tile x=1 left part and tile x=0 right part). Mars: Olympus Mons and the Tharsis volcanoes are in the western half (tile x=0), Valles Marineris runs east of them. If the halves are swapped, the 0–360 split is wrong: add that case to `test.sh`, fix, rebuild.

- [ ] **Step 4: Make and commit the samples**

Run: `wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/basemaps/sample.sh'`
Expected: `moon.pmtiles` and `mars.pmtiles`, each below 1 MB.

```bash
git -C /c/Users/Jerem/Projects/histmap add scripts/basemaps web/public/sample/basemaps
git -C /c/Users/Jerem/Projects/histmap commit -m "basemaps: build-all, samples for the web tests

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Tokens, sky, raster and atlas base maps in the site

**Files:**
- Create: `web/src/tokens.js`, `web/src/earth-style.js`, `web/test/unit/tokens.test.js`
- Modify: `web/src/config.js`, `web/src/globes.js`, `web/src/basemap.js`, `web/src/main.js`, `web/test/unit/map-style.test.js`

**Interfaces:**
- Consumes: `sources.json` attributions (copied into `globes.js`), Plan B `baseStyle`, `mergeGlobes`.
- Produces:
  - `tokens.js`: `TOKENS` (object with the colour tokens of Global Constraints), `SKY` (MapLibre sky object).
  - `earth-style.js`: `atlasEarthStyle() → style`.
  - `config.js`: `BASEMAP_BASE` (default `./sample/basemaps/`); `EARTH_STYLE_URL` default becomes `'atlas'`.
  - `globes.js`: `GLOBE_CONFIG[slug].basemap` is one of `{ kind: 'atlas' }`, `{ kind: 'style', url }`, `{ kind: 'raster', file, attribution }`, `{ kind: 'fallback' }`. `mergeGlobes(entries, baseHref, config, dataBase, basemapBase = BASEMAP_BASE)` adds `url` to raster base maps.
  - `basemap.js`: `rasterStyle(url, attribution) → style`; `baseStyle(globe, fetchFn = fetch, timeoutMs = 10000, ensureArchive = async () => {}) → { style, usedFallback }`. Every style it returns has `sky: SKY`.

- [ ] **Step 1: Write the failing tests**

`web/test/unit/tokens.test.js`:
```js
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atlasEarthStyle } from '../../src/earth-style.js';
import { SKY, TOKENS } from '../../src/tokens.js';

describe('tokens', () => {
  it('has the spec colours', () => {
    expect(TOKENS).toMatchObject({
      space: '#070b1a', lapis: '#101a3a', land: '#4a3a2a', water: '#162347',
      ice: '#5d5f6b', gilt: '#c9a54a', parchment: '#efe3c4', ink: '#d8ccb0',
    });
  });

  it('CSS uses the same values', () => {
    const css = readFileSync(new URL('../../src/style.css', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(css).toContain(`--${name}: ${value};`);
    }
  });

  it('sky is valid in a style', () => {
    const s = { version: 8, sky: SKY, sources: {}, layers: [] };
    expect(validateStyleMin(s)).toEqual([]);
  });
});

describe('atlas Earth style', () => {
  it('is valid, uses OpenFreeMap vector tiles and the tokens', () => {
    const s = atlasEarthStyle();
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources.openmaptiles.url).toBe('https://tiles.openfreemap.org/planet');
    const byId = Object.fromEntries(s.layers.map((l) => [l.id, l]));
    expect(byId.background.paint['background-color']).toBe(TOKENS.land);
    expect(byId.water.paint['fill-color']).toBe(TOKENS.water);
    expect(byId.borders.paint['line-color']).toBe(TOKENS.gilt);
    expect(byId['country-labels'].layout['text-font']).toEqual(['Noto Sans Italic']);
    expect(s.sky).toEqual(SKY);
    expect(s.projection).toEqual({ type: 'globe' });
  });
});
```

Add to `web/test/unit/map-style.test.js` (new imports at the top: `rasterStyle` from `../../src/basemap.js`; `SKY` from `../../src/tokens.js`):
```js
describe('raster base maps', () => {
  const moon = { slug: 'moon', basemap: { kind: 'raster', url: 'http://site.test/b/moon.pmtiles', attribution: 'Moon: X' } };

  it('rasterStyle is valid and uses the pmtiles protocol', () => {
    const s = rasterStyle('http://site.test/b/moon.pmtiles', 'Moon: X');
    expect(validateStyleMin(s)).toEqual([]);
    expect(s.sources.basemap).toMatchObject({ type: 'raster', url: 'pmtiles://http://site.test/b/moon.pmtiles', tileSize: 256, attribution: 'Moon: X' });
    expect(s.layers.map((l) => l.id)).toEqual(['background', 'basemap', 'tint']);
    expect(s.sky).toEqual(SKY);
  });

  it('baseStyle checks the archive and uses it', async () => {
    const asked = [];
    const r = await baseStyle(moon, undefined, 10000, async (url) => { asked.push(url); });
    expect(asked).toEqual(['http://site.test/b/moon.pmtiles']);
    expect(r.usedFallback).toBe(false);
    expect(r.style.sources.basemap.type).toBe('raster');
  });

  it('raster base map falls back when its archive fails', async () => {
    const r = await baseStyle(moon, undefined, 10000, async () => { throw new Error('404'); });
    expect(r.usedFallback).toBe(true);
    expect(r.style.layers.map((l) => l.id)).toContain('graticule');
  });

  it('atlas kind needs no network', async () => {
    const r = await baseStyle({ slug: 'earth', basemap: { kind: 'atlas' } }, async () => { throw new Error('no fetch'); });
    expect(r.usedFallback).toBe(false);
    expect(r.style.sources.openmaptiles).toBeDefined();
  });

  it('every base style has the sky', async () => {
    expect(fallbackStyle().sky).toEqual(SKY);
  });
});

describe('mergeGlobes with raster base maps', () => {
  it('resolves raster URLs against the base map base', () => {
    const cfg = { mars: { basemap: { kind: 'raster', file: 'mars.pmtiles', attribution: 'Mars: X' } } };
    const g = mergeGlobes(ENTRIES, 'http://site.test/app/', cfg, './sample/', './sample/basemaps/');
    expect(g[1].basemap).toEqual({ kind: 'raster', file: 'mars.pmtiles', attribution: 'Mars: X', url: 'http://site.test/app/sample/basemaps/mars.pmtiles' });
  });
});
```

Also change the existing Plan B test `always has Earth, even without data` only if its expected `basemap` changes; it passes `CONFIG` explicitly, so it must not change.

Run: `cd web && npx vitest run`
Expected: FAIL — cannot load `../../src/tokens.js`; the new map-style tests fail (`rasterStyle` is not exported).

- [ ] **Step 2: Write `web/src/tokens.js` and `web/src/earth-style.js`**

`web/src/tokens.js`:
```js
// "Celestial atlas" colour tokens (spec 7). style.css repeats them as custom properties;
// test/unit/tokens.test.js checks that the two agree.
export const TOKENS = {
  space: '#070b1a',
  lapis: '#101a3a',
  land: '#4a3a2a',
  water: '#162347',
  ice: '#5d5f6b',
  gilt: '#c9a54a',
  parchment: '#efe3c4',
  ink: '#d8ccb0',
};

/** Globe halo: a faint gold horizon on the dark sky. */
export const SKY = {
  'sky-color': TOKENS.space,
  'horizon-color': TOKENS.gilt,
  'fog-color': TOKENS.lapis,
  'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.8,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.55, 5, 0.35, 7, 0],
};
```

`web/src/earth-style.js`:
```js
// "Celestial atlas" Earth base map on the OpenFreeMap vector tiles (OpenMapTiles schema).
// OpenMapTiles has no land layer: the background is the land, water is drawn on top.
import { GLYPHS_URL } from './config.js';
import { SKY, TOKENS as T } from './tokens.js';

const SRC = 'openmaptiles';
const name = ['coalesce', ['get', 'name:en'], ['get', 'name']];

export function atlasEarthStyle() {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: {
      [SRC]: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: '© OpenStreetMap contributors, OpenFreeMap',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': T.land } },
      {
        id: 'ice', type: 'fill', source: SRC, 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': T.ice, 'fill-opacity': 0.45 },
      },
      { id: 'water', type: 'fill', source: SRC, 'source-layer': 'water', paint: { 'fill-color': T.water } },
      {
        id: 'rivers', type: 'line', source: SRC, 'source-layer': 'waterway', minzoom: 5,
        paint: { 'line-color': T.water, 'line-width': 0.8 },
      },
      {
        id: 'borders', type: 'line', source: SRC, 'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': T.gilt, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 6, 1.2], 'line-opacity': 0.75 },
      },
      {
        id: 'country-labels', type: 'symbol', source: SRC, 'source-layer': 'place',
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 10,
          'text-transform': 'uppercase', 'text-letter-spacing': 0.18,
        },
        paint: { 'text-color': T.parchment, 'text-opacity': 0.7, 'text-halo-color': T.land, 'text-halo-width': 1 },
      },
      {
        id: 'city-labels', type: 'symbol', source: SRC, 'source-layer': 'place', minzoom: 4,
        filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 10 },
        paint: { 'text-color': T.ink, 'text-halo-color': T.land, 'text-halo-width': 1 },
      },
    ],
  };
}
```

- [ ] **Step 3: Change `config.js`, `globes.js`, `basemap.js`**

`web/src/config.js` — change the Earth line and add the base map line:
```js
// "atlas" = the site's own Earth style; "none" = fallback grid (e2e tests); any URL = that style.
export const EARTH_STYLE_URL = import.meta.env.VITE_EARTH_STYLE ?? 'atlas';
export const BASEMAP_BASE = import.meta.env.VITE_BASEMAP_BASE ?? './sample/basemaps/';
```

`web/src/globes.js` — replace the file:
```js
// The site's globe list: globes.json (data) merged with the site's base map config (spec 5.1, 5.2).
import { BASEMAP_BASE, DATA_BASE, EARTH_STYLE_URL } from './config.js';

// Attributions: scripts/basemaps/sources.json.
const USGS = {
  moon: 'Moon: NASA/GSFC/ASU LRO LROC WAC, USGS Astrogeology (public domain)',
  mars: 'Mars: NASA Viking, USGS Astrogeology (public domain)',
  mercury: 'Mercury: NASA/JHUAPL/CIW MESSENGER MDIS, USGS Astrogeology (public domain)',
  venus: 'Venus: NASA Magellan, USGS Astrogeology (public domain)',
  io: 'Io: NASA Galileo SSI and Voyager, USGS Astrogeology (public domain)',
  europa: 'Europa: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  ganymede: 'Ganymede: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  callisto: 'Callisto: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  titan: 'Titan: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)',
  enceladus: 'Enceladus: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)',
  pluto: 'Pluto: NASA/JHUAPL/SwRI New Horizons, USGS Astrogeology (public domain)',
  ceres: 'Ceres: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)',
  vesta: 'Vesta: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)',
};

function earthBasemap(url) {
  if (url === 'none') return { kind: 'fallback' };
  if (url === 'atlas') return { kind: 'atlas' };
  return { kind: 'style', url };
}

export const GLOBE_CONFIG = {
  earth: { basemap: earthBasemap(EARTH_STYLE_URL) },
  ...Object.fromEntries(Object.entries(USGS).map(([slug, attribution]) => [
    slug, { basemap: { kind: 'raster', file: `${slug}.pmtiles`, attribution } },
  ])),
};

function basemapOf(slug, config, basemapBase, baseHref) {
  const b = config[slug]?.basemap;
  if (!b || (b.kind === 'style' && b.url === 'none')) return { kind: 'fallback' };
  if (b.kind === 'raster') return { ...b, url: new URL(b.file, new URL(basemapBase, baseHref)).href };
  return b;
}

export function mergeGlobes(entries, baseHref, config = GLOBE_CONFIG, dataBase = DATA_BASE, basemapBase = BASEMAP_BASE) {
  const base = new URL(dataBase, baseHref);
  const globes = entries.map((e) => ({
    slug: e.slug,
    name: e.name,
    qid: e.qid,
    count: e.count,
    url: new URL(e.file, base).href,
    basemap: basemapOf(e.slug, config, basemapBase, baseHref),
  }));
  if (!globes.some((g) => g.slug === 'earth')) {
    globes.unshift({ slug: 'earth', name: 'Earth', qid: 2, count: 0, url: null, basemap: basemapOf('earth', config, basemapBase, baseHref) });
  }
  return globes;
}
```

`web/src/basemap.js` — replace the file:
```js
// Base maps: atlas Earth style, raster planet maps, a configured style, or the fallback grid (spec 5.2).
import { GLYPHS_URL } from './config.js';
import { atlasEarthStyle } from './earth-style.js';
import { SKY, TOKENS } from './tokens.js';

export function graticule(step = 30) {
  const features = [];
  for (let lon = -180; lon < 180; lon += step) {
    const coords = [];
    for (let lat = -85; lat <= 85; lat += 5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
  }
  for (let lat = -90 + step; lat < 90; lat += step) {
    const coords = [];
    for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
  }
  return { type: 'FeatureCollection', features };
}

export function fallbackStyle() {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: { graticule: { type: 'geojson', data: graticule() } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': TOKENS.lapis } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': TOKENS.gilt, 'line-width': 0.5, 'line-opacity': 0.35 } },
    ],
  };
}

const WORLD = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: [[[-180, -85.06], [180, -85.06], [180, 85.06], [-180, 85.06], [-180, -85.06]]] },
};

/** USGS mosaic with less saturation and a warm tint, to match the Earth style (spec 7). */
export function rasterStyle(url, attribution) {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: {
      basemap: { type: 'raster', url: `pmtiles://${url}`, tileSize: 256, attribution },
      tint: { type: 'geojson', data: WORLD },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': TOKENS.lapis } },
      {
        id: 'basemap', type: 'raster', source: 'basemap',
        paint: { 'raster-saturation': -0.35, 'raster-contrast': 0.08, 'raster-brightness-max': 0.9 },
      },
      { id: 'tint', type: 'fill', source: 'tint', paint: { 'fill-color': TOKENS.gilt, 'fill-opacity': 0.08 } },
    ],
  };
}

export async function baseStyle(globe, fetchFn = fetch, timeoutMs = 10000, ensureArchive = async () => {}) {
  const b = globe.basemap;
  if (b.kind === 'atlas') return { style: atlasEarthStyle(), usedFallback: false };
  if (b.kind === 'raster') {
    try {
      await ensureArchive(b.url);
      return { style: rasterStyle(b.url, b.attribution), usedFallback: false };
    } catch {
      return { style: fallbackStyle(), usedFallback: true };
    }
  }
  if (b.kind !== 'style') return { style: fallbackStyle(), usedFallback: false };
  try {
    const res = await fetchFn(b.url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const style = await res.json();
    return { style: { ...style, projection: { type: 'globe' }, sky: SKY }, usedFallback: false };
  } catch {
    return { style: fallbackStyle(), usedFallback: true };
  }
}
```

- [ ] **Step 4: Share the archive check in `web/src/main.js`**

Add this function inside `start()`, before `showGlobe`:
```js
  // pmtiles caches a failed header request, so an archive is added only after it loads.
  async function ensureArchive(url) {
    if (protocol.get(url)) return;
    const p = new PMTiles(url);
    await p.getHeader();
    protocol.add(p);
  }
```
In `showGlobe`, replace `const { style } = await baseStyle(globe);` with `const { style } = await baseStyle(globe, fetch, 10000, ensureArchive);` and replace the items archive block
```js
        if (!protocol.get(globe.url)) {
          const p = new PMTiles(globe.url);
          await p.getHeader();
          protocol.add(p);
        }
```
with `await ensureArchive(globe.url);` (keep the comment only on `ensureArchive`).

Also add a CSS file with the tokens so that the `CSS uses the same values` test can pass: at the top of `web/src/style.css` add
```css
:root {
  --space: #070b1a;
  --lapis: #101a3a;
  --land: #4a3a2a;
  --water: #162347;
  --ice: #5d5f6b;
  --gilt: #c9a54a;
  --parchment: #efe3c4;
  --ink: #d8ccb0;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd web && npx vitest run`
Expected: all pass (Plan B tests + 4 tokens tests + 6 new map-style tests).
Run: `cd web && npx playwright test`
Expected: `11 passed` (e2e uses `VITE_EARTH_STYLE=none`; Moon and Mars now load the committed sample base maps).

- [ ] **Step 6: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add web/src web/test/unit
git -C /c/Users/Jerem/Projects/histmap commit -m "web: atlas Earth style, raster planet base maps, globe halo

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Marker look from the tokens

**Files:**
- Modify: `web/src/items-layer.js`, `web/test/unit/map-style.test.js`

**Interfaces:**
- Consumes: `TOKENS`.
- Produces: circles with a `TOKENS.space` stroke (0.8 px) and labels in `TOKENS.parchment` with a `TOKENS.space` halo, `Noto Sans Italic`.

- [ ] **Step 1: Write the failing test** (add to `map-style.test.js`; import `TOKENS` from `../../src/tokens.js`)

```js
describe('marker look', () => {
  it('uses the tokens and the italic label font', () => {
    const s = withItems(fallbackStyle(), 'http://x/e.pmtiles', GROUPS, ['==', 1, 1]);
    const circles = s.layers.at(-2);
    const labels = s.layers.at(-1);
    expect(circles.paint['circle-stroke-color']).toBe(TOKENS.space);
    expect(circles.paint['circle-stroke-width']).toBe(0.8);
    expect(labels.paint['text-color']).toBe(TOKENS.parchment);
    expect(labels.paint['text-halo-color']).toBe(TOKENS.space);
    expect(labels.layout['text-font']).toEqual(['Noto Sans Italic']);
  });
});
```

Run: `cd web && npx vitest run test/unit/map-style.test.js` → Expected: FAIL (stroke colour `#000000`).

- [ ] **Step 2: Change `web/src/items-layer.js`**

Add `import { TOKENS } from './tokens.js';` and change the paint/layout values:
```js
      'circle-stroke-width': 0.8,
      'circle-stroke-color': TOKENS.space,
```
```js
      'text-font': ['Noto Sans Italic'],
```
```js
    paint: { 'text-color': TOKENS.parchment, 'text-halo-color': TOKENS.space, 'text-halo-width': 1.2 },
```

- [ ] **Step 3: Run the tests** — `cd web && npx vitest run` → all pass.

- [ ] **Step 4: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add web/src/items-layer.js web/test/unit/map-style.test.js
git -C /c/Users/Jerem/Projects/histmap commit -m "web: marker stroke and labels from the atlas tokens

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Pigment palette with a contrast and colour-blind test

**Files:**
- Create: `web/test/unit/palette.test.js`
- Modify: `builder/groups.toml` (colours only), `web/public/sample/groups.json` (regenerated)

**Interfaces:**
- Consumes: `TOKENS`; `builder/groups.toml`; `web/public/sample/groups.json`.
- Produces: 11 group colours that pass the test. The builder writes them into `groups.json`.

- [ ] **Step 1: Write the failing test `web/test/unit/palette.test.js`**

```js
// Spec 7: marker colours must have sufficient contrast on the dark map and stay apart for
// colour-blind users (simulation: Machado et al. 2009, severity 1.0; distance: CIE76 ΔE).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOKENS } from '../../src/tokens.js';

const MIN_CONTRAST_DARK = 3; // against space and water
const MIN_CONTRAST_LAND = 2; // against land (the dark stroke helps too)
const MIN_DE_NORMAL = 20;
const MIN_DE_CVD = 7;

const toml = readFileSync(new URL('../../../builder/groups.toml', import.meta.url), 'utf8');
const TOML_GROUPS = [...toml.matchAll(/id = "([a-z]+)"\s*\nname = "[^"]*"\s*\ncolor = "(#[0-9A-Fa-f]{6})"/g)]
  .map(([, id, color]) => ({ id, color: color.toUpperCase() }));
const SAMPLE = JSON.parse(readFileSync(new URL('../../public/sample/groups.json', import.meta.url), 'utf8'));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (h) => {
  const [r, g, b] = hex(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
function lab(rgbLin) {
  const [r, g, b] = rgbLin.map((v) => Math.min(1, Math.max(0, v)));
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function view(h, mode) {
  const c = hex(h).map(lin);
  if (!mode) return lab(c);
  const m = MACHADO[mode];
  return lab(m.map((row) => row[0] * c[0] + row[1] * c[1] + row[2] * c[2]));
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('group palette', () => {
  it('groups.toml has 11 groups and the sample data uses the same colours', () => {
    expect(TOML_GROUPS.length).toBe(11);
    expect(SAMPLE.map((g) => g.color.toUpperCase())).toEqual(TOML_GROUPS.map((g) => g.color));
  });

  it('every colour has sufficient contrast on the dark map', () => {
    for (const g of TOML_GROUPS) {
      expect(contrast(g.color, TOKENS.space), `${g.id} on space`).toBeGreaterThanOrEqual(MIN_CONTRAST_DARK);
      expect(contrast(g.color, TOKENS.water), `${g.id} on water`).toBeGreaterThanOrEqual(MIN_CONTRAST_DARK);
      expect(contrast(g.color, TOKENS.land), `${g.id} on land`).toBeGreaterThanOrEqual(MIN_CONTRAST_LAND);
    }
  });

  it('groups stay apart under colour-blind simulation', () => {
    for (const mode of [null, 'protan', 'deutan']) {
      const min = mode ? MIN_DE_CVD : MIN_DE_NORMAL;
      for (let i = 0; i < TOML_GROUPS.length; i++) {
        for (let j = i + 1; j < TOML_GROUPS.length; j++) {
          const a = TOML_GROUPS[i];
          const b = TOML_GROUPS[j];
          const d = dE(view(a.color, mode), view(b.color, mode));
          expect(d, `${a.id} vs ${b.id} (${mode ?? 'normal'}): ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(min);
        }
      }
    }
  });
});
```

Run: `cd web && npx vitest run test/unit/palette.test.js`
Expected: FAIL. Read which pairs and contrasts fail (for example `religion on space`, or `military vs natural (deutan)`). This is the list for Step 2.

- [ ] **Step 2: Choose pigment colours that pass**

Start from these pigment values in `builder/groups.toml` (keep the order and ids):
settlements bone white `#EDE3C8`, military vermilion `#E4572E`, buildings ochre `#D08A2E`, archaeology madder rose `#D46A92`, natural malachite `#3DAE78`, events orpiment `#F2CC3A`, transport verdigris `#4CC3BA`, religion lapis `#7F98F2`, education smalt violet `#B592EE`, space silver `#AEBFD3`, other umber grey `#A39883`.

Run the test. For each failure, change only the named colour: raise its lightness for a contrast failure; for a ΔE failure, move one of the two colours in lightness (the colour-blind simulations keep lightness differences best) or in hue on the blue–yellow axis. Keep each colour recognisable as its pigment name. Repeat until the test passes. Do not lower the thresholds; if after ten rounds a pair still fails, write a ledger ruling with the pair, its ΔE, and the reason, and lower only `MIN_DE_CVD` to the smallest value that passes (not below 5).

Then regenerate the sample data: `wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/build-sample-tiles.sh'`.

- [ ] **Step 3: Run the tests**

Run: `cd web && npx vitest run && npx playwright test`
Run: `wsl -e bash -lc 'cd /mnt/c/Users/Jerem/Projects/histmap/builder && CARGO_TARGET_DIR=$HOME/.cache/histmap-target cargo test -q 2>&1 | grep "test result"'`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/groups.toml web/public/sample web/test/unit/palette.test.js
git -C /c/Users/Jerem/Projects/histmap commit -m "palette: pigment group colours with contrast and colour-blind test

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Camera turn on globe change

**Files:**
- Create: `web/src/camera.js`, `web/test/unit/camera.test.js`
- Modify: `web/src/main.js`

**Interfaces:**
- Produces: `globeChangeCamera(reducedMotion: boolean) → { start: CameraOptions, end: EaseToOptions | null }`. `start` is used with `map.jumpTo`, `end` (if not null) with `map.easeTo`.

- [ ] **Step 1: Write the failing test `web/test/unit/camera.test.js`**

```js
import { describe, expect, it } from 'vitest';
import { globeChangeCamera } from '../../src/camera.js';

describe('globeChangeCamera', () => {
  it('turns the globe slowly by 60 degrees', () => {
    const c = globeChangeCamera(false);
    expect(c.start).toEqual({ center: [-60, 20], zoom: 1.5, bearing: 0, pitch: 0 });
    expect(c.end).toMatchObject({ center: [0, 20], zoom: 1.5, duration: 2500 });
  });

  it('reduced motion jumps without animation', () => {
    expect(globeChangeCamera(true)).toEqual({ start: { center: [0, 20], zoom: 1.5, bearing: 0, pitch: 0 }, end: null });
  });
});
```

Run: `cd web && npx vitest run test/unit/camera.test.js` → Expected: FAIL (cannot load `camera.js`).

- [ ] **Step 2: Write `web/src/camera.js`**

```js
// Camera on globe change (spec 7): one slow turn; none with reduced motion.
const REST = { center: [0, 20], zoom: 1.5, bearing: 0, pitch: 0 };

export function globeChangeCamera(reducedMotion) {
  if (reducedMotion) return { start: { ...REST }, end: null };
  return {
    start: { ...REST, center: [-60, 20] },
    end: { center: [0, 20], zoom: 1.5, duration: 2500, easing: (t) => 1 - (1 - t) ** 3 },
  };
}
```

- [ ] **Step 3: Use it in `web/src/main.js`**

Add `import { globeChangeCamera } from './camera.js';`. In `showGlobe`, add a second parameter `animate = false`, and right after `map.setStyle(full, { diff: false });` add:
```js
    if (animate) {
      const { end } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (end) map.easeTo(end);
    }
```
In the globe menu callback, replace `map.jumpTo({ center: [0, 20], zoom: 1.5 }); showGlobe(slug);` with:
```js
    const { start } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
    map.jumpTo(start);
    showGlobe(slug, true);
```

- [ ] **Step 4: Run the tests** — `cd web && npx vitest run && npx playwright test` → all pass (`idle` fires after the ease, so `ready` still works).

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add web/src/camera.js web/src/main.js web/test/unit/camera.test.js
git -C /c/Users/Jerem/Projects/histmap commit -m "web: slow camera turn on globe change, none with reduced motion

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Atlas UI — fonts, panels, brass slider, catalogue card, layout

**Files:**
- Modify: `web/package.json` (fonts), `web/src/main.js` (font imports), `web/src/timescale.js`, `web/src/ui.js`, `web/src/style.css`, `web/index.html`, `web/test/unit/timescale.test.js`
- Create: `web/test/e2e/atlas.spec.js`

**Interfaces:**
- Consumes: `posOf`, `formatYear`, `TOKENS` (as CSS custom properties).
- Produces: `timescale.js` `eraTicks(current?) → { pos: number, label: string }[]` for the era boundaries −499 (500 BCE), 500, 1000, 1500, 1800, 1900, 1950; `ui.js` `buildEraTicks()` fills `#ticks`.

- [ ] **Step 1: Install the fonts**

Run: `cd web && npm install @fontsource/cormorant-garamond@^5.3.0 @fontsource/eb-garamond@^5.3.0 @fontsource/ibm-plex-mono@^5.3.0`
Expected: added 3 packages.

- [ ] **Step 2: Write the failing tests**

Add to `web/test/unit/timescale.test.js` (import `eraTicks`):
```js
describe('eraTicks', () => {
  it('marks the era boundaries in slider order', () => {
    const t = eraTicks(2026);
    expect(t.map((x) => x.label)).toEqual(['500 BCE', '500 CE', '1000', '1500', '1800', '1900', '1950']);
    expect(t.map((x) => x.pos)).toEqual([...t.map((x) => x.pos)].sort((a, b) => a - b));
    expect(t[3].pos).toBe(600);
  });
});
```

`web/test/e2e/atlas.spec.js`:
```js
import { expect, test } from '@playwright/test';

async function open(page, hash = '') {
  await page.route('https://en.wikipedia.org/api/rest_v1/**', (r) => r.fulfill({ json: { extract: 'Summary.', thumbnail: null, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/X' } } } }));
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.histmap?.ready === true);
}

test('fonts are self-hosted and loaded', async ({ page }) => {
  const external = [];
  page.on('request', (r) => { if (r.url().includes('fonts.googleapis') || r.url().includes('fonts.gstatic')) external.push(r.url()); });
  await open(page);
  const ok = await page.evaluate(async () => {
    await document.fonts.ready;
    return ['600 24px "Cormorant Garamond"', '16px "EB Garamond"', '13px "IBM Plex Mono"'].map((f) => document.fonts.check(f));
  });
  expect(ok).toEqual([true, true, true]);
  expect(external).toEqual([]);
});

test('slider shows the era ticks', async ({ page }) => {
  await open(page);
  await expect(page.locator('#ticks .tick')).toHaveCount(7);
  await expect(page.locator('#ticks .tick').first()).toHaveText('500 BCE');
});

test('moon uses its raster base map', async ({ page }) => {
  await open(page, '#globe=moon');
  const src = await page.evaluate(() => window.histmap.map.getSource('basemap')?.url);
  expect(src).toContain('basemaps/moon.pmtiles');
});

test('phone layout has no overlaps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const boxes = await page.evaluate(() => {
    const ids = ['top', 'panel-toggle', 'time'];
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const attr = document.querySelector('.maplibregl-ctrl-attrib').getBoundingClientRect();
    const nav = document.querySelector('.maplibregl-ctrl-group').getBoundingClientRect();
    return [...ids.map((id) => ({ id, ...r(id).toJSON() })), { id: 'attrib', ...attr.toJSON() }, { id: 'nav', ...nav.toJSON() }];
  });
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlap(boxes[i], boxes[j]), `${boxes[i].id} overlaps ${boxes[j].id}`).toBe(false);
    }
  }
  const time = boxes.find((b) => b.id === 'time');
  expect(time.right).toBeLessThanOrEqual(390);
  expect(time.width).toBeGreaterThan(300);
});

test('catalogue card: drop cap and mono dates', async ({ page }) => {
  await open(page);
  const target = await page.evaluate(() => {
    const { map } = window.histmap;
    const f = map.queryRenderedFeatures({ layers: ['items-circles'] })[0];
    const p = map.project(f.geometry.coordinates);
    return { x: p.x, y: p.y };
  });
  const box = await page.locator('#map canvas').boundingBox();
  await page.mouse.click(box.x + target.x, box.y + target.y);
  await expect(page.locator('#info')).toBeVisible();
  const style = await page.evaluate(() => ({
    dates: getComputedStyle(document.getElementById('info-dates')).fontFamily,
    cap: getComputedStyle(document.getElementById('info-heading'), '::first-letter').fontSize,
    heading: getComputedStyle(document.getElementById('info-heading')).fontSize,
  }));
  expect(style.dates).toContain('IBM Plex Mono');
  expect(parseFloat(style.cap)).toBeGreaterThan(parseFloat(style.heading));
});
```

Run: `cd web && npx vitest run test/unit/timescale.test.js` → FAIL (`eraTicks` is not exported).
Run: `cd web && npx playwright test test/e2e/atlas.spec.js` → Expected: FAIL for fonts, ticks, phone layout, catalogue card (`moon uses its raster base map` passes since Task 3).

- [ ] **Step 3: Implement**

`web/src/timescale.js` — add at the end (and `import { formatYear } from './years.js';` at the top):
```js
const ERA_BOUNDARIES = [-499, 500, 1000, 1500, 1800, 1900, 1950];

/** Tick marks for the slider: the era boundaries of spec 4.3. */
export function eraTicks(current = CURRENT_YEAR) {
  return ERA_BOUNDARIES.map((y) => ({ pos: posOf(y, current), label: formatYear(y) }));
}
```

`web/src/ui.js` — add the import `eraTicks` from `./timescale.js` and this function:
```js
export function buildEraTicks() {
  const box = $('ticks');
  box.replaceChildren(...eraTicks().map((t) => {
    const el = document.createElement('span');
    el.className = 'tick';
    el.style.left = `${(t.pos / SLIDER_MAX) * 100}%`;
    el.textContent = t.label;
    return el;
  }));
}
```

`web/index.html` — inside `.ranges`, after the two inputs, add `<div id="ticks" aria-hidden="true"></div>`. Change the heading of the filters from `<h2>Types</h2>` to `<h2>Kinds of place</h2>` only if the executor thinks it reads better; otherwise keep it (optional, no test).

`web/src/main.js` — at the top, after the MapLibre CSS import:
```js
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
```
and call `buildEraTicks();` after `bindSlider(…)` (add it to the `ui.js` import list).

`web/src/style.css` — replace the whole file:
```css
:root {
  --space: #070b1a;
  --lapis: #101a3a;
  --land: #4a3a2a;
  --water: #162347;
  --ice: #5d5f6b;
  --gilt: #c9a54a;
  --parchment: #efe3c4;
  --ink: #d8ccb0;
  --panel: rgba(9, 13, 30, 0.84);
  --serif: 'EB Garamond', Georgia, serif;
  --display: 'Cormorant Garamond', Georgia, serif;
  --mono: 'IBM Plex Mono', ui-monospace, monospace;
}

html, body { margin: 0; height: 100%; }
body {
  font-family: var(--serif);
  color: var(--ink);
  background:
    radial-gradient(1px 1px at 12% 18%, rgba(239, 227, 196, 0.55) 50%, transparent 51%),
    radial-gradient(1px 1px at 72% 12%, rgba(239, 227, 196, 0.45) 50%, transparent 51%),
    radial-gradient(1px 1px at 38% 78%, rgba(239, 227, 196, 0.4) 50%, transparent 51%),
    radial-gradient(1px 1px at 88% 64%, rgba(239, 227, 196, 0.5) 50%, transparent 51%),
    radial-gradient(1px 1px at 55% 42%, rgba(239, 227, 196, 0.3) 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 22% 58%, rgba(201, 165, 74, 0.5) 50%, transparent 51%),
    radial-gradient(ellipse at 50% 45%, var(--lapis) 0%, var(--space) 70%);
  background-size: 310px 310px, 270px 270px, 390px 390px, 350px 350px, 230px 230px, 520px 520px, 100% 100%;
}
#map { position: absolute; inset: 0; }

#top, #filters, #time, #info, #message, #panel-toggle {
  position: absolute; z-index: 3;
  background: var(--panel);
  border: 1px solid rgba(201, 165, 74, 0.55);
  box-shadow: inset 0 0 0 3px var(--panel), inset 0 0 0 4px rgba(201, 165, 74, 0.18);
  border-radius: 2px; padding: 10px 12px;
  backdrop-filter: blur(4px);
}
h2 { font-family: var(--display); font-weight: 600; color: var(--parchment); letter-spacing: 0.02em; }

#top { top: 12px; left: 12px; display: flex; gap: 10px; align-items: center; font-variant: small-caps; letter-spacing: 0.06em; }
#top select {
  font: inherit; font-variant: normal; color: var(--parchment); background: transparent;
  border: 0; border-bottom: 1px solid var(--gilt); padding: 2px 4px;
}
#top select option { background: var(--space); }

#filters { top: 62px; left: 12px; width: 230px; max-height: calc(100% - 190px); overflow: auto; }
#filters h2 { font-size: 17px; margin: 0 0 6px; }
#groups label, .check { display: flex; gap: 8px; align-items: center; font-size: 14px; margin: 4px 0; cursor: pointer; }
input[type='checkbox'] { accent-color: var(--gilt); }
.swatch { width: 10px; height: 10px; border-radius: 50%; display: inline-block; box-shadow: 0 0 0 1px var(--space), 0 0 0 2px rgba(201, 165, 74, 0.5); }
#about summary { cursor: pointer; font-variant: small-caps; letter-spacing: 0.06em; color: var(--gilt); margin-top: 6px; }
#about p { font-size: 13px; line-height: 1.4; }

#panel-toggle { display: none; top: 62px; left: 12px; color: var(--parchment); font: inherit; font-variant: small-caps; letter-spacing: 0.06em; cursor: pointer; }

#time {
  left: 50%; transform: translateX(-50%); bottom: 42px;
  width: min(720px, calc(100% - 180px));
  display: flex; gap: 12px; align-items: center; padding: 10px 14px 22px;
}
#time span { font-family: var(--mono); font-size: 12px; min-width: 70px; color: var(--parchment); }
#to-label { text-align: right; }
.ranges { position: relative; flex: 1; height: 26px; }
.ranges::before {
  content: ''; position: absolute; left: 0; right: 0; top: 12px; height: 2px;
  background: linear-gradient(90deg, #7a5d22, var(--gilt), #7a5d22);
}
.ranges input { position: absolute; inset: 0; width: 100%; margin: 0; pointer-events: none; background: none; appearance: none; -webkit-appearance: none; }
.ranges input::-webkit-slider-runnable-track { background: none; height: 26px; }
.ranges input::-moz-range-track { background: none; }
.ranges input::-webkit-slider-thumb {
  pointer-events: auto; -webkit-appearance: none; appearance: none;
  width: 13px; height: 13px; margin-top: 6px; transform: rotate(45deg);
  background: var(--gilt); border: 1px solid var(--parchment); cursor: grab;
}
.ranges input::-moz-range-thumb {
  pointer-events: auto; width: 12px; height: 12px; transform: rotate(45deg); border-radius: 0;
  background: var(--gilt); border: 1px solid var(--parchment); cursor: grab;
}
.ranges input:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--parchment); outline-offset: 2px; }
#ticks { position: absolute; left: 0; right: 0; top: 26px; height: 0; }
#ticks .tick {
  position: absolute; transform: translateX(-50%); font-size: 10px; font-variant: small-caps;
  letter-spacing: 0.05em; color: var(--gilt); white-space: nowrap;
}
#ticks .tick::before { content: ''; position: absolute; left: 50%; top: -12px; width: 1px; height: 7px; background: var(--gilt); }

#message { top: 12px; left: 50%; transform: translateX(-50%); font-style: italic; color: var(--parchment); }

#info { top: 120px; right: 12px; width: 310px; max-height: calc(100% - 230px); overflow: auto; }
#info img { max-width: 100%; display: block; margin: 4px 0 10px; padding: 3px; border: 1px solid var(--gilt); background: var(--space); }
#info-heading { font-size: 24px; line-height: 1.15; margin: 4px 0 6px; }
#info-heading::first-letter { font-size: 2.2em; float: left; line-height: 0.85; margin: 4px 6px 0 0; color: var(--gilt); }
#info-dates { font-family: var(--mono); font-size: 12px; color: var(--gilt); margin: 0; }
#info-group { font-variant: small-caps; letter-spacing: 0.06em; font-size: 13px; margin: 2px 0 8px; }
#info-extract { font-size: 15px; line-height: 1.45; }
#info-link { color: var(--gilt); }
#info-close { float: right; background: none; border: 0; color: var(--parchment); font-size: 22px; cursor: pointer; }

.maplibregl-ctrl-attrib { background: var(--panel) !important; color: var(--ink); font-family: var(--serif); }
.maplibregl-ctrl-attrib a { color: var(--ink) !important; }

@media (max-width: 640px) {
  #panel-toggle { display: block; }
  #filters { display: none; top: 108px; }
  #filters.open { display: block; }
  #time { width: calc(100% - 50px); bottom: 44px; padding: 10px 10px 22px; }
  #time span { min-width: 52px; font-size: 11px; }
  #ticks .tick:nth-child(even) { display: none; }
  #info { left: 12px; right: 12px; width: auto; top: auto; bottom: 130px; max-height: 45%; }
}
```

- [ ] **Step 4: Run the tests**

Run: `cd web && npx vitest run && npx playwright test`
Expected: all unit tests and all e2e tests (11 + 5) pass. If `phone layout has no overlaps` fails, read the failure message (which two boxes), move the lower one up or shrink the named element in the `@media` block, and run again. Do not remove the test.

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add web/package.json web/package-lock.json web/index.html web/src web/test
git -C /c/Users/Jerem/Projects/histmap commit -m "web: celestial atlas UI (fonts, panels, brass slider, catalogue card)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Visual review, docs, and spec update

**Files:**
- Create: `web/test/e2e/screens.spec.js`
- Modify: `web/README.md`, `docs/superpowers/specs/2026-09-28-histmap-design.md` (Sections 5.2, 7)

- [ ] **Step 1: Write a screenshot spec that also fails on page errors**

`web/test/e2e/screens.spec.js`:
```js
import { expect, test } from '@playwright/test';

const VIEWS = [
  { name: 'desktop-earth', size: { width: 1280, height: 800 }, hash: '' },
  { name: 'desktop-moon', size: { width: 1280, height: 800 }, hash: '#globe=moon' },
  { name: 'desktop-mars', size: { width: 1280, height: 800 }, hash: '#globe=mars' },
  { name: 'phone-earth', size: { width: 390, height: 844 }, hash: '' },
];

for (const v of VIEWS) {
  test(`screens: ${v.name}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(v.size);
    await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
    await page.goto(`/${v.hash}`);
    await page.waitForFunction(() => window.histmap?.ready === true);
    await page.screenshot({ path: `test-results/screens/${v.name}.png` });
    expect(errors).toEqual([]);
  });
}
```

Run: `cd web && npx playwright test test/e2e/screens.spec.js`
Expected: `4 passed`. Look at each PNG in `web/test-results/screens/` with the Read tool. Check against spec 7: dark lapis background with stars, faint gold halo, gilt-bordered panels, brass slider with diamond handles and era ticks, serif titles, mono years; Moon and Mars show their USGS mosaics with a warm, less saturated look. Fix what does not match (CSS or style values only), then run all tests again.

- [ ] **Step 2: Check the real Earth style once (network)**

Build without `VITE_EARTH_STYLE` and open it with a short Playwright script (as in Plan B Task 7): confirm `atlasEarthStyle` loads from OpenFreeMap, the country labels render in Noto Sans Italic, and there are no console errors. Save one screenshot and look at it.

- [ ] **Step 3: Update the docs**

`web/README.md` — add to the build section:
```markdown
- `VITE_BASEMAP_BASE`: the URL of the directory with the planet base maps `<slug>.pmtiles`
  (default `./sample/basemaps/`, which has only Moon and Mars at zoom 0–2). See `scripts/basemaps/README.md`.
- `VITE_EARTH_STYLE`: `atlas` (default, the site's own style on OpenFreeMap tiles), `none`, or a style URL.
```

Spec — Section 5.2: replace the Moon/Mars bullet with "Moon, Mars, and 11 other bodies: raster PMTiles made by `scripts/basemaps/` from USGS Astrogeology global mosaics (list and attributions in `scripts/basemaps/sources.json`), maximum zoom 6." Section 7: change "labels in a small serif font" to "labels in Noto Sans Italic (OpenFreeMap provides no serif glyphs)".

- [ ] **Step 4: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add web/test/e2e/screens.spec.js web/README.md docs/superpowers/specs/2026-09-28-histmap-design.md web/src
git -C /c/Users/Jerem/Projects/histmap commit -m "web: screenshot checks, docs for base maps and the atlas style

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

## After this plan

- Upload: marker tiles (`~/histmap-data/tiles/`) and base maps (`~/histmap-data/basemaps/*.pmtiles`) to R2, then build the site with `VITE_DATA_BASE` and `VITE_BASEMAP_BASE`. This needs the user's Cloudflare account: ask first.
- Deferred minors from Plan B (accessibility, rounding drift) can be a small Plan D.
