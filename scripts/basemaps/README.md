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
