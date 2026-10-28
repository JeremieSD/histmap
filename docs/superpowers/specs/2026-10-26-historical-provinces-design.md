# Historical provinces (Plan J): Rome — design

Date: 2026-10-26. Status: written by Claude. The user chose this task ("1": Plan J, historical provinces, Rome
first) and then said "start without questions", so every decision below is Claude's call under the approved
spec `2026-10-22-historical-strategy-map-design.md` (goal 5, sections 5, 5a, 6, 7). The user delegated the
histmap decisions ("continue without my explicit permission"; still ask before push, publish or delete).
Builder check done: one question (land that the border data gives to Rome where no table province is active:
the "Western Roman Empire" at 490, Justinian's reconquests at 569-623), settled as Claude's call by the date
rule of section 7 and the spread limit of section 6, step 5. Changed on 2026-10-28 by the final review (finding
I-1 and the controller's rulings): the room rule of the names, with one zoom for each lettering (goal 4, the
anti-goals, sections 6.7, 6.8, 8, 9 and 10).

## 1. Intent

The user: "older provincial data should be based on whether the country had names such as africa for rome".
On the older eras, a state that had named provinces shows them as on a strategy map: faint lines between the
provinces and the province names in the era's lettering. Rome is the first state. The today era keeps its own
modern provinces (Plan H) and does not change.

What success looks like: at 117 CE the Roman Empire shows its provinces with their Latin names (Aegyptus,
Africa, Asia, Achaia, Baetica, Lugdunensis, ...); the lines follow real province borders where open data has
them and are dotted where they are computed; the republic, the empire of Augustus, the Severan empire and the
late empire after Diocletian each show their own set; a year or state without data shows no provinces.

## 2. Goals

1. **Roman provinces from the first province to the end of the late Roman provinces in the East**: Sicilia
   (241 BCE) to the 640s, when the Arab conquests and the themes ended the system in the East (the themes are
   not in this plan); Africa keeps its provinces to its loss in 698 and Sicily to its theme. The western
   provinces end with the western empire (476, Dalmatia 480). Italy shows as Italia before
   Augustus, as the eleven Augustan regiones from 7 BCE, and as the late provinces of Italy after Diocletian
   (the regiones are not provinces, but they were the named units of Italy; this is Claude's call).
2. **Names**: the Latin name that Rome used, in plain Latin letters (the city rule): Aegyptus, Africa, Asia,
   Achaia, Creta et Cyrenaica, Hispania Citerior, Lugdunensis, Latium et Campania. No "Provincia", no
   "Regio I". The English name is kept in the table (for the README and tests), not on the map.
3. **Lines**: faint lines between two provinces of the state (not along the state border or the coast, which
   the border data draws). A line that follows an open source (an exact shape or a source boundary line) is a
   thin solid line; a computed line is dotted (spec 5: "approximate province lines are drawn as faint dotted
   lines"; anti-goal: no computed shape presented as exact).
4. **The provinces fit the border data**: each snapshot divides the state's own area of that snapshot, so no
   province line runs outside the state and the point of each province name lies inside it. A name shows only
   from the zoom at which its text, in the lettering of the era, has room: at most 5 % of its text box lies on the
   land of another area of the snapshot (section 6.7). The sea and land without an area do not count, so a name
   can run over the sea next to its coast, as on most maps.
5. **Map first, markers second**: in the quiet look of the older eras, the marker labels of the province items
   (for example "Roman Egypt") go away, as the province items do in the today era.
6. **The pipeline is general**: a state is one table file plus optional barrier line sets; a later plan can add
   the Ottoman eyalets, French provinces before 1790, and others without new code (spec goal 5 list).

## 3. Non-goals

- Other states than Rome; the Byzantine themes (after the 640s).
- Province fills or colours: Rome keeps its one identity colour.
- Hover texts on province names in the older eras: main.js gives name hovers only in the today era ("the older
  eras write the names in their own style"); this plan keeps that rule.
- Province layers in the Blaeu, Imperial and Pictorial styles: Roman provinces end before 1500, so only the
  Ptolemaic (to 499) and Mappa (500-1499) styles get them. The style option is general; a later plan adds it to
  the eras of its states.
- No change to the border data, the today era, or the border archive format other than added features.

## 4. Anti-goals

- No province line outside the state's area of the snapshot, and no province name on the land of another area
  (more than 5 % of its text box) at a zoom where the name shows (section 6.7). A name can run over the sea.
- No computed line drawn like a sourced one.
- No wrong province name on a region: a region that no province of the table reaches stays without a name and
  lines, and the build report lists it.
- Speed: the era changes stay in the budget of `docs/perf/2026-10-25-workers-buffer.md` (the province features
  add a little to the lines archives of the Roman years only).
- No data with a non-commercial or no-redistribution licence (spec 3): AWMC's map tiles and "à-la-carte" are
  CC BY-NC and are not used; only the AWMC geodata repository (ODbL). DARMC and klokantech are not used.
- Never put the user's email into code, headers, User-Agents or files.

## 5. Data sources (research of 2026-10-26)

- **OpenHistoricalMap (OHM), CC0.** 82 relations of Roman provinces with dates and real shapes (admin_level 4),
  strong in the West: Hispania (republic and empire), the four Gauls, the Germanies, Britannia, Raetia, Noricum,
  Pannonia (one province to 433), Dalmatia, Moesia, Dacia (all phases), the Alps, the eleven Augustan regiones
  of Italy, Sicilia, Africa, the Mauretanias, Creta et Cyrenaica, Aegyptus, Iudaea, Arabia, Syria and its
  successors, Armenia, Assyria, Mesopotamia, Osrhoene, a few late provinces. Missing: Greece, Macedonia,
  Thrace, all of Asia Minor, Cyprus, Sardinia et Corsica, Numidia, the two Pannonias and most late provinces.
  Fetched by relation id through the OHM Overpass API (`out geom meta`), cached; ways joined into rings.
- **AWMC geodata (Ancient World Mapping Center), ODbL 1.0**, `AWMC/geodata` commit
  `7ecf8bccea2efe1e1e9df2daf6001942de73fb87`: `roman_empire_ce_200_provinces.geojson` (81 province boundary
  lines of about 200 CE, from the Barrington Atlas) and `roman_empire_provinces post_diocletian.geojson` (96
  lines after Diocletian). Lines only, no names, and with gaps: a raster test closed 38 faces of more than
  3,000 km² (about 45 provinces) and 68 (about 100). So they serve as barriers, not as shapes.
- **Wikidata, CC0**: 172 items of class "Roman province" (Q182547), 153 with a Latin label, but only 52 with a
  start and an end date and 76 with a capital. So Wikidata is the reference for the QIDs, the Latin labels and
  the capitals where it has them, during curation; the build does not read Wikidata.
- **The border data** (Cliopatria + historical-basemaps, Plan E): the state's area per snapshot (264 snapshots;
  Rome in about 45 of them, -299 to 623, as "Roman Republic", "Rome", "Roman Empire", the four "Rome (...)" of
  the Tetrarchy, "Western Roman Empire", "Eastern Roman Empire"; client states such as "Judea", "Odrysian
  Kingdom", "Bosporian Kingdom" have ruler "Roman Empire").

## 6. Method (validated by a throwaway spike on the 117 snapshot)

For each border snapshot year Y where the state has an area:

1. **Domain**: the areas of the snapshot whose `ruler` is one of the state's names. A client area (ruler is
   the state, name is not) is part of the domain only when an active province has a seed in it (Judea becomes
   Iudaea; the Odrysian kingdom before 46 CE stays out, so Macedonia does not flood Thrace).
2. **Active provinces**: the table entries with `from <= Y < to`.
3. **Grid**: 0.01° cells over the domain's bounding box plus 1°; the domain rasterised at cell centres
   (even-odd scanline).
4. **Sources**: (a) the cells of each active province's exact shape (the union of its OHM relations) inside the
   domain, cost 0, in table order (a cell keeps the first province); these cells are fixed. (b) The seeds of each
   province without a shape (its capital first, then extra seeds for detached parts such as Corsica), each
   snapped to the nearest free domain cell within 60 cells; a seed that does not snap is reported.
5. **Fill**: one shortest-path fill from all sources over the 8 neighbours of a cell (Dial's bucket queue,
   integer costs in 0.1 km, the east-west step scaled by cos(latitude)). A fill does not enter a fixed cell.
   Entering a cell of a barrier line (the AWMC set of the period, drawn 2 cells wide) from a cell that is not
   one costs 1,000 km more: a fill crosses a barrier only into land that no fill reaches from its own side. A
   shape province spreads at most 50 km from its shape (only the slivers between its shape and the border data);
   a seed province spreads at most 800 km from its nearest seed (a table entry can set its own `maxKm`). Both
   limits count the path length without the barrier cost. Cells that no source reaches stay empty: no name is
   better than a wrong one (anti-goal), and the report lists each province that reached its limit.
6. **Lines**: the cell edges between two different provinces, joined into polylines, simplified
   (Douglas-Peucker, 0.75 cell) and smoothed (Chaikin, 2 rounds), coordinates rounded to 0.001°. An edge is
   *sourced* when a cell on either side is a fixed cell of an exact shape, or a barrier cell lies within 2 cells;
   else it is *approximate* (`a: 1`). A run of edges shorter than 5 km takes the flag of the longer run next to it.
7. **Labels**: for each province region of at least 2,000 km², a point at the cell farthest from the edge of its
   region (two-pass chamfer distance; the largest part of a province in several parts wins), with `name` and
   `area` (km², the sum of the cell areas), and for each lettering of the era styles the first zoom z of 4 to 8 at
   which at most 5 % of the estimated text box of the name in that lettering lies on the land of another area of
   the snapshot (99 when there is none): `fz_ptolemaic` (Cinzel capitals, letter spacing 0.18 em) and `fz_mappa`
   (EB Garamond Italic, letter spacing 0.06 em). The letterings are `PROVINCE_LETTERINGS` of `src/provinces.js`,
   from which the era styles take them too. The land of another area is every area polygon of the snapshot that is
   not in the domain: another state, a people, unclaimed land (an area without a name and a ruler) and a client area
   that no seed opens. The sea and land without an area do not count. The box: the name in the lettering (the glyph
   advances of the app's glyph file of its font, in capitals where the lettering has them), broken into lines at
   7 em as MapLibre breaks them, 1.2 em a line, at the size of `PROVINCE_SIZE` (`src/provinces.js`) at zoom z + 1
   (a tile of zoom z shows up to zoom z + 0.99), at the Mercator scale of zoom z at the latitude of the point. The
   land test uses a mask of 0.01° over the domain and over the boxes of all names at zoom 4, which can reach past
   the grid of step 3. (The first fix of 2026-10-28 measured all names in the capitals only; one line in the Mappa
   italics can be wider than two lines in capitals, so each lettering now has its own zoom.)
8. **Report**: per snapshot, the active and placed provinces, snapped seeds (km), seeds not placed, provinces
   with no cells, provinces that reached their spread limit, the area of each province, the empty share of the
   domain, the label count, the names with no room up to zoom 8 (zoom 99) with their letterings, and the km of
   sourced and approximate lines.

Spike result (117, 20.7 M cells, 55 provinces, 13 of them from seeds): the fill took 0.9 s; the map is a
recognisable Roman empire of 117 (Asia, Bithynia et Pontus, Galatia, Cappadocia, Cilicia, Lycia et Pamphylia,
Thracia, Macedonia, Epirus, Achaia from seeds and AWMC barriers; the West from OHM shapes). The spike found
three needs that are part of the method above: snapping of coastal capitals (Epirus 7 cells, Sardinia 5), the
barrier penalty (with hard barriers, faces without a seed stayed empty), and the 50 km limit for shapes
(without it, the Arabia shape took Babylonia). Its bucket queue had a bug (a shared `next` array); the method
uses one array per bucket.

## 7. The province table

`web/scripts/historical-provinces/rome.json` (Claude curates it; the build validates it):

```json
{
  "state": "Rome",
  "rulers": ["Roman Republic", "Rome", "Roman Empire", "Rome (Constantinus)", "Rome (Maximian)",
             "Rome (Galerius)", "Rome (Diocletianus)", "Western Roman Empire", "Eastern Roman Empire"],
  "barriers": [{ "from": 72, "to": 293, "set": "awmc-200" }, { "from": 293, "to": 641, "set": "awmc-late" }],
  "provinces": [
    { "id": "aegyptus", "name": "Aegyptus", "en": "Egypt", "qid": "Q202311", "from": -29, "to": 298,
      "ohm": [2849193] },
    { "id": "asia", "name": "Asia", "en": "Asia", "qid": "Q210718", "from": -132, "to": 297,
      "seeds": [[27.34, 37.94]], "note": "capital Ephesus" }
  ]
}
```

- Years are astronomical (1 BCE = 0, 241 BCE = -240), as everywhere in the app; `from` is included, `to` is not.
- `name` uses only the letters A-Z, a-z and spaces; `en` is the English name; `qid` is the Wikidata item when
  there is one; `note` gives the source of a date or a choice when it is not obvious.
- Each entry has `ohm` (one or more OHM relation ids; their union is the shape) or `seeds` ([lon, lat], the
  capital first; 0.01° is enough), or both (then the shape is used and the seeds are only checked).
- One entry per stable shape-and-name: a province that changes its extent gets a new entry from the year of the
  change (Hispania Citerior of the republic and Tarraconensis of the empire are two entries).
- **Dates give the life of the unit, the border data gives where Rome ruled.** An entry runs from the creation
  of the province to its end, also through a time when another state held its land; it draws only on the land
  that the border data gives to Rome in the snapshot. So Byzacena is one entry from 293 to 698 (drawn to 439,
  then from 534, when the Vandal kingdom held Africa between), and the provinces of Italy, Sicily and Dalmatia
  last through Odoacer (the border data still calls their land "Western Roman Empire" at 490) and the
  Ostrogoths to their end after Justinian's reconquest. The table must cover all land that the border data
  gives to Rome in each snapshot; the report's empty share shows a gap.
- `maxKm` (optional, a positive number) changes the 800 km spread limit of one seed province.
- Curation sources: OHM dates where an OHM shape is used; Wikidata (P571, P576, P36, P625, the Latin label);
  standard lists (the Wikipedia lists of Roman provinces, the Laterculus Veronensis of about 314, the Notitia
  Dignitatum of about 400). The table has about 200 entries: about 80 to 293 and about 120 after.

## 8. Build and outputs

- `npm run historical-provinces -- --out public/data [--cache ../../histmap-provinces-cache]`
  (`web/scripts/historical-provinces/`; every state file in that folder). It reads the border snapshots of
  `<out>/borders`, downloads and caches the OHM relations of the tables (a new id list makes a new fetch) and the
  pinned AWMC files (sha256 in `files.json`), and writes:
  - `borders/<year>.provinces.json` for each snapshot year with provinces: a FeatureCollection of
    `{ k: 'pline', a?: 1 }` LineStrings and `{ k: 'plabel', name, area, fz_ptolemaic, fz_mappa }` Points;
  - the `provinces` key (that file name) on those entries of `borders/index.json` (removed from the others);
  - `historical-provinces.json` at the data root: the sorted QIDs of the tables (for the marker labels);
  - `historical-provinces-SOURCE.txt` at the data root: sources, licences, changes, the ODbL notice;
  - then it tiles the lines archives of the years whose provinces file changed (added, changed or removed).
- **Tiler** (`scripts/borders/tiles.mjs`): the lines archive of an entry with `provinces` gets those features in
  its `lines` layer. `tileBorders(dir, { years })` tiles only the given years (the others stay); without
  `years` it tiles all, as now. With `parts: ['lines']` (the historical provinces build) it makes only the lines
  archives of those years, so their areas archives keep their bytes and file times. It writes `index.json` as
  `index.json.part` and renames it.
- **Order**: borders → historical provinces → cities → provinces → states → languages → terrain. A border
  rebuild makes a new set without provinces; run the historical provinces after it.
- The build prints the report (section 6.8) and fails when the table is invalid, an OHM relation is missing or
  does not close, or an output would pass 3 MB.

## 9. Display

- `src/era-styles/build.js` gets a general option `provinces: { font, ink, halo, upper, spacing }`. With it, the
  style has three layers on the `borders-end` source (so the Plan K swap moves them with the borders):
  `historical-province-lines` (`k == 'pline'`, no `a`: thin solid line), `historical-province-dots` (`a == 1`:
  round dots) from zoom 3, below the borders and above the relief; and `historical-province-names`
  (`k == 'plabel'`) in the era's lettering, the size by area as the today provinces, each name from the zoom of the
  era's lettering (`fz_ptolemaic` or `fz_mappa`, section 6.7; at zoom 4 only the provinces of 40,000 km² and more,
  as the today provinces), the largest first.
  The names layer is the top symbol layer (just above the city names), so the province names are placed first;
  the city names, drawings and country names move aside or drop where a province name sits (ruling of Task 4:
  below the country names, most province names were dropped: 2 of 9 at zoom 4, none over Gaul at zoom 5).
- Ptolemaic: Cinzel in capitals, letter-spaced, in brown pen ink (not the red of the country names). Mappa: EB
  Garamond Italic in ink. The exact paint is tuned by screenshot.
- `src/main.js`: in the quiet look of an older era, the QIDs of `historical-provinces.json` get no marker label
  (loaded as `states.json`; a failed load leaves the labels).
- About text: "Roman provinces: OpenHistoricalMap (CC0) and the Ancient World Mapping Center (ODbL); dotted lines
  are approximate."

## 10. Checks

- Unit: table validation (unique ids, `from < to`, letters, seeds in range, shape or seeds); the grid, the fill
  (two seeds, a barrier, a fixed shape, the 50 km limit, an island without seed, the client-area rule), the line
  tracing and its flags, the label point; the room of a name (a narrow strip next to another state's land has no
  name at zoom 5 and a name at zoom 7; the sea does not count; land past the grid counts; the size is that of
  `PROVINCE_SIZE`; each lettering has its own zoom); the tiler merge and the partial tiling; the style layers of
  Ptolemaic and Mappa (the names filter by the zoom of the era's lettering) and their absence elsewhere; the today
  snapshot byte-identical; the marker no-label list.
- Build report reviewed for the full set: no province of the table without cells in all its snapshots unless
  the table notes why; the empty share of the domain small (a large empty region is a missing province).
- E2E: the sample gets the snapshot 117 with its provinces; the Ptolemaic style at 117 shows Latin province names
  and both line kinds; a year without Roman provinces shows none; the existing tests still pass.
- Screenshots by eye (Claude and a reviewer): the empire at -62, 14, 117, 200, 300, 400, 490 and 600, globe view
  and zoom 5 over Gaul, Asia Minor and Egypt.
- Speed: `npm run perf` in the same session before and after; the budget of the 2026-10-25 file holds.

## 11. Left to the builder

- The exact paint per era (judged on screenshots), the dot pattern, the label sizes.
- The polyline joining details and the run-flag smoothing.
- The curation of each table entry (with notes for doubtful dates).
