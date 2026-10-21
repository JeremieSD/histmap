# Modern strategy-map style — design

Date: 2026-10-21. Status: agreed in chat with the user, section by section; builder check done, open questions answered by the user on 2026-10-21.

## 1. Intent

The user finds the modern-day map ("today" era, end year ≥ 2000, and "All") hard to read: all land is one brown, countries cannot be told apart, the country names are lost, every label has the same weight, the white markers cover the land, and land and sea are flat (screenshot of the Balkans and the Black Sea, 2026-10-21).

The model is the map of the game *Imperator: Rome*. What the user likes in it, in their words: "it shows terrain alongside the rich colour scheme which makes each country / political entity look really good". So:

- **Terrain shows**: painted land (forest green, farmland yellow-green, desert sand, grey-brown mountains, white ice) with relief shading.
- **Each country has a rich colour**, partly transparent, so the terrain shows through it.
- **Country names are large** and spaced, across the country.
- **Provinces** have faint borders and smaller names.
- **The map comes first; the markers come second** at low zoom.

## 2. Goals

1. A new "today" era style in the Imperator look: painted land, relief, deep sea with lighter shallows, rich country colours over the land, thin dark borders, large country names.
2. **Identity colours**: each modern country has a colour from its usual association (flag, national team, strategy-game convention): France blue, United Kingdom red, Netherlands orange, Ireland green, and so on. Famous associations win: when two neighbours are too similar, the less famous one gets a clearly different shade or its second colour. A country keeps its colour in all years of the today era.
3. **Provinces**: the first level under the state (Bulgarian oblasts, Turkish iller, US states, German Länder) with faint borders and names. A province name is the name that the controlling state uses, in its own language — the same rule as the city names (plan F): plain Latin letters, no accents, no generic words ("Sofia Oblast" → "Sofiya", "Bolu Province" → "Bolu", "Bavaria" → "Bayern"); de-facto control decides (Crimea, Donbas: the same rulings as the cities).
4. **Text hierarchy**: country names largest, then province names, then important city names, then marker labels. Province and county markers do not compete with the province layer.
5. **Map first, markers second**: at low zoom the markers are smaller and less bright and most marker labels are hidden; labels appear by importance (`i`) as the user zooms in; at city level the markers are as clear as now. Hover and click work as now.
6. **Local names on the map, English in the hover text** (user, 2026-10-21: "use english names in the tidbit … like Al-Quds (Jerusalem) but have the localised name show"). Country, province and city names on the map are the local names. When the user points at one of these names, a hover text gives the local name with the English name in brackets, for example "Al-Quds (Jerusalem)", "Deutschland (Germany)". When both are the same, only one shows.
7. Marker items that are states or former states ("Ottoman Empire", "Kingdom of Montenegro") get no label on the modern map; the country names come from the border data.

## 3. Non-goals (this project)

- Other eras keep their old-map styles. The user wants the "map first" marker rules for all eras later; this project builds them so that they can be reused, but changes only the today era.
- Historical provinces for older years (no good year-by-year data; needs own research).
- Changes to the border data or the Cliopatria/historical-basemaps merge.

## 4. Anti-goals

- The map must not look like a satellite photo or a road map: no roads, no place-name clutter from the base tiles.
- No new paid service, API key, or dependency on a server that the project does not already use (OpenFreeMap) or that is not a public open-data bucket.
- The speed of Plan G must not get worse in a way the user notices: era change and range change times stay in the same range; the drag stays smooth.
- No accents and no non-Latin script in province names (user rule, as for cities).
- Never put the user's email into code, headers or files.

## 5. Decided parts of the how

These are Claude's calls under the user's delegation ("continue without my explicit permission"); the user said "fine, go ahead" to this description.

- **Low zoom land (world to region, about z0–5)**: a painted world raster, *Natural Earth II with shaded relief* (public domain), tiled by a build script and stored as a local raster PMTiles archive in `web/public/data` (git-ignored) with a small sample in git, like the borders. No runtime dependency on another server for it.
- **Higher zoom land (about z5 and up)**: the land-cover classes in the OpenFreeMap vector tiles (forest/wood, grass, farmland, sand, rock, ice/glacier, wetland) in the same palette, with **relief shading from a raster-dem source**: AWS Terrain Tiles (terrarium encoding, public open data, no key). The two land layers blend over a zoom range where the raster gets too coarse.
- **Sea**: deep blue far from the coast, lighter near the coasts (for example a blurred coast band or the bathymetry in the raster at low zoom); a soft coastline.
- **Country names**: a build-time display table maps each border `name` of the 2000+ snapshots to the local short name of the state and its English name (for example "Federated Republic of Germany" → Deutschland / Germany; wrong source names such as "Mali Federation" on Mali or "Estado Novo" on Cabinda are corrected here). The border data does not change. The local name follows the plain-letter rule ("Cote d'Ivoire", "Eire"). The label points have a `qid`; the area features do not.
- **Overseas parts and odd areas** (French Guiana, Martinique, Cabinda, "British Overseas Territories") take the colour of the parent state; small ones get no large name.
- **Country colours**: a hand-written table `state → colour` for the ~200 modern states with a one-line reason each, keyed through the display table. A build-time or test-time check finds neighbours in the 2000+ snapshots whose colours are too close and fixes the less famous one. The fill opacity is chosen so the terrain stays visible (start near 0.45–0.55 and judge on screenshots).
- **Provinces**: the true first level under the state. Natural Earth admin-1 (public domain, 10m) uses a lower level for some states (France départements, Italy and Spain provinces, United Kingdom counties); these units are merged by their parent field into the first level (13 French régions, Italian regioni, Spanish comunidades autonomas, England/Scotland/Wales/Northern Ireland).
- **Province names in non-Latin scripts** (Arabic, Hebrew, Persian, Thai, Devanagari, Georgian, Armenian, Japanese and others the pipeline cannot romanize): a hand-checked table of romanized local names, like the curated city table, so that a province agrees with its city ("Al-Qahira"). User choice. No English fallback on the map for these states.
- **Province data**: shapes from Natural Earth admin-1; local names from Wikidata through the existing city-name pipeline and cache (`web/scripts/cities`, `../histmap-cities-cache`), with the same plain-letter, generic-word and de-facto rules; output files like the cities (data file git-ignored, a sample in git, a SOURCE text).
- **Fonts**: self-hosted SDF glyphs as now (`web/scripts/glyphs`); a Roman-style capital face for the country names (Cinzel is already in the project).
- Attribution in the About text for each new source (Natural Earth, AWS Terrain Tiles / Mapzen sources, Wikidata).

## 6. Left to the builder

- The exact palette, opacities, halo and font sizes, the blend zoom range, the hillshade settings — judged on screenshots against the Imperator reference (the user's screenshot is not in the repo; describe the target in words in the plan).
- How state/former-state marker items are recognised for goal 6 (for example a QID list from Wikidata P31 ⊂ state/historical country, built by the city pipeline, used in the label filter like the city QIDs) — prefer a way that needs no Rust tile rebuild.
- How the marker "quieter at low zoom" rules are expressed (paint/layout expressions on zoom and `i`), and how they are made reusable for the other eras later.
- Whether the today-era fills need the areas file (Plan G: a style with an area layer gets the `borders-areas` source automatically).
- The neighbour-similarity measure (for example a colour difference in a perceptual space below a threshold).
- The size of the raster tile set and its max zoom.

## 7. Checks

- Unit tests: the colour table covers every state name in the 2000+ border snapshots (a missing name is a test failure or falls back to a documented default), the neighbour check passes, province names follow the plain-letter rule, the style builds and has the new sources/layers.
- E2E: the today era shows fills, the hillshade and the province names; markers have the quieter low-zoom look; existing era tests stay green.
- Screenshots of the Balkans/Black Sea, western Europe, and the Middle East at z3, z5 and z7, compared by eye with the description in section 1.
- Speed: run the Plan G perf scripts for the today era (load, era change, drag) and compare.
