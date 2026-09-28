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
  (default `./sample/basemaps/`, which has only Moon and Mars at zoom 0–2). See `scripts/basemaps/README.md`.
- `VITE_EARTH_STYLE`: `atlas` (default, the site's own style on OpenFreeMap tiles), `none`, or a style URL.
