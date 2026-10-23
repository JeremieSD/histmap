# Terrain raster (Natural Earth II)

`build.sh` makes the painted world raster of the strategy maps of all six eras (the today era and,
from Plan I, the five older eras, each toned to its paper in `src/era-styles/`): Natural Earth II with shaded
relief and water (`NE2_HR_LC_SR_W_DR`, 10 m, public domain). Run it in WSL (needs GDAL,
`pmtiles`, `curl`, `unzip`).

    bash web/scripts/terrain/build.sh                       # full: z0-5 -> web/public/data/terrain/ne2.pmtiles (ignored)
    bash web/scripts/terrain/build.sh --maxzoom 2 --out web/public/sample/terrain/ne2.pmtiles   # sample, in git

Step 5 of the data build order in `../../README.md` (borders → cities → provinces → states → languages → terrain;
the raster does not read the other steps, so it can also run first).
Options: `--maxzoom N` (default 5), `--out FILE`, `--cache DIR` (default `../histmap-cities-cache/terrain`,
next to the repository, outside git).

Steps: download the zip (checked against a fixed sha256), warp to Web Mercator (EPSG:3857) at
512 px tiles (zoom N is 512 * 2^N pixels around the world; z5 = 16384 px, about the source
resolution; 512 px tiles need a third of the requests of 256 px tiles), write MBTiles with WebP tiles
(quality 85), add overview levels with `gdaladdo` (WebP too: the open options `TILE_FORMAT=WEBP
QUALITY=85`; without them the overviews are PNG, about 100 KB a tile), convert with `pmtiles convert`. The work runs in the WSL home folder; only a finished archive
reaches the output path.

- Source zip sha256: `e4a6e27c121cab119835ac38f17695768011d12a2a7d9e57d5cddf65566fcec0` (310 MB)
- Full archive (z0-5): 20,780,756 bytes (20 MB), sha256 `c5b1e895e20a881ca6f83e9533213defce296ccb67c3d0d74290d40bd6877791`
- Sample archive (z0-2): 548,527 bytes (0.5 MB), sha256 `1d40bf02d8d9ac3998791cec33e0d8af7f098093e34f8a8e8f5db675347ed853`

Check an archive with `pmtiles show <file>`: tile type `webp`, bounds about +-85.05 latitude, min zoom 0.

The relief shading of the eras is not built here: the style reads the Terrain Tiles of AWS Open Data
(terrarium PNG, `RELIEF_TILES` in `src/relief.js`) at run time, through the `relief` protocol: flat tiles,
not one console error per tile, when AWS cannot be reached.

Attribution: "Terrain: Natural Earth II (public domain); relief: Terrain Tiles (Mapzen and AWS Open Data;
SRTM, GMTED, ETOPO1 and others)."
