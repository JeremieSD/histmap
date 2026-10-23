# Old coasts ("old water") — data

The dynamic coasts of the older era styles (Plan I task 8, spec
`docs/superpowers/specs/2026-10-22-historical-strategy-map-design.md`, section 5a "Dynamic coasts"): a small
set of dated areas that were water in the past and are land (or a lake) today — drained polders, the Aral
Sea, the old head of the Persian Gulf, silted bays, land reclamation. The five older eras (`seaCover: true`)
paint each area in their own sea paint over the colour fills while the end year of the range is in its
range, and draw its old shore line. The today era does not change (every area is land again by 1999).

## Build

```
npm run coasts                       # writes src/era-styles/old-water.json (in git)
npm run coasts -- --cache <dir>      # Natural Earth cache, default ../../histmap-coasts-cache (outside the repo)
```

The output is part of the app (imported by `src/era-styles/build.js` with `?url`), not of the data folder.
The build fails above 80 KB (2026-10-23: 28 areas, 24 shore features, 28.7 KB).

## Source file (`old-water.geojson`)

One feature per area, properties:

- `id` (unique), `name`, `source` (where the shape and the dates come from);
- `from`, `to`: the area is water for the years `from <= year < to` (astronomical years, 1 BCE = 0, as
  `MIN_YEAR`); `from` null = from the start of the map. `to` must be at most 1999 (the today era starts in 2000);
- `shore`: the old shore line, drawn only on the area's edges that lie on today's land (an edge in today's
  sea or lake would be a false coast line in the water):
  - `"all"`: every ring (a lake that is gone, such as the Aral Sea of 1960);
  - `[[start, end, from?], ...]`: the vertices `start..end` of the outer ring (inclusive), optionally drawn
    only from the year `from` (the Knardijk of Zuidelijk Flevoland is a shore only once Oostelijk Flevoland
    is land, 1957);
  - `[]`: none (all edges are in today's water, or are drawn by a neighbouring area);
- `ne` (optional): the name of a Natural Earth `ne_10m_lakes_historic` feature; its geometry replaces the
  feature's (null) geometry and is simplified with 0.01° (Douglas–Peucker).

Hand shapes have few vertices: along today's coast, a little on the land side, on the old coast where it
was; the edges that close the area lie in today's water. All coordinates are rounded to 3 decimals.

Output `old-water.json`: `k: "water"` features (`id`, `name`, `from`, `to`; Polygon or MultiPolygon) for the
`old-water` fill and `k: "shore"` features (`id`, `from`, `to`; LineString or MultiLineString) for the
`old-water-coast` line. Both layers filter with `OLD_WATER_NOW` of `build.js` on the `year` global state
(main.js sets it to the end year of the range).

### How to add an area

1. Add a feature to `old-water.geojson` (a Polygon with a few vertices, or `"ne"` with a null geometry), with
   a `source` and the shore vertex ranges; list the shore vertices first, then the vertices in today's water.
2. `npm run coasts`, then `npm test` (the test checks 20–40 areas, the years and the size).
3. Look at it in the dev server at a year in its range, at the zoom where it shows (the fills must stop at
   the old coast; no straight edge on today's land).

## Sources

- **Natural Earth** `ne_10m_lakes_historic.geojson` (public domain), from `nvkelso/natural-earth-vector`
  commit `693f11422f4e08d2da4566b854dda53eb7c39fb3` (the commit of the border and province builds):
  `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/693f11422f4e08d2da4566b854dda53eb7c39fb3/geojson/ne_10m_lakes_historic.geojson`,
  sha256 `ccae7ffb3b262be7baab6d2f184612115241bb95c4333b9483440ffd82cbfa0a` (`files.json`). The build downloads
  it only when it is missing or its checksum is wrong. Used for the Aral Sea (late 1950s), Lake Texcoco (early
  1500s) and Lake Chad (early 1960s).
- **Hand shapes**: drawn for this project (no copied map data), from the events and dates named in each
  `source`, and checked against today's coast in the app. They are approximate (about 1 km, more for the
  ancient coasts); the About text says so.

## Areas (2026-10-23)

| id | water until | shape |
|---|---|---|
| wieringermeer | 1930 | hand |
| zuiderzee (IJsselmeer and Markermeer as sea, before the Afsluitdijk) | 1932 | hand |
| noordoostpolder | 1942 | hand |
| oostelijk-flevoland | 1957 | hand |
| zuidelijk-flevoland | 1968 | hand |
| haarlemmermeer | 1852 | hand |
| beemster | 1612 | hand |
| purmer | 1622 | hand |
| schermer | 1635 | hand |
| aral-sea | 1990 | Natural Earth |
| lake-texcoco | 1700 | Natural Earth |
| lake-chad | 1975 | Natural Earth |
| gulf-head-ur | -1999 (2000 BCE) | hand |
| gulf-head-basra | 500 | hand |
| latmian-gulf | 500 | hand |
| ephesus-bay | 300 | hand |
| ravenna-po-coast | 500 | hand |
| thermopylae | -199 (200 BCE) | hand |
| singapore-east-coast, singapore-marina, jurong-island | 1965 | hand |
| tokyo-bay | 1950 | hand |
| hong-kong-west-kowloon, hong-kong-kai-tak, hong-kong-central | 1950 | hand |
| lake-fucino | 1878 | hand |
| lake-copais | 1887 | hand |
| tulare-lake | 1900 | hand |

Left out: Dubai (Palm Jumeirah, The World: after 2000, and the today era does not change); the Wash and the
Fens (marsh, not open water); old land that is sea today (before the 1287 Zuiderzee flood: spec, optional and rare).
