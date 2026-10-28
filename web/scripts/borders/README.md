# Historical borders

Border snapshots for the era map styles, from
[historical-basemaps](https://github.com/aourednik/historical-basemaps) by A. Ourednik and contributors
(GPL-3.0, pinned commit in `build.mjs`). The coast mask is Natural Earth 1:50m land and 1:10m lakes
(public domain, pinned commit in `build.mjs`). `files.json` has the sha256 of each downloaded file.

Second source: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria) (Seshat Global
History Databank, CC BY 4.0), `cliopatria.geojson.zip` of release v0.2.1 (pinned commit in `build.mjs`;
the polities-only GeoJSON, read from the zip by `cliopatria.mjs`). Each record is valid for an inclusive
range of years; the years are made astronomical like the rest of the site (-N -> 1 - N, year 0 stays 0).
Composite rows (names in parentheses such as "(British Empire)", or a `Components` list) are not drawn;
they and `MemberOf` give the ruler of a polity (`rulerOf`). Alliances (`Type` RELATION) give no ruler.

```bash
cd web
npm run borders -- --out public/data --cache ../../histmap-borders-cache          # all snapshots
node scripts/borders/build.mjs --out public/sample --years 117,1500,1783,1900 \
  --bbox -12,34,42,62 --cache ../../histmap-borders-cache                         # sample (in git)
npm run historical-provinces -- --out public/sample                               # then the Roman provinces of 117
```

The sample has the snapshot 117 for the Roman provinces of Plan J (`../historical-provinces/README.md`): it is the first
snapshot, so it also shows for every year before 1500 (Antiquity and the Middle Ages). Run the second command after the
first: a border build replaces `public/sample/borders/` and so removes the province files and the `provinces` key of the index.

Step 1 of the data build order in `../../README.md` (borders with their tiles → historical provinces → cities → provinces → states → languages → terrain).
Downloads go to the cache directory (default: `histmap-borders-cache` next to the repository); a file
is downloaded again only when it is missing or its checksum is wrong. The build writes into
`<out>/borders.new/`, tiles the new set there (`tiles.mjs`, below; about 11 minutes for all snapshots) and
replaces `<out>/borders/` only when all snapshots and their tiles are written and inside the size budgets
(each file at most 3 MB as a warning, all files at most 400 MB, all archives at most 1.5 GB); else it stops
with an error and the old set stays.

## Merge (`merge.mjs`)

For a snapshot year Y the base is the historical-basemaps snapshot of the latest year at or before Y.
Each Cliopatria polity valid in Y replaces the historical-basemaps polygons under it (they are cut with
`polygon-clipping`), unless the **detail test** keeps historical-basemaps there: 3 or more named
historical-basemaps units have 20 % or more of their area inside the polity **and** the
historical-basemaps snapshot is at most 50 years older than Y (`DETAIL`). Historical-basemaps also stays
when the snapshot is older but the next snapshot comes at most 100 years after it and passes the detail
test too: so over a gap of 100 years the source does not change at the 51st year and back at the next
snapshot (review fix: before, 17 snapshots at hb age 51-75 lost and regained 61 names). And when Y
is nearer to the next snapshot than to the base snapshot and the polity still has a record after the
next snapshot, it must pass the detail test against the next snapshot too, else Cliopatria wins: the detail of the base snapshot is then out of date (review
fix round 3: in 1865 the Italian states of 1815 hid the Kingdom of Italy). Thus the source changes at
most once between two snapshots.

**One polity across the cut** (review fix): what the cut leaves of a historical-basemaps unit that lies
50 % or more inside one replacing polity (`MOSTLY_INSIDE`) joins that polity, so the two sources do not
give two names, two colours and a line inside one state ("Rome" / "Roman Republic", "Croatia" /
"Kingdom of Croatia", "Persia" / "Qajar Dynasty"). Cut pieces below 500 km² (`SLIVER_KM2`) join the
replacing polity that shares the most vertices with them (2 or more), else they are dropped; polygons
that the cut does not touch stay, however small. Composite rows are not drawn. Lines of Cliopatria polygons have `p` = 2. Records that reach the last year of
Cliopatria (2024) stay valid after it.

**Overreaching polities** (`clio-overreach.json`, review fix round 3): some Cliopatria polygons draw
other sovereign states inside the polity, for example Czechoslovakia inside "Union of Soviet Socialist
Republics" in 1969-1990. Only for the rows of this table (name and years), historical-basemaps units
with `BORDERPRECISION` 3 win inside the polygon: they stay whole and are cut out of it (pieces below
500 km² that are left are dropped), and what is left of a polity that is 50 % or more one such unit
(islands, coasts) joins that unit: it takes the unit's name and ruler but keeps the polity's `qid`, which
gives the city names their language (cleanup batch). Everywhere else Cliopatria keeps its yearly changes (for example the
Kingdom of Italy from 1861 and the German Empire from 1871 over the states of the 1815 snapshot).
A first, general rule ("precision 3 wins from 1815") was removed: it hid all Cliopatria changes after
1815 (Cliopatria features in the 64 snapshots from 1815: 6,796 without a rule, 606 with the general
rule, 6,871 with the table and the nearer-snapshot rule).

Rows (verdicts from the scan below):

| Polity | Years | Why |
|---|---|---|
| Union of Soviet Socialist Republics | 1945-1990 | contains Poland (1945-52), East Germany (1945-90), Czechoslovakia (1945-46, 1969-90), Hungary, Romania, Bulgaria (1945-46) |
| United States of America | 1953-1966 | contains Japan and South Korea |
| Kingdom of Great Britain | 1972-2023 | contains Qatar, the United Arab Emirates and Oman |
| French Fifth Republic | 1977-2023 | contains Djibouti |

Scan (once, 2026-10-20; scratch script): Cliopatria polities whose polygon contains 50 % or more of a
sovereign historical-basemaps precision-3 unit (no `SUBJECTO` other than itself, name not part of the
polity's name) that is less than half of the polity, in years with a historical-basemaps snapshot at
most 10 years old: 840 (record, snapshot) pairs. Top candidates and verdicts:

| Candidate | Verdict |
|---|---|
| British Africa, British Colonial Empire, French Africa, German Africa, New France, Portuguese, Dutch and other colonial records (most of the 840) | not added: colonies and protectorates are part of the empire; historical-basemaps draws them as separate units |
| Union of Soviet Socialist Republics 1945-1990 (Warsaw, East Berlin, Prague inside) | added |
| United States of America 1946-1966 (Tokyo, Seoul inside) | added from 1953 (Japan occupied until 1952: not clear before) |
| Kingdom of Great Britain 1940-2023 (Doha, Muscat, Kuwait, Aden inside) | added from 1972; earlier these were British protectorates or colonies |
| French Fifth Republic 1958-2023 (Djibouti inside) | added from 1977 (independence); 1960 record with the new African states: one year, not added |
| Nazi Germany 1940-1944, Austria-Hungary 1917-1918, Empire of Japan 1945, United States of America 1941-1945 (Iceland, Greenland) | not added: wartime occupation, which Cliopatria may fairly draw as rule |
| Union of Soviet Socialist Republics 1940-1941, 1947-1948 (Estonia, Latvia, Lithuania) | not added: annexed in 1940 |
| First French Empire 1805-1810, Kingdom of Westphalia, Kingdom of Prussia 1806, Habsburg Monarchy, Holy Roman Empire Minor States, German Confederation | not added: annexations, or blobs that the detail test handles |
| Russian Empire 1914-1917 (Finland, Georgia, Armenia, Azerbaijan) | not added: part of the empire |
| Durrani Empire 1772-1810 (Sind, Multan, Lahore) | not added: tributaries of the time |

**Snapshot years** (`snapshotYears`): all historical-basemaps years, plus the years in which a
Cliopatria record (composites with members too; not alliances) starts or ends. From 1800 every such
year has its own snapshot (review fix round 4: before, the 5-year step showed the German Empire only
from 1875). Before 1800 there is at most one per step: 100 years before -1000, 50 years from -1000, 25
from 0, 10 from 1500 (`STEPS`; bins are multiples of the step). A bin takes its last change year, which
shows all changes of the bin; a bin with a historical-basemaps year takes that year, plus the last
change when it comes after it. Measured before 1800 (merged names, A-B-A drop-outs): first change of
a bin 135 snapshots / 131 names, last change 161 snapshots / 119 names, so the last change is used
(`pick` = 'first' is still available).

**Vertex snapping** (`snapVertices` in `lib.mjs`, before the lines): a vertex snaps to an earlier
vertex within 0.001°, and each segment takes the vertices within 0.001° of it. Cliopatria neighbours and
cut edges then share their segments, so the cut edge is a two-sided border (and has no line when the
same name is on both sides). Measured on the merged polygons of 1800, -500 and 1000: the one-sided
inland Cliopatria segments (drawn as borders against unclaimed land) fell from 173°, 44° and 150° of
length to 37°, 2° and 26°; of those that were left, 0–7 % lie within 0.001° of another boundary.
0.01° gave almost the same result (36°, 2°, 23°), so 0.001° stays.

**Measurement** (2026-10-20, Cliopatria v0.2.1; polities = distinct names; area = all polygons of the
source, million km²; "before" = historical-basemaps alone, as in Plan D). The merged map never has fewer
polities than before (after the review fixes, units that join a polity no longer count twice; the
first measurement gave for example 631 in 1800 and 221 in 1950). No threshold was changed: the detail test keeps historical-basemaps where it has
more detail and is recent (for example the 14 small Cliopatria records of 1800 and 1950), and early years
gain the Cliopatria polities of Egypt, Mesopotamia, the Levant, the Indus and China.

| Year | hb snapshot | Before: polities / area | After, hb: polities / area | After, Cliopatria: polities / area | After: all polities | Cliopatria valid / kept out by the detail test |
|---|---|---|---|---|---|---|
| -2500 | -2999 | 25 / 144.7 | 25 / 144.5 | 3 / 0.2 | 27 | 3 / 0 |
| -1000 | -999 | 69 / 144.9 | 66 / 143.2 | 11 / 1.8 | 74 | 11 / 0 |
| -500 | -499 | 74 / 144.9 | 69 / 136.1 | 44 / 9.1 | 112 | 45 / 1 |
| -200 | -199 | 86 / 144.6 | 78 / 137.7 | 33 / 7.0 | 108 | 39 / 6 |
| 500 | 500 | 87 / 144.8 | 64 / 129.0 | 48 / 16.0 | 109 | 54 / 6 |
| 1000 | 1000 | 129 / 145.1 | 92 / 118.8 | 118 / 26.7 | 207 | 126 / 8 |
| 1500 | 1500 | 139 / 144.8 | 98 / 106.4 | 123 / 39.1 | 217 | 130 / 7 |
| 1800 | 1800 | 546 / 145.5 | 497 / 111.6 | 107 / 34.7 | 602 | 123 / 16 |
| 1950 | 1945 | 183 / 144.9 | 108 / 81.1 | 76 / 66.2 | 184 | 92 / 16 |

Years in the table are historical (-500 = 500 BCE = astronomical -499). "After: all polities" counts a
name once when both sources have it.

Spellings of one polity that differ only in dashes or case (for example "Polish–Lithuanian
Commonwealth" in historical-basemaps) take the Cliopatria name. Other differences are handled by
geometry (a unit mostly inside a polity joins it, see above).

**Flicker check** (A-B-A: a name in snapshots i - 1 and i + 1 but not in i): over the 202 snapshots of
that build, 226 names in 102 snapshots before the review fixes, 164 names in 79 snapshots after; over
all 264 snapshots of the final full build (area names of `public/data/borders`, 2026-10-20), 155 names
in 80 snapshots. Cliopatria alone
gives 109 such names (gaps between its records, for example Gordyene, Adiabene and Osroene in 125) and
historical-basemaps alone 17. The rest come with a change of Cliopatria records (for example "France"
in 1870, when the Second French Empire ends and the detail test of the next polity differs).
The detail test gives one answer per polity name and historical-basemaps interval (any record of the
name in the interval passes), so a new record of the same polity does not change the source.

**Full build** (2026-10-20, after review fix round 4): 264 snapshots (103 from 1800), 298.8 MB, about 25 minutes. The largest lines file is
`1492.lines.json` (2.2 MB) and the largest areas file is `1492.areas.json` (2.7 MB), so both stay under the 3 MB
warning; the build warns for files above 3 MB and stops only above the 400 MB total.

Output in `<out>/borders/`: for each astronomical year (`world_bc1000` is `-999`) two files,
`<year>.lines.json` (the `line` and `label` features, in source order) and `<year>.areas.json` (the `area`
features), `index.json` (`[{ year, lines, areas }]`, ascending, the two values are file names),
`LICENSE-borders.txt` (GPL-3.0) and `SOURCE.txt` (both sources; the derived files are GPL-3.0, which the
CC BY 4.0 of Cliopatria allows). Only styles with area layers (the fills, the Blaeu wash, the Imperial band) load the areas
file, in parallel with the lines file. The extension is `.json` and not `.geojson` on purpose: static hosts (Cloudflare for one)
compress `application/json` but not `.geojson`, and the vite dev server compresses it too.
Both files are FeatureCollections (`splitSnapshot` in `lib.mjs`); the size warning (3 MB) applies to each
file on its own. `scripts/borders/split.mjs <folder>` converts a folder that has the old
`<year>.geojson` files in place (it writes the two new files, deletes the old one and writes
`index.json` last; entries already in the new form are skipped, so it can run twice):

```bash
node scripts/borders/split.mjs public/sample/borders
node scripts/borders/split.mjs public/data/borders
```

The features of a snapshot (both files together) have the property `k` for the kind:

- `area`: the polygons, with `name`, `ruler` (historical-basemaps: `SUBJECTO`, else `NAME`; Cliopatria:
  `rulerOf`), `c` (colour index 0–6; neighbouring rulers differ where possible; `null` for unnamed
  land) and `qid` (Wikidata QID of a Cliopatria polity; absent when not known).
- `line`: border lines with `p` (lowest precision of the polygons, 1–3: `BORDERPRECISION` of
  historical-basemaps, 2 for Cliopatria).
  A ring segment is a border when polygons of different names (or unnamed polygons) lie on its two
  sides. A segment with a polygon on one side only is a border against unclaimed land when it is on
  land and more than 0.3° from any coast or lake shore, and it is not a hole of its polygon; else it is
  coast and is dropped.
- `label`: one point per name (pole of inaccessibility of its largest polygon), with `name`, `ruler`,
  `area` (km², all polygons of the name) and `qid` (from the largest polygon, when known).

`--bbox w,s,e,n` keeps only the features whose bounding box touches the box (for the sample).
`--years` builds only the given years (any years from the first historical-basemaps snapshot).
The full output goes to `web/public/data/borders/` (not in git) and later to the data host.

## Border tiles (`tiles.mjs`)

Cuts each snapshot into PMTiles archives, so the app reads ready-made vector tiles and does not cut the
GeoJSON in the browser. It does not change the GeoJSON files. The border build runs it (`tileBorders`) on
its new set before that set goes live, so `npm run borders` gives the tiles too. Run it alone to tile the
present set again:

```bash
cd web
npm run borders:tiles -- --out public/data     # all snapshots
npm run borders:tiles -- --out public/sample   # sample (in git)
```

Output in `<out>/borders/tiles/`: `<year>.lines.pmtiles` and `<year>.areas.pmtiles` for each year of
`index.json`, which gets the keys `linesTiles` and `areasTiles` (paths relative to `borders/`). The tiling
options are fixed (`OPTIONS`: zoom 0-8, buffer 512, tolerance 6, extent 8192). The tolerance equals MapLibre's
own GeoJSON tiling, so the lines do not change. The buffer is 32 px (MapLibre's GeoJSON sources use 128 px):
fills are cut at the tile edge and a label comes from the tile of its point, so only lines need the buffer.
The widest line drawn from a border source (the Blaeu wash: offset 3 + width 6 / 2 + blur 1.5 = 7.5 px) fits
in it also on a tile two zooms deeper that MapLibre shows at 1/4 scale while it zooms out (8 px); the unit
test 'tile buffer' checks this for every era style. A zoom-out of three levels before the new tiles load can
show such a line cut at a tile edge for that short time. Since 2026-10-25 (it was 2048, MapLibre's 128 px):
the tiles have about 44 % fewer vertices, and screenshots of all eras with a 16 px buffer differed only by
sub-pixel antialiasing and by a few names that the label placement put a few pixels away.
Area features get `ic`, the identity colour (lowercase hex, absent for peoples and unclaimed land). The areas
metadata has `palette`, a hash of the identity palette, which the app compares with its own. The root
directory holds the tile entries of zooms 0-7 (`ROOT_MAX_ZOOM` in `pmtiles-writer.mjs`), then the leaf
pointers of zoom 8, so the first 16 KB request of an archive finds every tile up to zoom 7 with no leaf
directory request (full run: header + root + metadata at most 14,464 bytes of 16,384, in `2006.areas.pmtiles`).
The run writes to `tiles.new/` and replaces `tiles/` only when all archives are done and in the size budget
(all archives at most 1.5 GB).

**Provinces and partial tiling** (Plan J, `scripts/historical-provinces/README.md`). An index entry with a `provinces`
key (the file `<year>.provinces.json`, written by `npm run historical-provinces` after the border build) gets the
features of that file (`k` is `pline` or `plabel`) in the `lines` layer of its lines archive, after the border features;
its areas archive is as before. `tileBorders(dir, { years })` tiles only the entries of those years: their archives are
written to `tiles.new/` and then each is renamed over the old one in `tiles/` (a failed run leaves the old archives); the
other archives and all other keys of the index entries stay, `tiles.new/` is removed, and the 1.5 GB check counts the
archives that stay too. `parts` (only with `years`; default both) names the archives of those years that are made again.
The historical provinces build calls `tileBorders(dir, { years, parts: ['lines'] })` for the years whose provinces file it
added, changed or removed: only their lines archives change, and the areas archives keep their bytes and file times (a
copy to the data host by file time does not send them again). The data build order is: borders (with their tiles) →
historical provinces → cities → provinces → states → languages → terrain. A border rebuild makes a new set without
`provinces` keys, so run the historical provinces build after it; a full `npm run borders:tiles` keeps the provinces (it
reads the keys of the index). Every run writes `index.json` as `index.json.part` and renames it, so a run that stops
during the write leaves the old index whole.

**Full run** (2026-10-25, 264 snapshots, buffer 32 px): 528 archives, 971.0 MB (lines 184.1 MB, areas
786.9 MB; with the old 128 px buffer 1,400.5 MB), about 11 minutes (667 s). The largest archives are
`1492.areas.pmtiles` (5.5 MB) and `1497.areas.pmtiles` (5.4 MB).

Run it alone after any change to `src/era-styles/identity.js`, `countries.js`, `peoples.js` or
`colour-repairs.json` (a changed palette makes old archives stale). A border rebuild tiles by itself.
