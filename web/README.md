# histmap web site

Static site: MapLibre globe with the markers from the builder (`../builder`).
Design: `docs/superpowers/specs/2026-09-28-histmap-design.md`, section 5.

## Develop

```bash
cd web
npm install
npm run dev        # http://localhost:5173, uses public/sample/
npm test           # unit tests (Vitest)
npx playwright install chromium
npm run e2e        # end-to-end tests (Playwright, offline base map)
```

`public/sample/` is made from the builder's real sample fixture:
`wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/scripts/build-sample-tiles.sh'`.

## Build for production

```bash
VITE_DATA_BASE=https://<tiles-host>/ npm run build
```

- `VITE_DATA_BASE`: the URL of the directory with `globes.json`, `groups.json` and the `.pmtiles` files
  (default `./sample/`).
- `VITE_EARTH_STYLE`: Earth base map style URL (default OpenFreeMap Positron; `none` = fallback grid).

Upload `dist/` to the static host. The tile host must allow range requests and CORS
(spec 2.3: methods GET/HEAD, headers `range` and `if-match`, exposed header `etag`).

MapLibre v6 starts its web worker from a separate file. Vite bundles that worker
(`src/main.js` imports it with `?worker&url` and calls `setWorkerUrl`); do not remove this.

## Base maps and Earth style

- `VITE_BASEMAP_BASE`: the URL of the directory with the planet base maps `<slug>.pmtiles`
  (default `./sample/basemaps/`, which has only Moon and Mars at zoom 0–2). See `../scripts/basemaps/README.md`.
- `VITE_EARTH_STYLE`: `atlas` (default, the site's own style on OpenFreeMap tiles), `none`, or a style URL.

## Map data of the era styles

The era styles read their own data next to the markers (`VITE_DATA_BASE`): border snapshots, city names,
province names and lines, the state and language lists and the terrain raster. The full set goes to `public/data/`
(ignored by git); the sample in `public/sample/` is in git. Each step reads the output of the steps
before it, so build them in this order (details and options in each script's README):

```bash
cd web
# 1. Borders: the snapshots of all years (scripts/borders/README.md)
npm run borders -- --out public/data --cache ../../histmap-borders-cache
# 2. Cities: the city names per year; reads the borders (scripts/cities/README.md)
npm run cities -- --out public/data
# 3. Provinces: the province names and lines of the today era; reads the borders (scripts/provinces/README.md)
npm run provinces -- --out public/data
# 4. States and languages: the items without a marker label in the today era; the states read the
#    cities (scripts/cities/README.md)
npm run states -- --out public/data
npm run languages -- --out public/data
# 5. Terrain: the painted world raster of the today era, in WSL (scripts/terrain/README.md)
wsl -e bash -lc 'bash /mnt/c/Users/Jerem/Projects/histmap/web/scripts/terrain/build.sh'
```

For the sample, use `--out public/sample --bbox -12,34,42,62` in steps 2-4 (the borders and the terrain
have their own sample commands in their READMEs). The relief of the today era is not built: the style reads
the Terrain Tiles of AWS Open Data at run time. The old coasts of the older eras (`src/era-styles/old-water.json`)
are built into the app, not into the data folder: `npm run coasts` (scripts/coasts/README.md). To run the dev server on the full set:
`VITE_DATA_BASE=./data/ VITE_BASEMAP_BASE=./data/basemaps/ npm run dev`.
