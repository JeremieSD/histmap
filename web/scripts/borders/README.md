# Historical borders

Border snapshots for the era map styles, from
[historical-basemaps](https://github.com/aourednik/historical-basemaps) by A. Ourednik and contributors
(GPL-3.0, pinned commit in `build.mjs`). The coast mask is Natural Earth 1:50m land and 1:10m lakes
(public domain, pinned commit in `build.mjs`). `files.json` has the sha256 of each downloaded file.

```bash
cd web
npm run borders -- --out public/data --cache ../../histmap-borders-cache          # all 54 snapshots
node scripts/borders/build.mjs --out public/sample --years 1500,1783,1900 \
  --bbox -12,34,42,62 --cache ../../histmap-borders-cache                         # sample (in git)
```

Downloads go to the cache directory (default: `histmap-borders-cache` next to the repository); a file
is downloaded again only when it is missing or its checksum is wrong.

Output in `<out>/borders/`: `<year>.geojson` (astronomical year: `world_bc1000` is `-999`),
`index.json` (`[{ year, file }]`, ascending), `LICENSE-borders.txt` (GPL-3.0) and `SOURCE.txt`.
Each snapshot is one FeatureCollection; property `k` gives the kind:

- `area`: the polygons, with `name`, `ruler` (`SUBJECTO`, else `NAME`) and `c` (colour index 0–6;
  neighbouring rulers differ where possible; `null` for unnamed land).
- `line`: border lines with `p` (lowest `BORDERPRECISION` of the polygons, 1–3).
  A ring segment is a border when different polygons lie on its two sides. A segment with a polygon
  on one side only is a border against unclaimed land when it is on land and more than 0.3° from
  any coast or lake shore, and it is not a hole of its polygon; else it is coast and is dropped.
- `label`: one point per `NAME` (pole of inaccessibility of its largest polygon), with `name`, `ruler`
  and `area` (km², all polygons of the name).

`--bbox w,s,e,n` keeps only the features whose bounding box touches the box (for the sample).
The full output goes to `web/public/data/borders/` (not in git) and later to the data host.
