# Era city names — data

The city labels of the era map styles (spec `docs/superpowers/specs/2026-10-20-early-borders-and-city-names-design.md`,
section 4). This folder makes the city set, gets the source data, and gives each city its names per
year (`names.mjs`), written by `build.mjs` to `cities.json`.

## Build

```
npm run cities -- --out public/data                               # full set (ignored by git)
npm run cities -- --out public/sample --bbox -12,34,42,62         # sample (in git)
```

Step 2 of the data build order in `../../README.md` (borders → cities → provinces → states → terrain).
Options: `--borders <dir>` (border snapshots, default `public/data/borders`; the sample uses the full
borders too), `--cache <dir>` (default `../../histmap-cities-cache`). Build the borders first: the build
reads `index.json` and the areas file of every snapshot, and stops with an error when `index.json` changes during the run
(run it again then). The output is written to `cities.json.part` and then renamed. A file above 3 MB is
not written. The build prints, per era, the share of the shown cities that got their name from each
step of spec 4.2, and the share of steps 1–3 before 1800 (target 60 %; full build 2026-10-20 after the final review fixes: 76.3 %, 4,978 named cities, 1.33 MB; sample: 76.5 %, 3,220 cities, 1.05 MB; 2026-10-21 with `en`: 1.41 MB and 1.11 MB, no name changed). Shown cities = the cities in
`cities.json` (a label in some year), counted once per snapshot year from 3000 BCE in which they exist;
a city with no known start year counts from its first named year (cleanup ruling: before, it counted
from 3000 BCE), and a city does not count in the years a checked city near it names the place.

`cities.json` = `[{ id, lon, lat, rank, en, names: [{ from, to, name }] }]`: `id` is the QID, `en` the English
name for the hover text "Local (English)" (plan H; `cityEnglish` in `names.mjs`: the Wikidata English label,
else the "mul" label, in plain letters, without a part after a comma or in brackets and without generic words
such as "Municipality of" or "Province"; "Mexico City" keeps "City"), `names` are
merged year ranges (astronomical years, inclusive; `from: null` = open start for a city without a known
start year, `to: null` = open end) over the years the city exists, and `name: null` means no label. A city with no name in any year is left out.

## States (`states.mjs`)

```
npm run states -- --out public/data                               # full set (ignored by git)
npm run states -- --out public/sample --bbox -12,34,42,62         # sample (in git)
```

Step 4 of the data build order in `../../README.md` (borders → cities → provinces → states → terrain).

`states.json` = the QIDs (numbers) of the Earth marker items (`items.parquet`) that are states or former
states: the today era shows their markers without a label (plan H, "map first, markers second"; the items
that are provinces, the QIDs of `provinces.json`, lose their label there too, see `src/main.js`). Two
Wikidata Query Service queries give the candidates (all subclasses of `COUNTRY_CLASSES`, then their
instances with coordinates; kept in `<cache>/states-candidates.json`, delete it to ask again); a candidate
is kept when it is in `items.parquet` and its P31 passes `createClassTest` for `COUNTRY_CLASSES` but not
for the settlement classes (human settlement Q486972 and `CITY_CLASSES`), and when it is not in the
`cities.json` of the output folder (build the cities first): former and present city-states such as Milan,
Venice, Hamburg or Singapore keep their marker label. Wikidata Query Service requests stop after 90 s and are
tried once more after a 429 or 5xx answer (after `Retry-After`, else 10 s).
2026-10-22: 2,221 candidates, 1,914 states (13.7 KB); sample 711 (5.0 KB).

## Languages (`languages.mjs`)

```
npm run languages -- --out public/data                            # full set (ignored by git)
npm run languages -- --out public/sample --bbox -12,34,42,62      # sample (in git)
```

Step 4 of the data build order in `../../README.md`, with the states (it reads no other output).

`languages.json` = the QIDs (numbers) of the Earth marker items that are languages (P31 within language
Q34770 and its subclasses): below zoom 7 the today era shows their markers without a label, since a
language marker sits near the middle of its country and repeats its name ("Romanian", "Serbian"). Built
like `states.json`: one Wikidata Query Service query gives the about 16,000 subclasses of Q34770, then
queries of 400 classes each give their instances with coordinates (one query is too long for a request
URL; kept in `<cache>/languages-candidates.json`, delete it to ask again); a candidate is kept when it is
in `items.parquet` and its P31 passes `createClassTest` for Q34770 (10 steps).
2026-10-22: 879 candidates, 713 languages (4.8 KB); sample 130 (0.8 KB).

## Sources

- **Items:** `items.parquet` from the Rust builder (`builder/`, WSL `~/histmap-data/items.parquet`).
  Copy it to the cache folder before a build:
  `wsl -e bash -lc 'cp ~/histmap-data/items.parquet /mnt/c/Users/Jerem/Projects/histmap-cities-cache/'`.
  It is read in Node with `hyparquet` (+ `hyparquet-compressors` for ZSTD).
- **Wikidata** (CC0): `wbgetentities` API, 50 entities per request, at least 250 ms between requests,
  `maxlag=5`, User-Agent `histmap-build/1.0 (static map data build)`. To add a contact to the
  User-Agent, set the environment variable `HISTMAP_UA_CONTACT` (for example a URL or an address);
  it is not stored in the repository. Each answer is kept in `<cache>/wikidata-entities-<version>.jsonl`
  (one line per entity: labels in all languages and the claims P31, P279, P17, P37, P2936, P1584,
  P571, P576, P1705, P424, P218, P36), so a second run makes no requests and a run that stops resumes from
  the cache. `<version>` is a hash of the kept claims and the requested props: when they change, the
  build starts with an empty cache. An answer that the API cuts (above about 12 MB) is completed by
  further requests. A batch that still fails after 5 attempts (backoff 2, 4, 8, 16 s,
  or the server's `Retry-After`) stops the build with an error: there is never a partial result.
- **Pleiades** (CC BY 3.0, <https://pleiades.stoa.org>): `names.csv` and `places.csv` of
  [isawnyu/pleiades.datasets](https://github.com/isawnyu/pleiades.datasets), commit
  `66309de6f9810ecd7c15bdec35ee8c122704cfde` (2026-10-19), with the licence file. `files.json` has the
  sha256 of each file; `ensurePleiades(cacheDir)` downloads a file only when it is missing or its
  checksum is wrong.

The cache folder is `histmap-cities-cache` next to the repository (outside git).

## City set (`cityset.mjs`)

1. Candidates: Earth items of the groups Settlements and Archaeological Sites, by importance
   (number of Wikipedia language editions), most important first.
2. Class test: an item is a city when one of its P31 values reaches, through P279 (subclass of) in at
   most 8 steps, one of these classes: Q7930989 (city or town), Q515 (city), Q3957 (town),
   Q15661340 (ancient city); or reaches Q15284 (municipality) and none of Q28575 (county), Q10864048
   and Q13220204 (first- and second-level administrative division). Many large cities have only a local
   class as P31 (Madrid: municipality of Spain; Marseille: commune of France; Bologna: comune of Italy;
   Bucharest: municipality of Romania; Philadelphia: city in the United States); US counties reach
   municipality, so the area classes are excluded. Q486972 (human settlement) is not used: it lets in
   villages with many bot-made Wikipedia articles (Siprage, Trojany, Bochotnica), which push out real
   towns. The capital (P36) of a country item among the
   candidates (P31 reaching Q6256 country, Q3024240 historical country or Q3624078 sovereign state) is
   always taken, also when its class fails and also beyond the target. The class entities come from
   the same Wikidata cache. The build log lists the 50 most important rejected candidates that are not
   countries or large areas, so a missing class shows.
3. Pleiades link: the item's P1584 (Pleiades ID), else a Pleiades place with the same name (title or
   any romanized name, no accents, any case) less than 10 km away.
4. Dedupe, most important first: one city per QID; a city with the same name less than 10 km from a
   more important one is merged into it; an ancient city (archaeological group, or with an end year)
   less than 5 km from a more important living city is merged into it (Byzantium into Istanbul). The
   kept city takes the Pleiades link it lacks and the earlier start year. A **former** city (archaeological
   group, an end year, P576 dissolved, or a direct P31 of ancient city Q15661340, former settlement
   Q22674925 or archaeological site Q839954) less than 10 km from a city of the checked table has no
   label in the years the checked timeline names the place (`curatedTwins` here, `shadowed` in
   `names.mjs`): Edo (Q215646, dissolved 1868) is left out next to Tokyo, and Pataliputra (Q389755,
   ancient city) keeps only its own checked years next to Patna. A living city is never muted, also
   without a Wikidata start year (final review: the rule muted 126 present-day cities, such as Neuss,
   Nanterre, Zhuhai and Amstelveen; now 13 cities have no name today, 8 of them former places).
5. Candidates are asked in chunks of 2,000 until the target (5,000 cities) is reached.
6. Years: `from` = earliest of the item start year (the builder takes it from P585, P571, P580 or
   P1619) and the earliest year of the Pleiades names that step 2 may use (`pleiadesForms`, below; so
   with a known start year `from` is that year); `to` = item end year; `null` = no limit.
7. Rank from importance quantiles: top 5 % → 1, next 15 % → 2, next 30 % → 3, rest → 4.

`City = { id, qid, label, lon, lat, from, start, to, rank, pleiades, former }` (`id` = QID; `start` = item start year; `label` = English label,
for logs; `former` = a former place, see point 4).

## Pleiades names (`pleiades.mjs`)

`loadPleiades(dir)` gives `Map<placeId, { title, lon, lat, names: [{ name, lang, from, to }] }>`:
geographic names whose association is certain or less certain and whose transcription is complete,
in the first romanized form; a form that lists alternatives (`/`, `;`, `,`, `?`, brackets) is left out.
`from`/`to` are the years of the name's attested periods (Pleiades `year_after_which` /
`year_before_which`), converted to astronomical years (−750 → −749).

Attribution: "City names: Wikidata (CC0), Pleiades (CC BY 3.0)." The build writes `<out>/cities-SOURCE.txt`
with the sources, licences (CC0 1.0; CC BY 3.0 with its URI), the pinned Pleiades commit and files, and
the changes (romanized, merged into year ranges); the sample has it in git.

## Names for a year (`names.mjs`)

`resolveName(city, year, ctx)` → `{ name, step }` follows spec 4.2:

1. **Checked table** (`curated.mjs`, `CURATED = [{ qid, names: [{ from, to, name, by }] }]`; the build
   uses an empty table while the file does not exist). Outside its own checked years, a city has no
   name where a checked city less than 10 km away has a name in that year (`shadowed`).
2. **Pleiades** (year ≤ 640): the names whose period holds the year (`pleiadesForms`), only in ancient
   languages (`la`, `grc`, untagged, and the ancient Near East: `akk`, `sux`, `hit`, `peo`, `elx`, `phn`,
   `cana`, `arc`, `hbo`, `egy`, `cop`, `syr`, `xur`) and with a vowel after conversion (`dmšq` is left
   out). Pleiades also lists modern names with periods that start far too early (it dates "İstanbul"
   from 1200 BC, "Tel Aviv" from 3300 BC), so modern languages are not used; "y" does not count as a
   vowel (`yrwslm` is left out). Final review rules: a name whose period ends in or after 1500 is a
   modern form and is left out; an untagged name is used only when it is the place title (or one part of
   an "A/B" title: al-Uqsur, Ariha, Tall Abu Hawwam are left out); "Col X" becomes "Colonia X", or is
   left out when another Latin form holds the year; a name applies from the later of its period start
   and the city's Wikidata start year (`start`: Basra 636, Hadrianoupolis 125, Thessalonike −314,
   Antiocheia −300, Tel Aviv 1909); before the first year of a checked city's timeline only names with
   an ancient-language tag are used (Gaziantep: no "Gaziantep" in 1200 BC). The reviewer's count of
   named ranges before the checked years of a checked city fell from 171 to 61, with no modern name
   left at rank 1–2. Among several
   names: the one in a language of the controlling state (Latin or Greek, in the state's order), else
   the one equal to the Pleiades title, else a Latin, then Greek, then untagged one, else the first one
   Pleiades lists; inside one language the form of the title wins, else the one with the longest period
   (Alexandreia, not Rhakotis).
3. **Controlling state** (only for years after 640 and not before the city's Wikidata start year
   `start`; antiquity uses only the checked table and Pleiades): the `area` of the border snapshot (latest
   at or before the year) that contains the city gives the state; a city in no area takes the nearest
   area within 15 km (ports outside the coarse coast mask). `../borders/hb-qids.json` maps area names to
   QIDs (128 names: the historical-basemaps units that hold the most city-snapshot pairs, and four modern
   areas whose Cliopatria `qid` is wrong (plan H: Guinea, Republic of China, Republic of Korea, Republic
   of the Congo); cultures and
   peoples are left out; each QID was checked against its English label); a name in this table wins over
   a Cliopatria `qid`, as Cliopatria links some polities to a wrong item (Byzantine Empire → Q112039853
   "Foreign relations of the Byzantine Empire"). Else the Cliopatria `qid` is used. The state's
   languages are its P37 values, else its P2936 values; a state item with neither (mostly Cliopatria
   dynasty items: Habsburg Austria, Song and Tang dynasty, Great Britain the island) uses the languages
   of the language-bearing item that `state-languages.json` maps it to (a mapping, not a correction).
   The label code of a language is its P424, else
   its P218, else the code of its P279 parent (Medieval Greek → `el`); a private-use code becomes its
   base (`la-x-medieval` → `la`). Latin and Ancient Greek are tried last when the state also has a living
   language (Kingdom of Hungary: Pozsony, not Posonium). Labels in modern Greek are used only from 1830
   and in Mongolian (Cyrillic) only from 1941, as earlier they give too modern forms (Romi under
   Byzantium; Cyrillic Mongolian under the Qing). The first language in which the city has an accepted
   label gives the name.
4. **Modern name** (year ≥ 1800): the label in a language of the city's country (P17), else the English
   label.
5. Else no name.

`timeline(city, years, ctx)` computes the name at each snapshot year and also at each year where the
checked table, a Pleiades name or a step limit (641, 1800) changes, so a rename falls in its exact year;
a checked timeline that starts before the city's `from` extends the city's existence. City `from` is the
earliest of the item start year and the Pleiades name years; `start` is the item start year alone.

### Scripts (`acceptedName`, `plainLetters`)

A label is used only when all its letters are in one accepted script. The scripts were checked on 20
native city names each (2026-10-20, labels from the Wikidata cache):

| Script | Result | Notes |
|---|---|---|
| Latin | accepted | accents removed (Kraków → Krakow, İstanbul → Istanbul) |
| Greek | accepted | ELOT 743 forms: ου → ou, αυ/ευ → av/ev (af/ef before a voiceless sound), initial Μπ/Γκ/Ντ → B/G/D (Athina, Thessaloniki, Lefkosia, Pafos) |
| Cyrillic | accepted | soft sign dropped, Bulgarian ъ → a (Tarnovo); Ukrainian labels by the 2010 national system (Kyiv, Zaporizhzhia, Uzhhorod) |
| Hangul | accepted | own Revised Romanization with the common sound changes (Gangneung, Mokpo, Silla); suffixes 시, 광역시, 특별시, 특별자치시 dropped (any-ascii gave Gangleung, Mogpo) |
| Han | accepted for Chinese only | pinyin as one word, 市 dropped; place-name readings of 长/長, 都, 重, 厦, 乐 (any-ascii gave Chengdou, Zhongqing, Zhangsha, Shamen) |
| Georgian, Armenian | not accepted | readable, but apostrophes for ejectives (p'arizi, Sp'ringfild) and no state in the border data needs them often |
| Devanagari, Thai | not accepted | inherent vowels lost or wrong (dilli, livrpul, ethriyr) |
| Arabic, Hebrew | not accepted | no vowels (brys, lyfrbwl) |
| Japanese | not accepted | kana reads poorly (kuararunpuru); kanji would get Chinese readings |
