# histmap — Early borders (Cliopatria) and era city names

- Date: 2026-10-20
- Status: Final (the user confirmed the naming rule and the label scope in chat; for the rest the user's standing instruction for histmap applies: Claude decides and continues)
- Changes: the border data script, a new city-names data script, the era styles (city labels), `main.js` wiring.
- Builds on: `2026-10-19-era-styles-design.md` (Plan D, merged).
- As built (2026-10-20, Task 7): the sections below are updated to the rulings made during the work; the details and measurements are in `web/scripts/borders/README.md` and `web/scripts/cities/README.md`.

## 1. Aim

### 1.1 Early borders

The user wants as many borders as possible for early years. Today the borders come from historical-basemaps: 54 world snapshots, with few polities before 1500 (for example 13 at 10000 BCE, 45 at 2000 BCE, 69 at 1000 BCE), and only one snapshot every 100 years or more before 1279. A start year in a long gap shows the borders of an older snapshot.

**Cliopatria** (Seshat Global History Databank, <https://github.com/Seshat-Global-History-Databank/cliopatria>, CC BY 4.0) has more than 1,600 polities and about 14,000 records from 3400 BCE to 2024 CE. Each record is a polygon with `Name`, `FromYear`, `ToYear` (inclusive, negative = BCE), `Area`, `Type` (`POLITY` or `RELATION`), `Wikipedia` and `Wikidata` (QID). Thus the borders are known for each year, not only at fixed snapshots.

### 1.2 Era city names

The user wants city names that change with the era and with the state that controls the city. Example from the user: Istanbul was Byzantion, Constantinople and Kostantiniyye at various points.

### 1.3 Decisions from the user

| Topic | Decision |
|---|---|
| Naming rule | A city shows the name that its **controlling state** used at that time, in **plain Latin letters without accents**. Example: Byzantion (Greek city) → Constantinople (Rome, Byzantium) → Kostantiniyye (Ottoman Empire) → Istanbul (Turkey, from 1930). |
| Where | The **city labels on the base map**. They replace the modern OpenFreeMap city labels. Wikipedia **marker labels do not change**. |
| Scale | Some thousands of the largest historical cities. |
| Borders | "As much as you can" for early years. |

### 1.4 Goals

1. Each year from 3000 BCE (the slider minimum) to today shows the borders that the best available source has for that year, not the borders of a snapshot centuries older.
2. The early periods show the best open data: yearly borders where Cliopatria covers them, and never fewer polities than now.
3. City labels show the era name under the rule of 1.3, for some thousands of cities, at all zoom levels where city labels show.
4. The dashed (start year) / solid (end year) border rule of Plan D stays.

### 1.5 Non-goals

- No correction of the source data by hand, except the checked name table (Section 4.3) and one small documented border table: `web/scripts/borders/clio-overreach.json` (four Cliopatria polities whose polygons draw other sovereign states inside them, Section 2.1). Mapping tables (`hb-qids.json`, `state-languages.json`) map names to items; they do not change data.
- No names for marker labels (Wikipedia titles).
- No change to the other globes.
- No new UI controls.

### 1.6 Anti-goals

- A city name that is clearly wrong for its time and controlling state (for example "Istanbul" in 1500, "Constantinople" in 1700).
- A name with non-Latin letters or accents.
- Borders that disappear or flicker when the slider moves in small steps.
- A border data set so large that the site becomes slow (each loaded file ≤ 3 MB raw; total ≤ 400 MB). As built, two snapshots (1492, 1497) are above 3 MB: see the exception in Section 2.2.
- Losing the coverage that historical-basemaps gives today in areas that Cliopatria does not cover (for example the hunter-gatherer areas of the Americas, Australia and Africa).

## 2. Border data (Plan E)

### 2.1 Sources and merge

- Cliopatria at a pinned commit (the file `cliopatria.geojson.zip`), plus historical-basemaps (already pinned).
- Use only polity rows for areas, lines and labels (the "polities only" file of the pinned release); composite rows and `MemberOf` give the ruler (Section 2.4). Six records use year 0: convert Cliopatria years like the rest of the site (negative = BCE, historical → astronomical: −N → 1 − N; 0 is treated as 1 BCE = 0).
- **Measured facts (builder check, 2026-10-20, `cliopatria_polities_only_v021.geojson`):** Cliopatria has 3 polities at −2500, 4 at −2000, 11 at −1500, 12 at −1000, 48 at −500 (only Egypt, Mesopotamia, the Levant, the Indus and China before −500); historical-basemaps has 45 at −2000, 69 at −1000, 74 at −500 and much more land. In 1800 Cliopatria has 130 records with blobs such as "Holy Roman Empire Minor States", where historical-basemaps has 546 named units. Thus neither source is better everywhere.
- **Merge rule (Claude's call):** both sources are kept, and the choice is made **per Cliopatria polity**:
  1. Base: the historical-basemaps snapshot for Y (the latest ≤ Y), as now.
  2. A Cliopatria polity valid in Y **replaces** the historical-basemaps polygons under it, unless historical-basemaps passes the **detail test** there: the polity polygon covers 3 or more distinct historical-basemaps named units (each with ≥ 20 % of its area inside the polity) **and** the historical-basemaps snapshot is at most 50 years older than Y. Then historical-basemaps stays inside that polity (more detail, still close in time). As built: the test gives one answer per polity name for the whole interval between two historical-basemaps snapshots (any record of the name valid in the interval passes), so the source changes at most once between two snapshots; over a gap of at most 100 years between two snapshots, historical-basemaps also stays when the next snapshot passes the test too (**100-year gap rule**); and when Y is nearer to the next snapshot and the polity still exists then, the next snapshot must pass the test too (**nearest-snapshot rule**: in 1865 the Italian states of 1815 no longer hide the Kingdom of Italy).
  3. Composite rows (names in parentheses such as "(British Empire)", and rows that list `Components`) are not drawn as areas; `MemberOf` / composite rows give the ruler (Section 2.4). Alliances (`Type` RELATION) give no ruler and no snapshot years.
  4. **One polity across the cut (remnant join):** what the cut leaves of a historical-basemaps unit that lies 50 % or more inside one replacing polity joins that polity (one name, one colour, no line inside the state). Cut pieces below 500 km² join the replacing polity that shares the most vertices with them, else they are dropped.
  5. **Overreach table** (`clio-overreach.json`, a small documented exception to the non-goal of 1.5): inside the Cliopatria polities of the table, in its years, historical-basemaps units with `BORDERPRECISION` 3 (borders set by international law) stay whole and are cut out of the Cliopatria polygon. Rows: Union of Soviet Socialist Republics 1945–1990 (Poland, East Germany, Czechoslovakia, Hungary, Romania, Bulgaria), United States of America 1953–1966 (Japan, South Korea), Kingdom of Great Britain 1972–2023 (Qatar, United Arab Emirates, Oman), French Fifth Republic 1977–2023 (Djibouti). What is left of such a polity that is 50 % or more one legal unit joins that unit, with the unit's name and ruler and the polity's `qid` (the city names need it). A general rule ("legal borders win from 1815") was tried and removed: it hid most Cliopatria changes after 1815.
  
  The builder measures the merged result for 9 sample years (−2500, −1000, −500, −200, 500, 1000, 1500, 1800, 1950): polities and land area per source, and records them in the README. The rule may be tuned (thresholds) by measurement; each change is recorded.
- **Early periods, honest limit:** before about −500 no open source has more polities than historical-basemaps. The gain there is yearly accuracy in the areas Cliopatria covers (Egypt, Mesopotamia, the Levant, the Indus, China), not more polities. No third source is added (Claude's call: no open, global Bronze/Iron Age polity data set was found).
- Licence: Cliopatria is CC BY 4.0. The derived files carry both licences (GPL-3.0 for historical-basemaps, CC BY 4.0 for Cliopatria; the combined derived files are distributed under GPL-3.0, which is compatible). "About" adds: "Historical borders also from Cliopatria (Seshat Global History Databank), CC BY 4.0."

### 2.2 Snapshot years

The site keeps the snapshot model (`borders/index.json`, one GeoJSON per year), so the web code of Plan D stays. The snapshot years are many more:

- every year in which the merged world changes in a way that a user can see (a Cliopatria record starts or ends, or a historical-basemaps snapshot starts). As built: **from 1800 every change year** has its own snapshot (the German Empire shows from 1871); **before 1800 at most one per step** (100 years before −1000, 50 years −1000 to 0, 25 years 0 to 1500, 10 years 1500 to 1800), and a step bin takes its **last** change year (it shows all changes of the bin), plus its historical-basemaps years. Full build: 264 snapshots, about 299 MB (inside the 400 MB budget). Two snapshots (1492, 1497) are above 3 MB because world_1492 alone has about 1,900 units: the per-file limit is a warning, the total is a hard limit.
- `snapshotFor(year)` stays the rule (latest snapshot ≤ year).
- The current per-snapshot output format stays (`k` = `area` / `line` / `label`; props `name`, `ruler`, `c`, `p`, `area`), so that the era styles do not change. New optional property on `area` and `label`: `qid` (Wikidata QID of the polity, when known), used by Plan F.

### 2.3 Lines

The line method of Plan D (two-sided segments, and one-sided segments inland) stays and runs on the merged polygons. Cliopatria polygons of neighbours do not always share vertices: the builder checks the gap problem again (Plan D measured 71–99 % for historical-basemaps) and, if needed, snaps vertices within a small tolerance before the line extraction. `p` (precision) for Cliopatria lines = 2 (Claude's call; Cliopatria has no precision value).

### 2.4 Colours

`c` stays a colour index per ruler. For Cliopatria the ruler is the polity itself, unless its `MemberOf` field (or a composite row that lists it in `Components`) puts it under another polity in that year; then the ruler is that polity, like `SUBJECTO`. Same greedy colouring as now.

## 3. Wiring changes for borders

None expected beyond more snapshot files (the store and its cache work with any number). The 250 ms debounce stays. The sample data (`web/public/sample/borders/`) is rebuilt from the merged pipeline for the same years and box, so the tests keep their years.

## 4. Era city names (Plan F)

### 4.1 The city set

Some thousands of cities (target 3,000–6,000, Claude's call):

1. **Settlements and ancient cities from our own data:** the Earth items of the groups "Settlements" and "Archaeological Sites" whose Wikidata class is a city, town or ancient city (the builder decides the class test), ordered by importance `i`, with their QID, start year (`s`) and end year (`e`). They come from `items.parquet` (WSL) or the Earth PMTiles; the builder chooses.
2. **Pleiades** (<https://pleiades.stoa.org>, CC BY 3.0) for the ancient Mediterranean and Near East: places with their ancient names and time periods. Matched to the cities of point 1 by the Wikidata property P1584 (Pleiades ID), else name + distance < 10 km.
3. Reba et al. 2016 (Chandler and Modelski) is **not** used: its records state no licence, and the download needs a NASA login (Claude's call).

The target stays 3,000–6,000 cities (as built: 5,000 plus the forced cities). The class test as built: a P31 value reaches city or town, city, town or ancient city through P279; or reaches **municipality** but not county or a first- or second-level administrative division (Madrid, Marseille, Bologna and Bucharest have only a local municipality class). The **capital** (P36) of a country item among the candidates and **every city of the checked table** are always in the set. Dedupe: one city per QID; the same name within 10 km; an ancient city within 5 km of a more important living city merges into it (Byzantium into Istanbul). A city within 10 km of a city of the checked table has no label in the years the checked timeline names the place (Edo next to Tokyo, Pataliputra next to Patna; a city that is then never named is left out).

Each city gets: `qid` (if known), `lon`, `lat`, `from` (first year the city exists: as built, the **earliest** of the item start year `s` and the years of the Pleiades names that step 2 of Section 4.2 may use, for example Istanbul −666 (the start year of Byzantium, merged into it); else no limit), `to` (when abandoned: item end year `e`, if known), `rank` (1–4, from importance `i`; rank decides the minimum zoom of the label). A checked timeline (Section 4.3) that starts before `from` or ends after `to` **extends** the city's existence (Tokyo as Edo from 1457; Roman Carthago).

### 4.2 Name for a year

For each city and each border snapshot year Y (Section 2.2), the build computes the name, in this order:

1. **Checked table** (Section 4.3): if the table has an entry for the city that covers Y, use it.
2. **Pleiades ancient name** (Y ≤ 640): the name attested for the Pleiades time period that contains Y, in its usual Latin-letter form (Pleiades gives romanized names), plain letters. As built (final review), Pleiades also lists modern names with ancient periods, so step 2 uses a name only when it is in an ancient language, its attested period ends before about 1500, and, without a language tag, it is the Pleiades place title; "Col." is written out as "Colonia" (or left out beside another Latin form); a name never applies before the city's Wikidata start year (Basra 636, Hadrianoupolis 125); and a city of the checked table uses only names with an ancient-language tag before its first checked year.
3. **Control-based automatic name** (as built: only for Y > 640 and not before the city's own Wikidata start year; antiquity uses only the checked table and Pleiades, as present-day Neo-Latin and modern Greek labels gave "Stutgardia" in 0 CE): find the polity whose `area` polygon contains the city in snapshot Y (or the nearest area within 15 km, for ports outside the coarse coast mask) (`qid` of Section 2.2; for historical-basemaps areas, a small `NAME → QID` table `web/scripts/borders/hb-qids.json` maps the most frequent and largest named units — this is a mapping, not a data correction, so it is allowed; as built, a name in `hb-qids.json` wins over a Cliopatria `qid` of the same name, as Cliopatria links some polities to a wrong item). Get the polity's official language from Wikidata (P37; else P2936 "language used"; a state item with neither, mostly Cliopatria dynasty items, uses the language-bearing item that the mapping `web/scripts/cities/state-languages.json` gives). Modern Greek labels are used only from 1830 and Mongolian (Cyrillic) labels only from 1941; before that the state's next language (Latin under Byzantium). Use the city's Wikidata label in that language. Accept it only if the script gives a good romanization: Latin, Greek, Cyrillic, Hangul, and Han for Chinese-language polities (pinyin); the builder may add a script only after it checks 20 sample names. Convert to plain Latin letters without accents (for example `any-ascii` plus Unicode accent removal).
4. **Modern name from 1800:** for Y ≥ 1800, the city's current local name in plain letters (Wikidata label in the language of the modern country if its script is accepted in step 3, else the English label).
5. **Else no label** for that range (`name: null`). Before 1800 a modern name is too often wrong (anti-goal 1.6), so the label is hidden instead (Claude's call).

Wikidata data comes from the Wikidata API (`wbgetentities`, 50 entities per request, polite rate, cached on disk outside the repo), not from the dump.

The build merges equal neighbouring years into ranges, so each city has a short timeline `names: [{ from, to, name }]` (`name` may be `null`).

The build prints, per era, the share of cities with a name from each step; the target is that steps 1–3 give at least 60 % of the shown cities before 1800 (the curated table grows if the share is lower). As built, a shown city counts in the snapshot years in which it exists; a city with no known start year counts only from its first named year (not from 3000 BCE).

### 4.3 Checked name table

`web/scripts/cities/curated.mjs`: about 800 of the most important cities (as built: about 1,260), with priority for cities in areas where step 3 of 4.2 cannot give names (the Islamic world, Persia, India, Japan, Southeast Asia, Africa, the pre-Columbian Americas) (all rank-1 and rank-2 cities, plus well-known renamed cities), each with a timeline `{ qid, names: [{ from, to, name, by }] }`, where `by` names the controlling state (for review). Claude writes the table from historical knowledge; a reviewer checks it. The names follow the user's rule: the name the controlling state used, in its established Latin-letter form, plain letters (Byzantion, Constantinople, Kostantiniyye, Istanbul; Lemberg / Lwow / Lviv; Konigsberg / Kaliningrad; Edo / Tokyo; Tenochtitlan / Mexico; Eboracum / Jorvik / York; Danzig / Gdansk; Pressburg / Pozsony / Bratislava; Batavia / Jakarta; Bombay / Mumbai (from 1995); Saint Petersburg / Petrograd / Leningrad / Saint Petersburg; etc.).

**Present-day names** (ruling): the local official name in its established Latin-letter form, without generic words such as "City of", "Ciudad de" or "Thanh pho" (Krung Thep, Ho Chi Minh, Ha Noi, Al-Qahira, Guatemala, Vaticano); where a state has de-facto control, its name shows (the user's rule taken literally). Colonial spellings show where the controlling state used them (Batavia, Loanda, Macao).

A unit test checks the table: valid years, no gaps or overlaps inside a timeline, only ASCII letters, spaces, hyphens and apostrophes, and the user's Istanbul example exactly.

### 4.4 Output

`<out>/cities.json`: `[{ id, lon, lat, rank, names: [{ from, to, name }] }]` (ranges cover only the years the city exists). One file, target ≤ 3 MB raw. The sample (`web/public/sample/cities.json`) has the cities of the sample box.

### 4.5 Web

- A new GeoJSON source `cities` in each era style, filled like the drawings: on each settle, `citiesFor(year)` gives the features that exist in `year`, with `name` from the timeline.
- The `city-labels` layer of each era uses this source instead of the OpenFreeMap `place` layer, in all six eras (also Today, so the rule is the same everywhere; Today gives current names). Label font and colours stay per era. `rank` → minimum zoom: rank 1 from zoom 2, rank 2 from 3.5, rank 3 from 5, rank 4 from 6 (Claude's call; as built 6, not 6.5: a zoom step in a layer filter acts at the whole zoom of the tile, so 6.5 showed rank 4 only from zoom 7); symbol collision keeps the map clear. **Layer order as built:** `city-labels` is above `drawings`, so MapLibre places the city names first and the drawings give way (the user's example, Byzantion, was hidden by drawings and marker labels).
- **Marker labels of named cities** (as built): the marker label of an item whose QID is a city of `cities.json` with a non-null name in the end year is hidden, so the era name shows; the marker stays and can be clicked. The filter is computed again at each settle; a city without an era name in that year keeps its marker label.
- A small dot or era-style city symbol is not added (the markers already show settlements).
- If `cities.json` fails to load, the era styles show no city labels and no message (the labels are decoration).
- Features whose current `name` is `null` are left out.
- "About" adds the city-data attributions (Wikidata CC0, Pleiades CC BY 3.0).

## 5. Tests

- Border script: Cliopatria record parsing (BCE years, inclusive ranges, POLITY filter), the merge (a historical-basemaps polygon is cut where a Cliopatria polygon covers it), snapshot year choice (steps and change years), size budget check.
- Names script: the decision order of 4.2 with fixtures (table hit, control-based hit, script rejection → fall-back), plain-letter conversion, range merging; curated-table test of 4.3.
- Web: unit test for `citiesFor(year)`; e2e: in the Early modern era the sample city labels show from the `cities` source and the OpenFreeMap `place` layer is not used; a range change updates a renamed sample city (the sample must include one renamed city, for example Istanbul or Gdansk/Danzig).
- Visual check with the real data: Istanbul at −600, 500, 1600, 1950 shows Byzantion, Constantinople, Kostantiniyye, Istanbul; early-year borders (for example −1500, −500, 700) show more polities than before.

## 6. Plans

- **Plan E — borders:** Sections 2–3.
- **Plan F — city names:** Section 4. Plan F needs the `qid` on border areas from Plan E.
