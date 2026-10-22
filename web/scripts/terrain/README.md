# Terrain raster (Natural Earth II)

`build.sh` makes the painted world raster for the strategy map: Natural Earth II with shaded
relief and water (`NE2_HR_LC_SR_W_DR`, 10 m, public domain). Run it in WSL (needs GDAL,
`pmtiles`, `curl`, `unzip`).

    bash web/scripts/terrain/build.sh                       # full: z0-6 -> web/public/data/terrain/ne2.pmtiles (ignored)
    bash web/scripts/terrain/build.sh --maxzoom 3 --out web/public/sample/terrain/ne2.pmtiles   # sample, in git

Step 5 of the data build order in `../../README.md` (borders → cities → provinces → states → terrain;
the raster does not read the other steps, so it can also run first).
Options: `--maxzoom N` (default 6), `--out FILE`, `--cache DIR` (default `../histmap-cities-cache/terrain`,
next to the repository, outside git).

Steps: download the zip (checked against a fixed sha256), warp to Web Mercator (EPSG:3857) at
256 px tiles, write MBTiles with WebP tiles (quality 85), add overview levels with `gdaladdo`,
convert with `pmtiles convert`. The work runs in the WSL home folder; only a finished archive
reaches the output path.

- Source zip sha256: `e4a6e27c121cab119835ac38f17695768011d12a2a7d9e57d5cddf65566fcec0` (310 MB)
- Full archive (z0-6): 99,173,288 bytes (95 MB), sha256 `d7ea7c218feefa1ea1191103e838bb399a7b6b15d158247ad1ebb088020536b8`
- Sample archive (z0-3): 2,078,845 bytes (2.0 MB), sha256 `cae7653d2d30adc75b3005d0c48781c2255f0709f5405251035999c277d9eab4`

Check an archive with `pmtiles show <file>`: tile type `webp`, bounds about +-85.05 latitude, min zoom 0.

The relief shading of the today era is not built here: the style reads the Terrain Tiles of AWS Open Data
(terrarium PNG, `TERRARIUM_TILES` in `src/era-styles/today.js`) at run time.

Attribution: "Terrain: Natural Earth II (public domain); relief: Terrain Tiles (Mapzen and AWS Open Data;
SRTM, GMTED, ETOPO1 and others)."
