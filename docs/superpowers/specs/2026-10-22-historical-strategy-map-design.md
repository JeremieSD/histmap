# Historical eras as strategy maps — design

Date: 2026-10-22. Status: approved by the user ("I am fine with the rest"), part by part; builder check done (no question needed the user; the answers are Claude's calls in section 5a).

## 1. Intent

After Plan H the user said of the modern map: "that looks so much better … now for the rest". On the older eras "the terrain and block colour effects aren't present like in modern". The user wants the five older eras (Ptolemaic up to 499, Mappa mundi 500–1499, Blaeu 1500–1799, Imperial 1800–1899, Pictorial 1900–1999) to get what made the modern map good — painted terrain with relief, and each state in a strong colour of its own — **while each era keeps its old-map look** (user chose option b: "each era keeps its old-map look … and gets terrain and strong colour areas in that look").

A throwaway spike (branch `spike-blaeu-terrain`, commit on top of `wheel-names`; not to be merged) showed the Blaeu era of 1650 with the Natural Earth II raster toned brown, AWS terrarium relief over the fills from zoom 2, and identity colours at 45 % opacity. The user: "I think the direction is good". The user asked for the Habsburgs in cream.

## 2. Goals

1. **Terrain in every older era.** The painted land (Natural Earth II raster, already built for Plan H: `web/public/data/terrain/ne2.pmtiles`) and the relief shading (AWS terrarium via the `relief://` protocol of `src/relief.js`) show in all five older eras, toned to each era's paper and ink (brown ink-and-wash on Blaeu paper; the engraved, cooler tone of a Victorian atlas for Imperial; the flat cream of Pictorial; warm papyrus for Ptolemaic; vellum for Mappa mundi).
2. **Identity colours, the same in all eras.** User: "same colours" — a state keeps one colour through all eras, as in strategy games (France blue in 1400, 1700, 1900 and 2024; the Ottomans green). The modern table (`src/era-styles/countries.js`) and the historical table are one colour system: a modern state and its historical predecessors share a colour where they are the same lineage (Kingdom of France / France / French Republic).
   - Famous associations win, as in Plan H ("countries that are famously blue (france) should be represented more").
   - The Habsburg lands are cream (user), strong enough not to read as uncoloured paper (spike value to start from: about `#e6d29a`, with a darker border band).
   - Neighbours in the same snapshot are clearly different (the Plan H ΔE2000 neighbour check, over all snapshots).
3. **Strong colour areas in the era's manner.** Every state gets a full-area colour (not only a border band or a pale wash), partly transparent so the terrain shows, painted in the era's manner (watercolour wash on Blaeu, engraved tints on Imperial, flat poster tints on Pictorial, …). The fills end at the coast (no colour over the sea).
4. **Peoples who were not states get no strong colour.** Areas of the border data that are peoples, cultures or tribal areas ("Australian aboriginal hunter-gatherers", "Khoisan", individual Aboriginal nations, North American nations, …) show only the terrain, possibly with a faint pattern, like the uncolonised land in Imperator (user: "sure that sounds good").
5. **Historical provinces where the state had named provinces.** User: "older provincial data should be based on whether the country had names such as africa for rome". Examples: Roman provinces (Africa, Hispania Tarraconensis, Aegyptus), and — where data allows — Achaemenid satrapies, Ottoman eyalets/vilayets, French provinces before 1790, Spanish viceroyalties, Mughal subahs, Russian governorates, US states and territories. Where there is no data for a state, it has no provinces.
   - **Approximate borders are accepted** (user: "sounds goood" to the proposal): names, dates, parent state and capital come from Wikidata; the province areas are computed by dividing the state's area of the snapshot between the province capitals, using modern admin-1 borders where an old province matches a modern region well, and exact open shapes where they exist.
   - Approximate province lines are drawn as faint dotted lines; the About text says they are approximate.
   - Province names follow the city rule: the name the state itself used, plain Latin letters (Rome: "Africa", "Aegyptus"; Ottomans: "Rumeli", "Anadolu").
6. **Map first, markers second in every era.** The quiet-marker rules of Plan H (`look.quiet`: smaller, dimmer markers at low zoom, labels by importance `i`, state and province items without labels, item labels below the map names) apply to all eras. This was the user's earlier wish ("map first, markers second … should apply to all maps later").

## 3. Non-goals

- The modern (today) era does not change, except that its colour table becomes part of the shared colour system (its colours stay as they are).
- No change to the border data itself (Cliopatria + historical-basemaps merge of Plan E).
- Country names in the older eras stay as they are now (the border-data names in each era's lettering); local-name rules for historical states are not part of this project.
- No paid data (Euratlas, GeaCron) and no data with non-commercial or no-redistribution licences (CHGIS, HGIS Germany, NHGIS raw files).

## 4. Anti-goals

- An older era must not lose its period character: its paper, sea pattern, lettering, drawings, cartouche and ornaments stay. It must not look like the modern map in other paper. (The title cartouche was removed on 2026-10-25 at the user's request; see the era-styles spec.)
- No colour over the sea; no strong colour on peoples' land.
- Speed: the older eras now load the areas file too. Era change and drag must stay in the range of the today era after Plan H (into today about 200 ms content on localhost; NET 20 cold load about 1.5 s). If that is not reachable, pre-tiled areas (Plan G open item) are in scope.
- No province shapes presented as exact when they are computed.
- Never put the user's email into code, headers or files.

## 5. Decided parts of the how

- Terrain source and relief: the existing NE2 archive and the `relief://` protocol (no new server). Hillshade over the fills (as in the spike and the modern map), from about zoom 2.
- **Claude's call:** the Ptolemaic and Mappa mundi eras get the same painted terrain and relief, toned to papyrus and vellum, not drawn hill symbols (the user was asked and said "the direction is good" without choosing; this keeps one terrain system).
- Colour key: a border feature has `name` and `ruler` (and some have `qid`). The colour comes from, in order: an identity entry for the ruler/lineage (e.g. "Spanish Habsburg" → Spain's yellow for "Cuba (Spain)", like the Plan H parent rule), an identity entry for the name, else a computed colour that is stable for that name in all years, adjusted by the neighbour check.
- The famous-state table is hand-written with a one-line reason per entry (about 200–300 states), keyed through a name/lineage table; the modern entries of `countries.js` are its newest members.
- Province data: Wikidata (CC0) for names, dates (P580/P582, P571/P576), parent state and capital coordinates; AWMC geodata (ODbL) for Roman provinces if its polygons prove usable; Natural Earth admin-1 (public domain) for matching modern regions. Build script and outputs like Plan H's provinces (data git-ignored, sample in git, SOURCE text, attribution in About).

## 5a. Claude's calls after the builder check

- **Coast:** as in the modern map: the era's own sea layer is drawn again above the fills (the `sea-cover` way of `today.js`, in each era's sea paint or pattern), so no build-time clipping. Today's coastline (OpenFreeMap water) is the base for all years.
- **Dynamic coasts** (user asked "is it possible for coasts to be dynamic?" and accepted the proposal): a small hand-made file of "old water" areas, each with a start and end year, drawn in the era's sea paint above the fills while the map year is in its range (same time filter as the borders). First set (about 20–40 areas): Zuiderzee polders (Flevoland, Wieringermeer, Noordoostpolder) before their drainage; the Aral Sea before its shrinking (Natural Earth historic lakes, public domain); the head of the Persian Gulf near Ur in early antiquity; the silted bays of Miletus and Ephesus; the Ravenna / Po delta coast in Roman times; large modern land reclamation (Dubai, Singapore, Tokyo Bay, Hong Kong). Shapes from Natural Earth (historic lakes, admin-1 for Flevoland) or drawn by hand from free-to-use old maps; marked approximate in About. Old land that is sea today (before the 1287 Zuiderzee flood) is optional and rare; it gets land paint, no relief and no fill. Changes not in the list stay at today's coast. Part of Plan I, after the coast cover.
- **Speed:** measure first (Plan I builds without pre-tiling); pre-tiled areas only if an era is over the budget of section 4 by more than 25 %.
- **Peoples vs states:** Claude decides (the user delegated these decisions); the list is a reviewed file in the repo with a reason per doubtful case; the user judges by screenshots afterwards. A wrong call is fixable data, not a gate.
- **Identity table:** Claude writes it (with one-line reasons, as `countries.js`); the Plan H rule holds: the famous colour wins and the less famous neighbour is repaired. Lineage aliases are complete for the famous states; the rest uses the computed colour.
- **Same colour across eras:** the hue and identity stay; an era may shift the tone (lightness, saturation) so the colour reads on its paper — e.g. the Habsburg cream is darker and more golden on the cream papers of Pictorial and Ptolemaic. A colour must stay recognisably the same state's colour.
- **Provinces:** Rome first. Plan J may stop with Rome plus the states whose data passes the quality check; a state whose computed provinces cover its area badly gets no provinces.
- **Style snapshots** of the five older eras are regenerated; their review is by screenshot. The today snapshot stays byte-identical.
- **The spike** (branch `spike-blaeu-terrain`, `web/src/era-styles/blaeu.js`) may be read for its tone values; it is deleted after Plan I.

## 6. Left to the builder

- How peoples are told apart from states (for example the Wikidata P31 of the label `qid`, Cliopatria vs historical-basemaps origin, name patterns, a reviewed list) — must be checked on the 4,112 border names; mistakes in either direction are visible.
- The exact tones, opacities and blend per era, judged on screenshots against the spike and the era's existing look; whether each era keeps its border band (Blaeu wash, Imperial colour band) on top of the full fill.
- How the computed colours are made stable and pleasant, and the neighbour-check repair rule for historical snapshots.
- The province-area algorithm (Voronoi of capitals clipped to the state's area, weighting, matching to admin-1), its quality thresholds (when a state's provinces are too poor to show), and which states are in the first release (Rome first).
- How to split the work into plans. Suggested: Plan I = look (terrain, identity colours, peoples, coast cover, quiet markers in all eras); Plan J = historical provinces.
- Whether pre-tiled areas are needed for speed.

## 7. Checks

- Unit: every border name of all snapshots resolves to an identity colour, a computed colour or "people (no fill)"; the neighbour check passes for all snapshots; same lineage → same colour; the other-era style snapshots change only in the documented ways.
- E2E: each older era shows the terrain, the relief, the fills (none on a people's area, none over the sea), and the quiet markers; failure paths (no ne2, relief host down, no areas) as for the modern map.
- Screenshots per era (Europe, the Mediterranean, the Middle East, East Asia, the Americas) compared by eye with the spike and with each era's old look.
- Speed: the Plan G/H perf scripts on each era.
- Provinces: Rome in 117 CE shows its provinces with Latin names; a state with no data shows none; approximate lines are dotted.
