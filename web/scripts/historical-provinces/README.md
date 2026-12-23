# Historical provinces

In the older eras, a state that had named provinces shows them: faint lines between the provinces and the province
names in the lettering of the era. Rome is the first state (Aegyptus, Africa, Asia, Achaia, Lugdunensis, ...); the Holy
Roman Empire, the Ottoman Empire and China came in December 2026, with groups of modern units and units that lie across
borders (`across`). The today era keeps its own modern provinces (`scripts/provinces/`) and does not change. Design:
`docs/superpowers/specs/2026-10-26-historical-provinces-design.md`; plan:
`docs/superpowers/plans/2026-10-26-plan-j-historical-provinces.md`.

```bash
cd web
npm run historical-provinces -- --out public/data [--cache ../../histmap-provinces-cache]
node scripts/historical-provinces/preview.mjs --out public/data --years 117,200 [--png]   # to web/perf-out/provinces/
```

This is step 1b of the data build order in `../../README.md`: borders → historical provinces → cities → provinces →
states → languages → terrain. It reads the border snapshots and their tiles (`<out>/borders/`,
`scripts/borders/README.md`), so it runs after them. A border rebuild makes a new set without provinces: run this build
again after it.

## Sources and licences

| Source | Licence | Use |
|---|---|---|
| [OpenHistoricalMap](https://www.openhistoricalmap.org/) relations of provinces (`ohm` ids in the table) | CC0 1.0 | the exact shape of a province, by relation id, through its Overpass API (`out geom meta`); the ways are joined into rings |
| [AWMC geodata](https://github.com/AWMC/geodata) (Ancient World Mapping Center), commit `7ecf8bc` | ODbL 1.0 | two files of province boundary lines: about 200 CE (`awmc-200`, 80 lines) and after Diocletian (`awmc-late`, 96 lines); `files.json` has the sha256 of each |
| [Natural Earth](https://www.naturalearthdata.com/) 1:10m first-level units (`units` codes in the table), the pinned file of `scripts/provinces/` | public domain | a group of modern units stands for a province that has no exact shape; its lines are approximate |
| Wikidata | CC0 1.0 | the QIDs, Latin labels and capitals, read while the tables are curated (the build does not read Wikidata) |
| The border data (`scripts/borders/`) | GPL-3.0 and CC BY 4.0 | the area of the state in each snapshot |

The lines of AWMC have no names and have gaps, so they serve as barriers and not as shapes. The map tiles and the
"a-la-carte" data of AWMC are CC BY-NC and are not used; DARMC and klokantech are not used. The downloads go to the
cache folder (default `histmap-provinces-cache` next to the repository): a file whose checksum is right is not
downloaded again, and the OHM answer is kept as `ohm-relations-<hash of the sorted ids>.json` (a new list of ids is a
new download). The Natural Earth file goes to the cache of the border build (`histmap-borders-cache`, `--ne-cache`),
where `scripts/provinces/` keeps the same file. The build writes the sources, with the relation ids, versions and times, to
`<out>/historical-provinces-SOURCE.txt`; the ODbL notice for the AWMC lines is there.

## Method

For each border snapshot where a state has an area (spec section 6; the code is `grid.mjs`, `names.mjs` and
`build.mjs`):

1. **Area of the state.** The areas of the snapshot whose ruler is in the `rulers` of the table. A client area (its
   ruler is the state, its name is not: "Judea" under "Roman Empire") joins only when an active province has a seed in
   it. The seed must lie in the polygon of the border data, so pick a seed that is inside it.
2. **Active provinces.** The entries with `from <= year < to`.
3. **Grid.** Cells of 0.01 degrees (about 1.1 km) over the box of the area plus 1 degree; the area is drawn into the
   cells (a cell is in when its centre is in a polygon). The grid of 117 has 20.7 million cells.
4. **Sources.** The exact shapes (the union of the OHM relations of an entry), cut to the area, fixed, in table order: a
   cell keeps the first province that covers it. A group of modern units is drawn in the same way, in the same order.
   The seeds of the entries without a shape, each moved to the nearest
   free cell of the area within 60 cells (a cell of a shape, of an earlier seed or of a barrier line of the period is
   not free).
5. **Fill.** One shortest-path fill from all sources (8 neighbours, costs in 0.1 km, the east-west step scaled by the
   latitude). A fill does not enter a fixed cell. Entering a barrier cell (an AWMC line drawn 2 cells wide, the set of
   the period) costs 1,000 km more, so a fill crosses a barrier only into land that no fill reaches from its own side.
   A shape spreads at most 50 km beyond itself (only into the slivers up to the border), a seed province 800 km from its
   nearest seed. `maxKm` of the entry changes this limit for units and seeds, not for a shape of OpenHistoricalMap. A cell that no source reaches stays without a province: no name is
   better than a wrong one.
6. **Lines.** The cell edges between two provinces, joined, simplified (Douglas-Peucker, 0.75 cell) and smoothed
   (Chaikin, 2 rounds), rounded to 0.001 degrees. A line is *sourced* (`{ k: 'pline' }`) where a cell next to it is a
   cell of an exact shape (OpenHistoricalMap, not a group of modern units, and not within 5 cells of a bridge) or a
   barrier cell is within 2 cells; else it is *approximate* (`{ k: 'pline', a: 1 }`, drawn
   dotted). A closed line shorter than 10 km (a ring round a few cells) is left out, and two lines with the same points
   are one line.
7. **Names.** For each province of 2,000 km2 or more, a point (`{ k: 'plabel', name, area, fz_ptolemaic, fz_mappa }`)
   at the cell farthest from the edge of the largest part of its region. `fz_ptolemaic` and `fz_mappa` are, for the
   lettering of each era style, the first zoom from 4 to 8 at which the name has room: at most 5 % of its text box in
   that lettering lies on the land of another area of the snapshot (another state, a people, unclaimed land or a
   client area that no seed opens). The sea and land without an area do not count, so a name can run over the sea
   next to its coast. The zoom is 99 when the name has room at no zoom up to 8. The names layer of each style shows a
   name from the zoom of its own lettering (at zoom 4 only a province of 40,000 km2 or more, as the today provinces).
   The letterings are `PROVINCE_LETTERINGS` of `src/provinces.js`, which the era styles use too: Ptolemaic, Cinzel
   capitals with a letter spacing of 0.18 em (`fz_ptolemaic`); Mappa, EB Garamond Italic with 0.06 em (`fz_mappa`).
   The text box (`names.mjs`) is an estimate of what MapLibre draws: the name in the lettering, by the glyph advances
   of `public/fonts/<font>/0-255.pbf` (after `npm run glyphs`, run this build again), broken into lines at 7 em as
   MapLibre breaks them, 1.2 em a line; the size is `PROVINCE_SIZE` of `src/provinces.js` at zoom z + 1, because a
   tile of zoom z shows up to zoom z + 0.99; the scale is that of Mercator at zoom z at the latitude of the point. 400
   points of the box are tested on a land mask of 0.01 degrees, which covers the area of the state and the boxes of
   all names at zoom 4 (they can reach past the grid of step 3).
8. **Report** (below).

A table with `across: true` has units that are no part of one state in the border data: the duchies and circles of the
Holy Roman Empire lie across dozens of small states. There the area of step 1 is all land of the snapshot, the grid is
the box of the active shapes, and a shape spreads only 3 km. A unit also gets its outer line, because no border of the
snapshot shows it: the land around the units counts as one more label, except within 12 cells of a border of the snapshot
(there the line would run next to that border). Rings under 120 km and loose pieces of line under 120 km are left out.
The share of the area without a province is always 0 in the report of such a table.

Output of the build:

- `<out>/borders/<year>.provinces.json`: a FeatureCollection of those features, for each snapshot with provinces;
- the key `provinces` (that file name) on those entries of `<out>/borders/index.json`, removed from the others;
- `<out>/historical-provinces.json`: the sorted QIDs of the tables as numbers (the marker labels of the province items go
  away in the older eras), and `<out>/historical-provinces-SOURCE.txt`;
- the lines archives of the years whose provinces file was added, changed or removed (or is newer than its archive, as
  after a run that stopped) are tiled again with the province features in their `lines` layer (`tileBorders` with
  `years` and `parts: ['lines']`, `scripts/borders/README.md`); the areas archives and all other archives stay as they
  are (bytes and file times). A second run changes nothing.

On the full data (2026-10-28, 42 snapshots with provinces) a run that tiles all 42 lines archives takes about 23 s,
and a second run, which tiles nothing, about 17 s.

The build writes nothing and stops when a table is not valid (the message names the file and the entry), an OHM
relation is missing or does not close (it names the relation), an AWMC file is not the pinned one, or a file would pass
3 MB.

## The table

`states/<state>.json`, one file for each state; the build reads all of them. The build checks it with `validateTable`
(`table.mjs`).

```json
{
  "state": "Rome",
  "rulers": ["Roman Republic", "Rome", "Roman Empire", "Rome (Constantinus)", "Western Roman Empire"],
  "barriers": [{ "from": 72, "to": 293, "set": "awmc-200" }, { "from": 293, "to": 641, "set": "awmc-late" }],
  "provinces": [
    { "id": "aegyptus", "name": "Aegyptus", "en": "Egypt", "qid": "Q202311", "from": -29, "to": 298, "ohm": [2849193] },
    { "id": "asia", "name": "Asia", "en": "Asia", "qid": "Q210718", "from": -132, "to": 297, "seeds": [[27.34, 37.94]], "note": "capital Ephesus" }
  ]
}
```

- Years are astronomical (1 BCE is 0, 241 BCE is -240); `from` is in, `to` is out.
- `name` is on the map and uses only the letters A-Z and spaces (the Latin name that Rome used: `Lugdunensis`, not
  "Provincia Lugdunensis", no "Regio I"); `en` is the English name (not on the map); `qid` is the Wikidata item.
- An entry has `ohm` (relation ids; their union is the shape), or `seeds` (`[lon, lat]`, the capital first, then the
  places of detached parts), or both: then the shape is used, the seeds open client areas, and the report checks that
  each seed lies in the shape (a seed in a hole of the shape, or in no relation of the entry, is outside).
- One entry for each stable shape and name: a province that changes its extent gets a new entry. Dates give the life of
  the unit; the border data gives where the state ruled, and an entry draws only on that land.
- An entry can have `units` instead of (or next to) `ohm`: codes of modern first-level units, whose union is an
  approximate shape: a country (`"GE"`: all its units), an ISO 3166-2 code (`"TR-06"`) or a code of Natural Earth
  (`"BIH-4802"`, for a unit without an ISO code). The codes are those of the pinned Natural Earth file, which are not
  always the ISO codes of today; the build stops at a code that no unit has.
- `box` (`[west, south, east, north]`) is the box in which the seeds must lie; without it lon -30 to 80, lat 0 to 65.
- `bridges` closes the gaps of a relation of OpenHistoricalMap that misses a way: `{ "<relation id>": [line, ...] }`, each
  line from one free end to another (at most 5 km from it). The line along a bridge is approximate. In a relation with
  bridges (also an empty list) an inner ring that does not close, or lies in no outer ring, is left out.
- `across` (above): every entry then needs `ohm` or `units`.
- `barriers` gives the AWMC set of each period (`awmc-200`, `awmc-late`); the AWMC files load only when a table has any.
- `note` (on an entry, or on the table) says where a date or a choice comes from. `maxKm` changes the 800 km limit.
- The build asks OHM for all relations of the tables in one request and stops at the first one that is missing or
  does not close (4 of the 144 relations of the research sample did not make a shape), so try each new OHM id with a
  build and read the error.

`states/rome.json` has the provinces of the republic and the principate, from Sicilia (241 BCE) to the reform of
Diocletian (Plan J task 5), and of the late empire, from the Laterculus Veronensis (about 314) and the Notitia
Dignitatum (about 400) to Justinian and the loss of the East to the Arabs (Plan J task 6): 257 entries. The provinces
of Africa and its islands run to the fall of Carthage (698) and Sicilia to its theme (687), so the snapshots of 647 to
692 show only them. Its `note` gives the conventions of the late set and lists the snapshots where the border data
gives Rome land that no province held, or leaves out land of a province.

`states/holy-roman-empire.json` (an `across` table): the stem duchies and kingdoms from 936 to 1190 and the ten imperial
circles from 1500 to 1806, all with shapes of OpenHistoricalMap. Between 1190 and 1500 the empire had no units of that
size, only some hundred territories, so it shows none.

`states/ottoman-empire.json`: the eyalets up to 1864 and the vilayets from 1864 to 1918; the islands, Rumelia, the Morea,
Egypt, Hejaz and some reform eyalets have shapes, the others are groups of modern units.

`states/china.json`: the 13 provinces of the Han (from 106 BCE), the provinces of the Jin, the circuits of the Tang and
Song (all from seeds: the seats of commanderies and prefectures), the branch secretariats of the Yuan, and the provinces
of the Ming and Qing (groups of modern units and a few shapes). The `note` of each table says what it leaves out.

Names on the map are the English names of books for the Holy Roman and the Ottoman Empire (Swabian Circle, Damascus) and
pinyin without tone marks for China; a table can have no `qid`.

## The report

The build prints one line for each snapshot and state, for example

```
117 Rome: 10 of 10 provinces placed; 10 names; lines 4,126 km (3,383 sourced, 743 approximate); 38.8 % of the area without a province; 0.6 s; at the spread limit: aegyptus, ...
```

and then the lists that are not empty: `seeds moved` (a seed that was not on a free cell of the area: outside the area,
on a cell of an exact shape, on the cell of an earlier seed or on a barrier line of the period; and how far it moved),
`seed not placed` (a province with a seed that has no free cell of the area within 60 cells), `seed outside its shape` (a
province with a shape and seeds, a seed of which is not in the shape), `no cell` (a province with no cell at all: a shape
that misses the area, or no seed placed), `at the spread limit`, `names off their shape` (a name of a province with a
shape that lies outside the shape, for example in its 50 km spread: "outside its shape"; or a name on a cell that the
exact shape of another province holds: "on the shape of <id>"; a name on a cell of its own shape is not listed when the
shape of a later province covers that cell too, because the table order gave the cell to the first province), `no room
for the name up to zoom 8` (a name whose zoom is 99 in a lettering, with the letterings: the style with that lettering
never shows it). A snapshot where a province is active but the state has no area (for example a ruler that is not in
`rulers`) has one line, `no area of the state in the border data`, and all its active provinces are in `no cell`. At
the end a summary lists the seeds not placed, the seeds outside their shape, the names off their shape, the names with
no room and the provinces without a cell with their years, the snapshots without an area of the state, and the
snapshots where more than 5 % of the area has no province. `buildHistoricalProvinces` gives the same as objects:
`{ year, state, active, placed, snapped, unplaced, seedOutside, empty, capped, labelOutside, noRoom, areas, domainKm2,
emptyShare, labels, km }` (`build.mjs`; `labelOutside` is a list of `{ id, on }`, `on` the province whose shape holds
the cell of the name, or null; `noRoom` a list of `{ id, letterings }`).

For a finished table, read the report of every snapshot: no seed placed wrongly or outside its shape, no province without
a cell (or a `note` that says why), no name off its shape (or a `note` that says why), no snapshot without an area of the
state (except where the table has provinces that outlive the state in the border data), a small share of the area
without a province (a large empty region is a missing province), and no province at the spread limit where it should
reach the next one. A name with no room up to zoom 8 is not a fault of the table: the land of the province is too narrow
for its name (Picenum Suburbicarium at 592 and 600, a strip between the Lombard duchies, in the capitals; in the Mappa
italics, which these snapshots use, it shows from zoom 8).

## Preview

`preview.mjs --out <dir> --years 117,200 [--png]` draws each snapshot to `web/perf-out/provinces/<year>.svg` (and
`<year>.png` with `--png`, through Playwright's chromium): the areas of the state, the lines (solid where sourced, dotted
where approximate) and the names, over a grid of degrees, in a plate carree view (the longitude scaled by the cosine of
the middle latitude). Compare it with a standard map of the Roman provinces of that time.

## Known limits

- A computed line lies half way (by path length) between two capitals, and is no more than a guess; it is dotted.
- A shape spreads up to 50 km into the land of a seed province next to it, when that land is nearer to the shape than
  to the seed: so the line between the two lies up to 50 km inside the seed province (dotted). Example: Belgica and
  Germania at 0, where the line runs east of the Rhine.
- The fill crosses a narrow strait where the land of the border data touches across it (the Hellespont, the Bosporus,
  the Strait of Messina): before the barriers of 72, a seed province can reach over it (Asia and Bithynia et Pontus
  take a strip of the Thracian coast at -109 to -62). A shape on both sides (Italia and Sicilia) stops this.
- A barrier does not hold a shape whose edge lies on it: its fixed cells on the line are barrier cells, and a fill pays
  the penalty only when it enters a barrier cell from a cell that is not one. So such a shape spreads its 50 km over the
  line into a seed province (Phoenice into Galilee, Palaestina Salutaris to Gaza at 400); the table answers with a seed
  of that province near the line (Tiberias, Diocaesarea and Gadara for Palaestina Secunda, Gaza for Palaestina Prima).
- A fill that starts on a barrier cell moves along the line network without the penalty, and from the lines into every
  face next to them: a seed on a line took line cells for hundreds of km and the faces without a seed next to them
  (Alpes Graiae et Poeninae, whose seed at Octodurum was 0.2 km from a line, got the Maritime Alps at 299 to 443). So
  the build never starts a seed on a barrier cell: a seed on a line moves to the nearest free cell off it, and the
  report lists the move. That cell can be on the wrong side of the line, so a seed must lie inside the face of its
  province, some km from every line. A fill that has paid the penalty once still moves along the lines with no new
  penalty, so a face without a seed goes to the province that reaches its lines at the lowest cost.
- `maxKm` keeps a seed province out of land that the border data gives to the state but no province held, such as
  Sophene and Mesopotamia for Cappadocia (450 km); without it the province takes that land up to 800 km. In the late
  empire this also holds for the land of a province that has ended while the border data still gives it to Rome
  (Pannonia at 443, Savia at 600 and 623, Armenia Interior before 536, the Tripolitanian coast at 647 to 692): every
  seed province next to it needs a `maxKm` (and, for a long province such as Dalmatia, more seeds), or the nearest one
  takes it and its name or a line can move there. A province in empty land draws no line, so a spread that only reaches
  into empty land does not show on the map.
- A seed that is not on a free cell of the area moves to the nearest free cell at most 60 cells away in each direction
  (about 66 km north-south; a move along a diagonal can be longer, up to about 93 km), also into the land of another
  province when the land of its own is not in the area: an island that the border data leaves out (the island seeds of
  Insulae moved to the coast of Asia at 299 to 347), or a capital that another state holds (Bourges at 469). The table
  avoids this where it can: with the seeds of each period (Insulae), with a second seed in the land that the border data
  keeps (Limonum for Aquitanica Secunda at 417 and 443) or with the end year (Aquitanica Prima and Alpes Graiae et
  Poeninae at 469, whose seeds moved into the Ossola valley). Long moves remain (full build of 2026-10-28, moves of 40 km
  or more): Pannonia Superior 64.4 km at 117 to 270 (Carnuntum, see its note), Armenia Prima 65.9 km at 397, Aquitanica
  Secunda 42 km at 417 and 443 (see its note), Tripolitania 76.3 km at 443 to 490, Africa 47.3 km at 469, 490, 674 and
  692, Byzacena 53.1 km at 469 and 490, Moesia Prima 54.3 km at 523 and 546. The report lists every moved seed with its
  distance, so check a long move on the preview; a seed on a barrier line moves too (see above).
- The cost of a step is a whole number of 0.1 km, so the east-west step (1.113 km times the cosine of the latitude for
  0.01 degree) is rounded: at the equator it is 1.2 % too short, and from 20 to 60 N the error goes between -7.7 % and
  +7.8 % (+5.5 % at 40 N, -4.8 % at 41 N, -6.0 % at 48 N, +7.0 % at 54 N, +7.8 % at 60 N; the north-south step is 0.5 %
  too short). So the fill does not spread the same in all directions, and a limit such as 800 km can be up to 8 % wrong
  east-west (at 60 N about 740 km). A unit of 0.01 km would make the error small, but it changes all outputs and the
  limits that the table tuned on them; a later plan can change it.
- A name is at the deepest cell of the largest part of its province; on a tie the first cell in row order wins. A long
  strip of constant width would get its name at one end. In the previews of 117 (Mauretanias, Africa, Cyrenaica, Egypt)
  the widths of the border polygons change, so the names sat near the middle.
- A line or the point of a name never leaves the area of the state in the border data, so a province that the data gives
  to another ruler in a snapshot has no line there.
- The room of a name (step 7) is an estimate. It counts the advances of the glyphs, not the halo, and the scale is that
  of Mercator at the latitude of the name: on the globe of the low zooms the scale away from the middle of the view is a
  little different. Each lettering has its own zoom because the boxes differ: 21 of the 189 names of the table are two
  lines in the capitals and one wider line in the italics (Syria Prima: 3.93 x 2.4 em against 5.39 x 1.2 em). With the
  old rule (the size alone), in the full build of 2026-10-28, 96 of the 1,888 names of the Ptolemaic snapshots (to 490)
  and 25 of the 515 names of the Mappa snapshots (from 500) had more than 5 % of the box on the land of another area at
  zoom 5; with the room rule none has, and 1,777 and 478 of them show at zoom 5. Picenum Suburbicarium (592, 600) never
  shows in the capitals; in the italics it shows from zoom 8.
- A new state is a new table without new code, inside these limits: the barrier sets are the two AWMC sets only
  (`BARRIER_SETS` in `table.mjs`, `AWMC_SETS` in `sources.mjs` and the pins in `files.json`), so another set of boundary
  lines needs code; the grid has cells of 0.01 degrees and at most 50 million cells (`MAX_CELLS` in `build.mjs`), which
  stops a state as large as the Spanish viceroyalties, and a table cannot set a coarser grid.
- A line between a group of modern units and another province follows the modern border, which can be wrong by tens of km
  for an old province; it is dotted.
- A province next to land of the state that no province holds has no line there, so the lines of its neighbours can end
  in open land (the north of the Southern Song, the Caucasus after 1612).
- All old eras show provinces; Blaeu, Imperial and Pictorial use the lettering of Mappa (`fz_mappa`). The names have no
  hover text.
