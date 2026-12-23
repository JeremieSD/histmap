# histmap

histmap shows English Wikipedia articles as markers on a 3D globe. It shows Earth and other bodies (the Moon,
Mars, Io, Titan and more). A time slider shows the items of a period, and the Earth map changes its style for each
era (from a Ptolemaic map to a modern strategy map), with the historical borders of the selected year.

**Live site:** https://histmap-1nn.pages.dev

The **Countries** tab shows for each of 197 countries the current situation, how it got here (the turning points of its
history, with a small map of the borders of that year), the armed groups, what is likely to come next, the long term (population, fertility, AI, economy, climate), and what each political party wants, with sources.
**Compare** puts the countries on one world map and side by side, **Armed groups** follows the groups across borders,
**Forecasts** gives each prediction a percentage and tests it later, and **Old states** tells the story of 402 states of the past: click on
one on an old map
([`web/README.md`](web/README.md), "Countries tab").

## How it works

- The data comes from an offline import of the Wikidata JSON dump (English Wikipedia articles with coordinates).
- A Rust builder (`builder/`) makes the marker tiles (PMTiles) and the SQL files of the search database.
- The web site (`web/`) is a MapLibre GL JS globe. It reads the PMTiles files with Range requests.
- Hosting is Cloudflare: Pages for the static files, Pages Functions for `/api` (search and item links) and
  `/data/*.pmtiles`, a D1 database (SQLite FTS5) for the search, and an R2 bucket for the 578 `.pmtiles` files.

## Folders

| Folder | Contents |
|---|---|
| [`builder/`](builder/README.md) | Rust builder: Wikidata dump to items, marker tiles and SQL files (WSL only) |
| [`web/`](web/README.md) | Web site, Pages Functions, map data scripts, tests, deploy script |
| [`scripts/basemaps/`](scripts/basemaps/README.md) | Base maps of the other bodies (USGS mosaics) |
| [`proofs/`](proofs/README.md) | Lean 4 proofs of the speed and size methods |
| [`docs/deploy/`](docs/deploy/cloudflare.md) | Cloudflare setup, D1 load and deploy steps |
| [`docs/perf/`](docs/perf/README.md) | Speed measurements |
| `docs/superpowers/` | Design specifications and plans |

## Quick start

```bash
cd web
npm install
npm run dev        # http://localhost:5173 with the sample data in web/public/sample/
npm test           # unit tests (Vitest)
npm run e2e        # end-to-end tests (Playwright)
```

The full data set (`web/public/data/`, about 1.9 GB) is not in git. To make it, see [`builder/README.md`](builder/README.md)
and "Map data of the era styles" in [`web/README.md`](web/README.md). To deploy, see
[`docs/deploy/cloudflare.md`](docs/deploy/cloudflare.md).

## Data and licences

- Items: Wikidata (CC0) and English Wikipedia article titles.
- Countries tab: texts written by an AI model from English Wikipedia (CC BY-SA 4.0); figures from the World Bank and the
  OECD, the UN, Microsoft and the Uppsala Conflict Data Program through Our World in Data, and ILOSTAT (all CC BY 4.0).
  The small maps of the histories: Cliopatria (CC BY 4.0), Historical Basemaps (GPL-3.0), Natural Earth (public domain).
- Historical borders, provinces and base maps: see the README of each script folder for the sources and licences.
