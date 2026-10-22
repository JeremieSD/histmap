# Provinces of the modern map — data

The province names and lines of the "today" era style (plan H, spec
`docs/superpowers/specs/2026-10-21-modern-strategy-map-design.md`, goal 3 and section 5): the first level
under each state, with the name that the controlling state uses, in plain Latin letters and without
generic words ("Sofia Province" → "Sofiyska", "Bolu Province" → "Bolu", "Bavaria" → "Bayern").

## Build

```
npm run provinces -- --out public/data                               # full set (ignored by git)
npm run provinces -- --out public/sample --bbox -12,34,42,62         # sample (in git)
```

Step 3 of the data build order in `../../README.md` (borders → cities → provinces → states → terrain).
Options: `--borders <dir>` (border snapshots, default `public/data/borders`; the sample uses the full
borders too), `--cache <dir>` (Wikidata cache, default `../../histmap-cities-cache`, the cache of the city
build), `--ne-cache <dir>` (Natural Earth file, default `../../histmap-borders-cache`, the cache of the
border build). Build the borders first. The files are written as `.part` and then renamed; a file above
3 MB is not written (nothing is written then).

Outputs:

- `provinces.json` = `[{ id, lon, lat, area, en, names: [{ from, to, name }] }]`: `id` is the QID, `lon`/`lat`
  the label point (pole of inaccessibility of the province's largest polygon; for a province of several
  Natural Earth units, of their union), `area` km² (all polygons), `en` the English name for the
  hover text (`englishName`: the English label, else the "mul" label, without generic words, but whole
  when what is left is an adjective: "Silesian Voivodeship", "Jewish Autonomous Oblast", or only direction
  words that end in an adjective: "Southern Province", "North Western Province"; first the
  `CURATED_EN` of the curated table: "Flanders", "Wallonia", "Brussels"), `names` merged year ranges from
  2000 (`to: null` = open end). A province with no name in any year is left out.
- `provinces-lines.json` = a FeatureCollection with one MultiLineString per country (`c` = Natural Earth
  `adm0_a3`): the boundary lines between two provinces of that country only (country borders come from the
  border data; coasts are not drawn). Douglas–Peucker with 0.004° and coordinates rounded to 0.001° (about
  0.7 and 0.2 px at zoom 8). The sample keeps the lines that reach into its box.
- `provinces-SOURCE.txt`: sources, licences and changes.
- `scripts/provinces/capitals.json` (full build only, in git): every province whose capital (P36), or the
  province itself, is in the city table, with its names; the test checks that a province named after its
  capital (same QID or same English name) has the city's checked name.

Sizes and counts (2026-10-22, Task 8): full — 3,401 provinces with a name, 0.43 MB; 6,635 lines,
2.38 MB. Sample — 767 provinces, 0.10 MB; 1,700 lines, 0.54 MB. Natural Earth: 4,594 admin-1 units →
3,636 provinces (3,401 with a QID). Build time with a warm cache: under 1 min.

## Sources

- **Shapes:** Natural Earth 1:10m `ne_10m_admin_1_states_provinces.geojson` (public domain), from
  `nvkelso/natural-earth-vector` commit `693f11422f4e08d2da4566b854dda53eb7c39fb3` (the commit of the
  border build). `files.json` has its sha256; the build downloads it only when it is missing or its
  checksum is wrong.
- **Names:** Wikidata (CC0) through the city build's client and cache (`../cities/wikidata.mjs`, same
  User-Agent, same cache file): the provinces, the states and countries, and their languages.
- **Control:** the border snapshots from 2000 (`index.json`; 2000, 2006, 2010, 2014, 2024): the state
  whose area holds the province's label point (`controllersIn` of the city build, with
  `../borders/hb-qids.json`), as for the cities (Crimea, Donbas: the same rulings).

## Merge rules (`merge.json`)

Natural Earth uses a lower level than the first one for some states. `merge.merge[adm0_a3]` =
`{ field, map?, byName?, qids }` groups a country's units by `field` (`byName`: a unit that the field
puts in a wrong group, by unit name; `map`: field value → group); each group's QID is in `qids` (checked:
the build prints each merged province with its English label). Other units are their own province, with
Natural Earth's `wikidataid`; `unitQids` (by `adm1_code`) corrects wrong ones. A unit without a QID is
drawn in the lines but has no label (265 units: Kosovo, Hong Kong, island dependencies and others).
A QID on units of two countries (a Natural Earth error) stays with a merged province, else with the
larger one. `stateLanguages` (state QID → label codes) overrides the state's languages where Wikidata
gives a wrong first language for province names.

Decisions (the build prints units before/after per country and flags more than 40). Rule: the true first
level where the NE fields have it; where the first level is municipalities (Latvia, Slovenia, North
Macedonia, Malta), the statistical or planning regions of the NE fields, so that a province has a size
that the map can show. Azerbaijan, Uganda and the Philippines keep their first level (rayons, districts,
provinces), which is of a usable size.

| Country | NE units | Rule | Provinces | Reason |
|---|---|---|---|---|
| United Kingdom | 232 | `geonunit` | 4 | spec: England, Scotland, Wales, Northern Ireland |
| France | 101 | `region` + map of the 22 old régions to the 13 of 2016 | 18 | spec: 13 metropolitan régions; 5 overseas régions |
| Italy | 110 | `region` | 20 | spec: regioni |
| Spain | 52 | `region` | 19 | spec: 17 comunidades autonomas + Ceuta, Melilla |
| Hungary | 43 | `region_sub` (+ Budapest, Csongrád, Baranya by name) | 20 | 19 counties + Budapest; NE lists the cities with county rights as units |
| Burkina Faso | 45 | `region` | 13 | regions are the first level (provinces the second) |
| Latvia | 119 | `region` | 5 | NE has the 119 municipalities of before 2021, 21 of them with one wrong QID; the 5 planning regions instead |
| Belgium | 11 | `geonunit` | 3 | regions (Flanders, Wallonia, Brussels) are the first level; provinces the second |
| Bosnia and Herzegovina | 18 | `geonunit` (+ Brčko by name) | 3 | entities: Federation, Republika Srpska, Brčko District |
| Slovenia | 193 | `region` | 12 | statistical regions (the municipalities are too small for the map; as Latvia) |
| North Macedonia | 84 | `region` + map (Greater Skopje → Skopje) + byName for the 15 units without a region | 8 | statistical regions (as Slovenia) |
| Malta | 68 | `region_sub` + map | 6 | the 6 statistical districts, named by the region of 2022 that covers each (Southern Harbour → Port, Northern Harbour → Eastern, South Eastern → Southern; Northern, Western, Gozo); the districts have no QID in Wikipedia |
| Azerbaijan | 78 | none | 77 | rayons (+ Nakhchivan's) are the first level; economic regions are not administrative |
| Uganda | 112 | none | 111 | districts are the first level; the 4 regions are not administrative |
| Philippines | 118 | none | 118 | provinces and independent cities are the first-level local governments |
| Russia, Turkey, Thailand, Vietnam, USA, Algeria, Japan, Romania | 42–86 | none | same | already the first level |

`unitQids` corrects: Kyiv Oblast (NE gives the city's QID), Lachin District (NE gives it the QID of
Lankaran, so the two were one province), Pomoravlje District (NE has no QID for it, and gives the QID of
Rasina to the Rasina unit that it names "Pomoravski"), Bac Kan (NE calls it "Dong Bac" with the QID of the
Northeast region), Tirana and Durres (NE names both units "Durres": it gives the Durres QID to the
unit of Tirana, "Qarku i Tiranes", and none to Durres), Essequibo Islands-West Demerara, Cotabato
City, Sanaa Governorate, and the 22 regions of Madagascar (NE has none or the QIDs of the old provinces).
`stateLanguages`: United States → English (Wikidata lists Hawaiian and Spanish as official languages, not
English: "Kekeka" for Texas), Ireland → English (county labels in Irish are genitive forms after
"Contae": "Bhaile Atha Cliath"), United Kingdom → English (Scotland's own languages are Gaelic and Scots),
New Zealand → English, South Africa → English, India → English and Pakistan → English (their official
romanized names are the English forms: Uttar Pradesh, Punjab, Sindh).

`../borders/hb-qids.json` (shared with the city build) also links four modern areas whose Cliopatria `qid`
is wrong: Guinea → Q1006 (was Equatorial Guinea), Republic of China → Q865 (was the PRC), Republic of
Korea → Q884 (was North Korea), Republic of the Congo → Q971 (was the DR Congo).

## Names (`lib.mjs`)

For each snapshot year from 2000 (and where the curated table changes):

1. **Curated table** (`curated.mjs`, `CURATED_PROVINCES[qid] = [{ from, to, name }]`; Task 5, Task 8
   for Greece): 836 provinces in `curated/` (region files with their romanization conventions at the
   top): the 684 that the build listed (`curated/needed.json`), and labels in a wrong form (Belgian, Latvian, Cypriot,
   Serbian, Macedonian, Albanian, Belarusian, Mongolian and North Korean names, Sofia, Tibet, Shaanxi,
   Macau, Taiwan, the Lebanese governorates in French, Burkina Faso before 2025, capital provinces that
   must agree with the city table: Tirana; the 13 Greek regions in the nominative without "Perifereia": "Kentriki
   Makedonia", "Attiki"). A row can also give the English name of the hover text (`CURATED_EN`: the
   Belgian regions, the four North Macedonian regions named after a direction: "Southwest").
2. **Controlling state**: the state that holds the label point (else the province's country, P17, when no
   state with languages holds it). Its label codes are `stateLanguages[qid]` or `languagesOf` of the city
   build; Moldovan "mo" (Cyrillic labels) counts as Romanian.
3. **First language**: when the state's first language is in a script that does not romanize well
   (Arabic, Persian, Pashto, Devanagari, Thai, Japanese …; seen on the province's label in that language,
   else on the state's own label), the name is null. There is no fallback to a minority language with a
   Latin label (Uzbek in Afghanistan, Kurdish in Iraq) or to English (India).
4. **Language order**: the province's own official languages (its P37 only, not P2936) that the state has
   (Wallonia: French; Catalonia: Catalan), then the languages of its native labels (P1705; Ticino:
   Italian), then the state's order. Per language: the Latin variant labels (Serbian: sr-el, sr-latn, sh),
   the label (or the "mul" label, which Wikidata uses for all languages without their own), then the
   native labels. The first form of a label with several ("Trentino-Alto Adige/Südtirol") is used; Chinese
   and Korean suffixes (省, 自治区, 县/縣, 市, 特別市, 도, 특별시, 광역시, 직할시 …) are cut before
   romanization; the label must be in an accepted script (`acceptedName`, `plainLetters` of the city
   build).
5. **Generic words** are dropped (`GENERIC_WORDS`, below). When what is left is an adjective (ru, uk, be,
   bg, mk, sr: "-skaya", "-ska", "-ski" …) or a genitive (sv "-s", fi "-n", lt "-aus/-io/-os", lv "-s/-es",
   el "-is/-ou/-as", sq "-es/-it"):
   (a) a later label of the same language that is not one (a nominative native label: "Uusimaa");
   (b) for a genitive, the capital city's (P36) name in the same language when the stems match
   ("Stockholms lan" → "Stockholm", "Vilniaus apskritis" → "Vilnius", "Qarku i Elbasanit" → "Elbasani");
   (b2) for a Swedish genitive, the name without its -s ("Norrbottens lan" → "Norrbotten", "Vastra
   Gotalands lan" → "Vastra Gotaland"; `GENITIVE_ENDING`; Task 8 fix round 1: these 14 län kept their
   full label before, because their capitals have other names);
   (c) else the full label with its generic word ("Moskovskaya oblast", "Lvivska oblast", "Minskaya
   voblasts"; the Greek regions are in the curated table). Adjectives never
   take the capital: an oblast and its capital city are different places. The check runs only when a generic word was dropped.
6. Else no name (`null`).

The build prints the provinces per rule (2026-10-21, provinces with the rule in any year): label as is
1,430; generic word dropped 1,080; adjective/genitive (a) native label 25, (b) capital city 23, (c) full
label 143; null because of the first language 714, null without any accepted label 5. It then lists
the provinces that need a curated name: 684 before Task 5 (`curated/needed.json`: Thailand 77, Algeria
48, Japan 47, Afghanistan 32, Iran 31, Egypt 27, …; South Lebanon and Nabatieh, null in 2006–2013, where
the border data has no Lebanese control), 0 with the curated table. 2026-10-22 (Task 8; as the build
prints them, curated names not counted): label as is 1,362; generic word dropped 1,082; (a) 19, (b)
12, (b2) 14, (c) 85.

Generic words (`GENERIC_WORDS` in `lib.mjs`, with tests) are dropped at the start or the end of a name,
with a connector after or before them ("Region de Murcia" → "Murcia", "Mkoa wa Dodoma" → "Dodoma");
some only before a connector ("Comunidad de Madrid" → "Madrid", but "Comunidad Valenciana"); a few
proper names are kept ("Free State", "Republika Srpska", "Distrito Federal"); a name is never emptied. A
capitalised article after the dropped word starts the name ("Departamento de La Paz" → "La Paz"); a
lower-case one is a connector ("Region de la Araucania" → "Araucania"). Task 8 added Saint Lucia's
"Quarter", Singapore's "Community Development Council" and the Central African "Economic Prefecture".

Known limits: Malta's names are Maltese ("Ghawdex", "Tal-Port Malta"). Natural Earth has shapes from before
some reforms, and the names follow the shapes, not today's units: Nepal's 14 zones (provinces since 2015),
Morocco's 16 regions of 1997-2015, Oman's Ash Sharqiyah and Al Batinah before the 2011 split (South keeps
the old region's QID: "Ash-Sharqiya" to 2010), Ethiopia's Southern Nations region (divided from 2020),
Nouakchott (three wilayas from 2014), Burkina Faso's 13 regions (17 from 2025), Vietnam's provinces before
the 2025 merger. The curated table overrides the Belgian regions
("Vlaams Gewest" → "Vlaanderen"), the Latvian and Cypriot genitives ("Vidzemes regions" → "Vidzeme",
"Eparchia Lefkosias" → "Lefkosia"), "Sofiyska" → "Sofiyska oblast", Tibet ("Xicang" → "Xizang": the
city romanizer reads 藏 as "cang") and Taiwan's pinyin ("Taibei", "Gaoxiong" → "Taipei", "Kaohsiung").

Attribution: "Province shapes: Natural Earth (public domain); province names: Wikidata (CC0)."
