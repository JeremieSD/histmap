# Plan I — Historical eras as strategy maps: the look — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The five older eras (Ptolemaic, Mappa mundi, Blaeu, Imperial, Pictorial) get painted terrain with relief, one identity colour per state that is the same in all eras, no fill on peoples, colours that stop at the coast (also at coasts that changed with the years), and the quiet "map first" markers — each era keeping its old-map look.

**Architecture:** Shared terrain helpers (from `today.js`) give every older era the NE2 raster and the `relief://` hillshade, toned per era. A new identity module resolves each border area (`name`, `ruler`) to a lineage colour, a modern `COUNTRIES` colour, a stable computed colour, or "people" (no fill); `main.js` runs `paintAreas` on each areas file before `setData`, which writes per-era toned colours into the features (`fc`, `fb`, `fo`), so the styles stay small (`['get', 'fc']`). The style builder gets a generic `seaCover` hook (the era's own sea, with its pattern, drawn again above the fills, plus a time-filtered "old water" layer).

**Tech Stack:** MapLibre GL JS 6 (style expressions, `global-state`), Vite (`?url` asset import), Vitest, Playwright, Node scripts (fixtures, colour repair, old-water build), Natural Earth (public domain).

**Spec:** `docs/superpowers/specs/2026-10-22-historical-strategy-map-design.md` (approved 2026-10-22). Plan J (historical provinces, spec goal 5) is a separate later plan and not part of this one.

## Global Constraints

- Speak to the user in ASD-STE100 Simplified Technical English (project CLAUDE.md). Code comments follow the existing style (plain English, one-line "why" comments on table entries).
- The today era does not change: `eraStyleFor(2024, ctx)` must stay deep-equal to the fixture captured in Task 1 (spec 3 and 5a: "The today snapshot stays byte-identical").
- No change to the border data or its build (spec 3). Colours are added at runtime (`paintAreas`), not in the border files.
- Each older era keeps its paper, sea pattern, lettering, drawings, cartouche, ornaments (spec 4). It must not look like the modern map in another paper.
- No colour over the sea; no strong colour on peoples' land (spec 4).
- Same colour across eras: hue and identity stay; an era may change lightness and saturation only (spec 5a). Habsburg (Austrian lineage) cream starts at `#e6d29a` (spec 2.2).
- Famous colours win; the less famous neighbour moves (spec 2.2, 5a). Neighbour threshold: `MIN_NEIGHBOUR_DELTA_E` = 12 (CIEDE2000), as in `countries.js`.
- No NC or paid data. Sources: Natural Earth (public domain), hand-drawn shapes from free-to-use old maps; marked approximate in About.
- Speed budget (spec 4, 5a): era change and NET20 cold load in the range of today after Plan H (into today ~200 ms localhost; NET20 cold ~1.5 s). Pre-tiling only if an era is more than 25 % over that.
- Never put the user's email into code, headers or files.
- Work on branch `plan-i-historical-look`, made from `wheel-names` (or from `main` if the user merged Plan H and wheel-names first). The spike branch `spike-blaeu-terrain` may be read (`git show spike-blaeu-terrain:web/src/era-styles/blaeu.js`), never merged.
- Commit trailer on every commit:
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01CzxfULFXzwh17sNn7HMucZ`.
- Full border data is at `web/public/data/borders/` (264 snapshots, git-ignored); the sample (`web/public/sample/borders/`: 1500, 1783, 1900) is what e2e uses.

## Review Focus

1. **One areas snapshot shown in two eras** (the 1783 snapshot serves both 1783–1799 Blaeu and 1800–1880 Imperial): each era must show its own tones, and the cached collection in the border store must not be changed. Test in Task 5.
2. **First frame of an older era before the `year` global state is set**: old water must already match the end year (no flash of the ancient Persian Gulf in 1700). Test in Task 8.
3. **Terrain archive missing or relief host down in an older era**: ready, no message, the era shows on its plain paper (same as today). E2E in Task 9.
4. **A peoples area next to a state**: no fill and no band on the people; the state's fill and band stay. Test in Task 4 (`paintAreas` leaves no `fc`) and Task 6 (fill and band layers filter on `['has', 'fc']`).
5. **Light identity colours on light paper** (Habsburg cream on Pictorial cream, Finland white on Ptolemaic papyrus): every toned lineage colour stays at least ΔE00 10 from the era's paper. Test in Task 5.

---

### Task 1: Today guard and shared terrain helpers

**Files:**
- Create: `web/src/era-styles/terrain.js`
- Create: `web/test/fixtures/era-styles/today-style.json` (captured from the current code, before any change)
- Modify: `web/src/era-styles/today.js` (use the helpers)
- Test: `web/test/unit/era-styles.test.js`

**Interfaces:**
- Produces (`terrain.js`):
  - `terrainArchive(ctx) -> string` — `${ctx.dataBase}terrain/ne2.pmtiles`.
  - `terrainSources(ctx) -> object` — `{ ne2?, relief }` exactly as today's `extraSources` has them (ne2 left out when `ctx.archiveFailed`; same `tileSize`, `maxzoom`, `attribution`).
  - `terrainRaster(ctx, paint, maxzoom = 7) -> Layer[]` — `[]` when `ctx.archiveFailed`, else one layer `{ id: 'terrain', type: 'raster', source: 'ne2', maxzoom, paint: { ...paint, 'raster-fade-duration': 0 } }`.
  - `hillshade(paint, minzoom) -> Layer` — `{ id: 'hillshade', above: 'fills', type: 'hillshade', source: 'relief', minzoom, paint }`.

- [ ] **Step 1:** Before you change code, write the capture: a one-off node command that writes `JSON.stringify(eraStyleFor(2024, CTX), null, 1)` for `CTX = { glyphs: 'http://x/{fontstack}/{range}.pbf', dataBase: 'http://x/data/' }` and for `{ ...CTX, archiveFailed: true }` to `today-style.json` as `{ "ok": ..., "archiveFailed": ... }`. Run it with vite-node or vitest (the module imports `?url`-free code today, so `npx vite-node` works).
- [ ] **Step 2: Write the guard test** in `era-styles.test.js`, `describe('today strategy-map style')`:

```js
it('stays exactly as after Plan H (spec 5a: the today style does not change)', () => {
  const want = JSON.parse(readFileSync(new URL('../fixtures/era-styles/today-style.json', import.meta.url), 'utf8'));
  expect(JSON.parse(JSON.stringify(eraStyleFor(2024, CTX)))).toEqual(want.ok);
  expect(JSON.parse(JSON.stringify(eraStyleFor(2024, { ...CTX, archiveFailed: true })))).toEqual(want.archiveFailed);
});
```

- [ ] **Step 3:** Run `cd web && npx vitest run test/unit/era-styles.test.js` — PASS (fixture from the same code).
- [ ] **Step 4:** Write `terrain.js` and make `today.js` use `terrainArchive`, `terrainSources`, `terrainRaster` and `hillshade`. Keep the property order of every object the same (the guard compares with `toEqual`, which ignores key order, but keep it for readable diffs).
- [ ] **Step 5:** Run `npm test` — all pass, the guard too.
- [ ] **Step 6:** Commit `Plan I task 1: today style guard, shared terrain helpers`.

---

### Task 2: Builder hooks `seaCover` and `fillFilter`

**Files:**
- Modify: `web/src/era-styles/build.js`
- Test: `web/test/unit/era-styles.test.js` (`describe('optional era hooks')`)

**Interfaces:**
- Produces (era definition options, documented in the `buildEraStyle` comment):
  - `fillFilter` — the filter of the `fills` layer when `fillColour` is set (default `isKind('area')`).
  - `seaCover: true` — adds layer `sea-cover` just above `borders-end`: `{ id: 'sea-cover', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', filter: ['==', ['get', 'class'], 'ocean'], paint: <the same paint object as the 'sea' layer> }` (so `fill-pattern` and `fill-outline-color` come along). Extra layers may name `above: 'sea-cover'`.
- Today does not set `seaCover` (it keeps its own `sea-cover` extra layer; the guard of Task 1 must stay green).

- [ ] **Step 1: Write the failing tests:**

```js
it('seaCover draws the era sea (with its pattern) again just above borders-end, ocean only', () => {
  const s = buildEraStyle({ ...BASE_DEF, seaPattern: 'x:sea', seaCover: true }, CTX);
  const ids = s.layers.map((l) => l.id);
  expect(ids.indexOf('sea-cover')).toBe(ids.indexOf('borders-end') + 1);
  const cover = s.layers.find((l) => l.id === 'sea-cover');
  expect(cover.filter).toEqual(['==', ['get', 'class'], 'ocean']);
  expect(cover.paint).toEqual(s.layers.find((l) => l.id === 'sea').paint);
});
it('extra layers can go above sea-cover', () => { /* an extra with above: 'sea-cover' lands right after it */ });
it('fillFilter replaces the filter of the fills', () => {
  const s = buildEraStyle({ ...BASE_DEF, fillColour: ['get', 'fc'], fillFilter: ['has', 'fc'] }, CTX);
  expect(s.layers.find((l) => l.id === 'fills').filter).toEqual(['has', 'fc']);
});
```

(`BASE_DEF`: reuse the minimal definition the existing hook tests use.)
- [ ] **Step 2:** Run the file — the three tests FAIL.
- [ ] **Step 3:** Implement in `build.js`. `sea-cover` must be in `base` (not an extra) so `insertExtras` can anchor to it.
- [ ] **Step 4:** `npm test` — all pass.
- [ ] **Step 5:** Commit `Plan I task 2: seaCover and fillFilter era hooks`.

---

### Task 3: Identity colour engine, fixtures and neighbour repair

**Files:**
- Create: `web/scripts/colours/extract.mjs` (fixtures of all snapshots before 2000)
- Create: `web/scripts/colours/repair.mjs` (writes the repairs file)
- Create: `web/src/era-styles/identity.js`
- Create: `web/src/era-styles/colour-repairs.json` (generated, committed)
- Create: `web/test/fixtures/colours/names-all.json`, `web/test/fixtures/colours/neighbours-all.json` (generated, committed)
- Test: `web/test/unit/identity.test.js`

**Interfaces:**
- Consumes: `namesOf(snapshots)`, `neighbourPairs(areas, touchKm)` and `TOUCH_KM` from `scripts/countries/extract.mjs`; `COUNTRIES`, `countryOf`, `deltaE2000`, `MIN_NEIGHBOUR_DELTA_E` from `countries.js`.
- Produces (`identity.js`):
  - `LINEAGES: Record<string, { colour?: string, modern?: string }>` — a lineage id → its colour, or `modern: '<COUNTRIES key>'` to take the modern colour (no copy of the hex). Empty in this task except the entries the tests need; Task 5 fills it.
  - `RULER_LINEAGE: Record<string, string>`, `NAME_LINEAGE: Record<string, string>` — border `ruler` / `name` → lineage id.
  - `COMPUTED: string[]` — 24 hex colours for names without an identity (mid-strong tints that read on all papers; every pair ΔE00 ≥ 10).
  - `fnv1a(s: string) -> number` — 32-bit FNV-1a (offset 2166136261, prime 16777619, `Math.imul`, `>>> 0`).
  - `computedColour(key: string) -> string` — `COMPUTED[REPAIRS[key] ?? fnv1a(key) % COMPUTED.length]` (REPAIRS = `colour-repairs.json`, key → palette index).
  - `identityOf({ name, ruler }) -> { colour: string, lineage: string | null } | null` — order: `isPeople(name)` → `null`; `RULER_LINEAGE[ruler]`; `NAME_LINEAGE[name]`; `COUNTRIES` entry (via `countryOf`) of `name`, then of `ruler`, when it is not `disputed` (lineage `null`); else `{ colour: computedColour(ruler ?? name), lineage: null }`.
  - `isPeople(name) -> boolean` — reads `PEOPLES` from `peoples.js` (Task 4; in this task create `peoples.js` with `export const PEOPLES = new Set([])`).
- Fixture shapes: `names-all.json` = `{ years, names: [{ name, roles, features, areaKm2, years }] }` (as `names-2000.json`, all snapshots with year < 2000); `neighbours-all.json` = `{ touchKm, pairs: [[a, b, count]] }`, `a < b`, `count` = number of snapshots in which they touch. If the file is over 1.5 MB, keep only pairs where both names have `areaKm2 ≥ 1000` and write that rule into the file as `"rule"`.

- [ ] **Step 1:** Write `extract.mjs` (reuse the exported functions; usage `node scripts/colours/extract.mjs [bordersDir]`) and run it on the full data. Record the fixture sizes in the commit message.
- [ ] **Step 2: Write the failing tests** (`identity.test.js`):

```js
it('fnv1a is the 32-bit FNV-1a hash', () => {
  expect(fnv1a('')).toBe(2166136261);
  expect(fnv1a('a')).toBe(0xe40c292c);
});
it('gives a name without identity the same computed colour every time', () => {
  expect(identityOf({ name: 'Zzz', ruler: null })).toEqual({ colour: computedColour('Zzz'), lineage: null });
});
it('gives a colony its ruler\'s modern colour when its own name has none', () => {
  expect(identityOf({ name: 'Cuba (Spain)', ruler: 'Kingdom of Spain' }).colour).toBe(countryOf('Kingdom of Spain').colour);
});
it('keeps the computed palette apart: every pair ΔE00 ≥ 10', () => { /* all pairs of COMPUTED */ });
it(`gives areas that touch in any snapshot before 2000 colours at least ΔE00 ${MIN_NEIGHBOUR_DELTA_E} apart`, () => {
  // For each fixture pair: skip peoples and same-colour-source pairs (same lineage, or same ruler key);
  // collect `${a} / ${b} (${count}): ${d}` when d < MIN; allow the entries of ACCEPTED_CLOSE.
  expect(close).toEqual([]);
});
it('repairs only names that need it', () => {
  // every REPAIRS key is a fixture name, and its hash slot would break the neighbour check
});
```

`ACCEPTED_CLOSE` (exported from `identity.js`): `Record<'a / b', string>` — identity pairs that touch but are both famous, each with a reason; at most 20 entries.
- [ ] **Step 3:** Run — FAIL.
- [ ] **Step 4:** Implement `identity.js` and `repair.mjs`. Repair rule (deterministic): go through the fixture names by `areaKm2` descending; identity colours are fixed; a computed key takes the first palette index, starting at `fnv1a(key) % 24` and going up (mod 24), whose colour is ΔE00 ≥ 12 from all its already-coloured neighbours; write the key to `colour-repairs.json` only when that index is not the hash slot. If no index works, keep the one with the largest least ΔE and print it (the test then lists it).
- [ ] **Step 5:** Run `node scripts/colours/repair.mjs`, then `npm test` — all pass.
- [ ] **Step 6:** Commit `Plan I task 3: identity colour engine, all-snapshot fixtures, neighbour repair`.

---

### Task 4: Peoples (no fill)

**Files:**
- Modify: `web/src/era-styles/peoples.js`
- Test: `web/test/unit/identity.test.js`

**Interfaces:**
- Produces: `PEOPLES: Set<string>` (border names of peoples, cultures, tribal areas, bands, archaeological cultures) and `NOT_PEOPLES: Record<string, string>` (names that match `PEOPLE_PATTERN` but are states, with the reason).
- `PEOPLE_PATTERN = /hunter|gather|forager|nomad|tribe|culture|peoples?\b|aborigin|clans?\b|herders|pastoral|natives/i` (exported).

- [ ] **Step 1: Write the failing tests:**

```js
it('puts every name that matches the people pattern in PEOPLES or NOT_PEOPLES', () => {
  const left = NAMES.filter((n) => PEOPLE_PATTERN.test(n.name) && !PEOPLES.has(n.name) && !(n.name in NOT_PEOPLES));
  expect(left.map((n) => n.name)).toEqual([]);
});
it('lists only names of the snapshots', () => { /* every PEOPLES and NOT_PEOPLES key is in names-all.json */ });
it('gives peoples no colour', () => {
  expect(identityOf({ name: 'Australian aboriginal hunter-gatherers', ruler: null })).toBeNull();
  expect(identityOf({ name: 'Khoisan', ruler: null })).toBeNull();
});
it('keeps the famous states out of PEOPLES', () => {
  for (const n of ['Roman Empire', 'Ottoman Empire', 'Mughal Empire', 'Aztec Empire', 'Inca Empire', 'Kingdom of France']) expect(PEOPLES.has(n), n).toBe(false);
});
```

(Use the names exactly as they occur in `names-all.json`; change the examples to the fixture spelling if needed.)
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Fill `PEOPLES`. Start from the pattern matches (about 112), then go through the other names that are not states: individual nations of North America, Australia, Siberia, Amazonia, Africa without a state structure (e.g. "Maori", "Khoisan", "Iroquois"…). Rule for the doubtful cases: a confederation or chiefdom with a named ruler and a seat (Iroquois Confederacy, Powhatan, Zulu Kingdom) is a state; a people, language group, culture or way of life is not. A comment gives the reason on each doubtful entry (one line). Write the list of doubtful calls to the task report so the controller can show the user.
- [ ] **Step 4:** Rerun `node scripts/colours/repair.mjs` (peoples drop out of the neighbour check), then `npm test` — all pass.
- [ ] **Step 5:** Commit `Plan I task 4: peoples get no fill`.

---

### Task 5: The identity table, era tone and `paintAreas`

**Files:**
- Modify: `web/src/era-styles/identity.js` (`LINEAGES`, `RULER_LINEAGE`, `NAME_LINEAGE`, `ACCEPTED_CLOSE`; new functions)
- Modify: `web/src/main.js` (areas `setData` through `paintAreas`)
- Modify: `web/scripts/colours/repair.mjs` output (rerun)
- Test: `web/test/unit/identity.test.js`

**Interfaces:**
- Consumes: Task 3 and 4 exports; `ERA_DEFS` (each older era def gets a `tone` in Task 6/7; here test with stub defs).
- Produces:
  - `mixHex(a: string, b: string, t: number) -> string` (linear sRGB channel mix, rounded).
  - `eraTone({ paper, ink, mix, minDeltaE = 10 }) -> (hex: string) => string` — `mixHex(hex, paper, mix)`; then, while ΔE00 to `paper` < `minDeltaE`, mix 0.1 more toward `ink` (at most 6 steps). This is how the Habsburg cream gets darker and more golden on cream papers.
  - `paintAreas(collection, def) -> FeatureCollection` — returns `collection` itself when `def?.tone` is unset (today, globes without eras). Else a new collection whose area features have new property objects `{ ...p, fc, fb, fo }` (`fc` = `def.tone(identity.colour)`, `fb` = `mixHex(fc, def.palette.ink, 0.3)` for border bands, `fo` = `def.areaOpacity(fc)`; the def property is `areaOpacity`, because `fillOpacity` is the builder's paint value), and no `fc`/`fb`/`fo` on peoples. Cached in a `WeakMap<collection, Map<eraId, result>>`; never changes the input.
- `main.js`: in `syncBorders`, `setData(id === 'areas' ? paintAreas(data[i], ERA_DEFS[shownEra]) : data[i])` (`shownEra` may be null on other globes: `ERA_DEFS[null]` is undefined → collection unchanged).

- [ ] **Step 1: Write the failing tests:**

```js
it('gives the Habsburg lands cream', () => {
  expect(identityOf({ name: 'Habsburg Monarchy', ruler: 'Habsburg Monarchy' }).colour).toBe('#e6d29a');
});
it('keeps one colour per lineage across eras', () => {
  // Kingdom of France, France, French Republic... (all NAME_LINEAGE/RULER_LINEAGE keys of 'france')
  const same = (lin) => new Set(Object.entries({ ...NAME_LINEAGE, ...RULER_LINEAGE }).filter(([, l]) => l === lin).map(([n]) => identityOf({ name: n, ruler: n }).colour));
  expect(same('france').size).toBe(1);
  expect([...same('france')][0]).toBe(countryOf('France').colour);
});
it('takes modern colours from COUNTRIES, never a copy', () => {
  for (const [id, l] of Object.entries(LINEAGES)) expect(Boolean(l.colour) !== Boolean(l.modern), id).toBe(true);
});
it('names only lineages that exist and border names that exist', () => { /* every value in *_LINEAGE is a LINEAGES key; every key is in names-all.json (name or ruler role) */ });
it('famous colours win', () => {
  expect(identityOf({ name: 'Ottoman Empire', ruler: 'Ottoman Empire' }).lineage).toBe('ottoman'); // green
  // Spanish colony through the ruler: 'Cuba (Spain)' with ruler 'Spanish Habsburg' -> Spain's colour
  expect(identityOf({ name: 'Cuba (Spain)', ruler: 'Spanish Habsburg' }).colour).toBe(countryOf('Kingdom of Spain').colour);
});
it('paintAreas tones per era, leaves peoples bare, and never changes the cached file', () => {
  const file = { type: 'FeatureCollection', features: [area('Habsburg Monarchy'), area('Khoisan')] };
  const before = JSON.stringify(file);
  const a = paintAreas(file, STUB_A), b = paintAreas(file, STUB_B);
  expect(JSON.stringify(file)).toBe(before);
  expect(a.features[0].properties.fc).not.toBe(b.features[0].properties.fc);
  expect(a.features[1].properties.fc).toBeUndefined();
  expect(paintAreas(file, STUB_A)).toBe(a); // cached
  expect(paintAreas(file, ERA_DEFS.today)).toBe(file);
});
it('keeps every toned lineage colour at least ΔE00 10 from the paper of each older era', () => {
  for (const def of OLDER_DEFS) for (const [id] of Object.entries(LINEAGES)) {
    expect(deltaE2000(def.tone(lineageColour(id)), def.palette.land), `${def.id} ${id}`).toBeGreaterThanOrEqual(10);
  }
});
```

(The last test uses the real era defs once Tasks 6–7 add `tone`; in this task, mark it `it.todo` and turn it on in Task 7. `lineageColour(id)` is exported for the test.)
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Write the table: about 200–300 lineages, one-line `// why:` reason each, as in `countries.js`. Cover at least: Rome (Roman Republic/Empire/Western/Eastern — Byzantine purple), Persia lineages (Achaemenid, Parthian, Sasanian, Safavid…), Egypt, Carthage, Macedon/Seleucid/Ptolemaic, Chinese dynasties (one China lineage, imperial yellow), Japan, Korea, Mughal, Maratha, Delhi Sultanate, the Caliphates, Ottoman (green), Mongol and successor khanates, Holy Roman Empire, France (blue, `modern: 'France'`), England/Great Britain (red, `modern: 'United Kingdom'`), Spain/Castile (gold, `modern: 'Kingdom of Spain'`), Spanish Habsburg (→ Spain), Austrian Habsburg (cream `#e6d29a`), Portugal, Netherlands (orange), Sweden, Denmark-Norway, Poland-Lithuania, Russia/Muscovy (`modern: 'Russian Federation'`), Prussia/Germany (grey), Venice, Papal States, Aztec, Inca, Maya states, Mali, Songhai, Ethiopia, USA, Brazil, the Commonwealth/colonial empires. Use the real spellings from `names-all.json` (role `name` or `ruler`). Then rerun `repair.mjs`; fix identity-vs-identity neighbour failures by moving the less famous colour (comment says so), or by `ACCEPTED_CLOSE` with a reason.
- [ ] **Step 4:** Implement `mixHex`, `eraTone`, `paintAreas`, `lineageColour`; wire `main.js`.
- [ ] **Step 5:** `npm test` — all pass. `npx playwright test test/e2e/era.spec.js` — all pass (no era has `tone` yet, so nothing shows different).
- [ ] **Step 6:** Commit `Plan I task 5: identity table, era tone, paintAreas`.

---

### Task 6: Blaeu and Imperial as strategy maps

**Files:**
- Modify: `web/src/era-styles/blaeu.js`, `web/src/era-styles/imperial.js`
- Test: `web/test/unit/era-styles.test.js`

**Interfaces:**
- Consumes: `terrainArchive`, `terrainSources`, `terrainRaster`, `hillshade` (Task 1); `seaCover`, `fillFilter` (Task 2); `eraTone` (Task 5).
- Each of the two defs gets: `archive: terrainArchive`; `extraSources` with `...terrainSources(ctx)`; `landLayers: (ctx) => terrainRaster(ctx, <era paint>)`; `fillColour: ['get', 'fc']`, `fillOpacity: ['get', 'fo']`, `fillFilter: ['all', ['==', ['get', 'k'], 'area'], ['has', 'fc']]`; `tone: eraTone({ paper, ink, mix })`; `areaOpacity: (fc) => number` (read by `paintAreas`); `seaCover: true`; `hillshade(...)` in `extraLayers`; `palette.fills: null` for Imperial.
- Coast and sea decoration layers that were `above: 'sea'` move to `above: 'sea-cover'` (Blaeu: rhumbs, coast wash, ripple, coast; Imperial: water lines, coast, cables). The Imperial graticule goes `above: 'sea-cover'` too, so it shows over the sea.
- The Blaeu wash and the Imperial border band use `['get', 'fb']` and filter `['all', ['==', ['get', 'k'], 'area'], ['has', 'fc']]`.
- Start values (judge by screenshot, then keep or change and say so in the report):
  - Blaeu: raster paint from the spike (`raster-saturation -0.65, raster-contrast 0.35, raster-brightness-min 0.2, raster-opacity 0.85`), fading to 0 between zoom 6 and 7; hillshade minzoom 2, exaggeration 0.35 → 0.5 (zoom 2 → 5), spike colours; tone mix 0.15; `areaOpacity` 0.45 (0.6 for colours with all channels ≥ 200); wash opacity 0.75.
  - Imperial: cooler engraved tone (`raster-saturation -0.75, raster-contrast 0.25, raster-brightness-min 0.25, raster-hue-rotate` toward blue-grey only if it reads better); tone mix 0.3 (pastel atlas tints); `areaOpacity` 0.5; band opacity 0.7.

- [ ] **Step 1: Write the failing tests** (a `describe('older eras as strategy maps')` that runs over a list `STRATEGY = ['blaeu', 'imperial']`, extended in Task 7):

```js
for (const id of STRATEGY) {
  it(`${id}: terrain raster, relief, fills from paintAreas, sea over them, decoration over the sea`, () => {
    const s = buildEraStyle(ERA_DEFS[id], CTX);
    const ids = s.layers.map((l) => l.id);
    expect(s.sources.ne2.url).toBe(`pmtiles://${CTX.dataBase}terrain/ne2.pmtiles`);
    expect(s.sources.relief.tiles).toEqual([RELIEF_TILES]);
    expect(ids.indexOf('background')).toBeLessThan(ids.indexOf('terrain'));
    expect(ids.indexOf('terrain')).toBeLessThan(ids.indexOf('sea'));
    expect(ids.indexOf('fills')).toBeLessThan(ids.indexOf('hillshade'));
    expect(ids.indexOf('borders-end')).toBeLessThan(ids.indexOf('sea-cover'));
    const fills = s.layers.find((l) => l.id === 'fills');
    expect(fills.paint['fill-color']).toEqual(['get', 'fc']);
    expect(fills.filter).toEqual(['all', ['==', ['get', 'k'], 'area'], ['has', 'fc']]);
    for (const l of s.layers.filter((x) => x['source-layer'] === 'water' && x.id !== 'sea' && x.id !== 'sea-cover')) {
      expect(ids.indexOf(l.id), l.id).toBeGreaterThan(ids.indexOf('sea-cover'));
    }
    expect(eraArchiveFor(ERAS_YEAR[id], CTX)).toBe(`${CTX.dataBase}terrain/ne2.pmtiles`);
    expect(buildEraStyle(ERA_DEFS[id], { ...CTX, archiveFailed: true }).sources.ne2).toBeUndefined();
  });
}
```

`ERAS_YEAR = { ptolemaic: 100, mappa: 1200, blaeu: 1650, imperial: 1880, pictorial: 1938 }` (a year in each era). Update the old tests that this task makes false: "no other era names an archive" (now: only Ptolemaic, Mappa, Pictorial name none — until Task 7 makes it "every era names the terrain archive"), and `eraHasAreas` expectations.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement both eras.
- [ ] **Step 4:** `npm test` and `npx playwright test` — all pass (update `era.spec.js` only where it asserts the old Blaeu/Imperial structure; say which in the report).
- [ ] **Step 5: Screenshots.** With the full data (`VITE_DATA_BASE=./data/`), take screenshots of Blaeu 1650 and Imperial 1880: Europe z3 and z5, Mediterranean z4, East Asia z3, the Americas z3 (Playwright script in the scratchpad, as in Plan H). Check by eye against the spike screenshots (`scratchpad\spike\europe-z3.png`, `europe-z5.png`): no fill over the sea, peoples bare, the Habsburg lands cream, France blue, the Ottomans green, the era decoration (rhumbs, cartouche, drawings, railways, water lines) still visible. Put the paths in the report.
- [ ] **Step 6:** Commit `Plan I task 6: Blaeu and Imperial as strategy maps`.

---

### Task 7: Ptolemaic, Mappa mundi and Pictorial as strategy maps

**Files:**
- Modify: `web/src/era-styles/ptolemaic.js`, `web/src/era-styles/mappa.js`, `web/src/era-styles/pictorial.js`
- Test: `web/test/unit/era-styles.test.js`, `web/test/unit/identity.test.js` (turn on the paper-contrast test), `web/test/e2e/era.spec.js`

**Interfaces:** as Task 6 (same def properties). `STRATEGY` in the test becomes all five older eras.
- Start values:
  - Ptolemaic: warm papyrus terrain (`raster-saturation -0.7, raster-contrast 0.2, raster-brightness-min 0.3`, opacity 0.7), tone mix 0.3, `areaOpacity` 0.35; graticule `above: 'sea-cover'`.
  - Mappa mundi: vellum terrain (`raster-saturation -0.55, raster-contrast 0.25, raster-brightness-min 0.25`, opacity 0.75), tone mix 0.2, `areaOpacity` 0.4; the gold border and red rule stay above the fills.
  - Pictorial: flat poster tints: terrain toned light (`raster-saturation -0.5, raster-brightness-min 0.35`, opacity 0.6), tone mix 0, `areaOpacity` 0.6; `palette.fills: null`.
- Claude's call in the spec: Ptolemaic and Mappa mundi use the same painted terrain, not hill symbols.

- [ ] **Step 1:** Extend `STRATEGY`; replace the old "no other era names an archive" test with "every era names the terrain archive"; `eraHasAreas` is true for every era; turn on the paper-contrast test of Task 5.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement the three eras.
- [ ] **Step 4:** Update `era.spec.js` test "an era with fills requests an areas file; an era without area layers does not": Mappa now loads an areas file; rename to "every era requests an areas file" and assert it for Imperial, Blaeu and Mappa.
- [ ] **Step 5:** `npm test`, `npx playwright test` — all pass.
- [ ] **Step 6: Screenshots** as in Task 6 for Ptolemaic 117 (Mediterranean z4, Middle East z4), Mappa 1200 (Europe z3, Middle East z4), Pictorial 1938 (Europe z3, Americas z3). Same checks; also the Pictorial ribbons, and that the Habsburg cream of 1500/1700 and Austria-Hungary 1900 read as colour, not paper.
- [ ] **Step 7:** Commit `Plan I task 7: Ptolemaic, Mappa mundi and Pictorial as strategy maps`.

---

### Task 8: Dynamic coasts (old water)

**Files:**
- Create: `web/scripts/coasts/old-water.geojson` (hand-made source, committed), `web/scripts/coasts/build.mjs`, `web/scripts/coasts/README.md` (sources, dates, how to add an area)
- Create: `web/src/era-styles/old-water.json` (built, committed)
- Modify: `web/src/era-styles/build.js` (old water in the `seaCover` hook), `web/src/main.js` (year global state at style change), `web/index.html` (About)
- Test: `web/test/unit/old-water.test.js`, `web/test/unit/era-styles.test.js`

**Interfaces:**
- Source feature properties: `{ id: string, name: string, from: number | null, to: number, source: string }` — the area is water for years `from <= year < to` (`from` null = from the start of the map). Years are astronomical (1 BCE = 0, as `MIN_YEAR`).
- `build.mjs`: reads the source and the Natural Earth inputs (Aral Sea 1960 shore from `ne_10m_lakes_historic`, download URL and checksum in the README; cache in `../histmap-coasts-cache`, outside the repo), rounds to 3 decimals, simplifies to ≤ 0.01° where the shape is large, writes `old-water.json`. Target size < 80 KB.
- In `build.js`, when `def.seaCover`: source `'old-water': { type: 'geojson', data: OLD_WATER_URL }` (`import OLD_WATER_URL from './old-water.json?url'`); layer `old-water` (fill, same paint as `sea`, filter `OLD_WATER_NOW`) just below `sea-cover`; layer `old-water-coast` (line, `palette.coast`, width 0.8, same filter) just above `sea-cover`.
- `OLD_WATER_NOW = ['all', ['<=', ['coalesce', ['get', 'from'], -1000000], YEAR], ['<', YEAR, ['get', 'to']]]` with `YEAR = ['to-number', ['global-state', 'year'], 0]` (export it from `build.js`; Imperial's `YEAR` imports it).
- `main.js`: `styleChanged` sets `map.setGlobalStateProperty('year', state.to)` for any era style (before the first frame), not only `syncDrawings`.
- First set (20–40 areas), each with `source`:
  - Netherlands: Wieringermeer (water until 1930), Noordoostpolder (1942), Oostelijk Flevoland (1957), Zuidelijk Flevoland (1968).
  - Aral Sea: the 1960 shore minus today's water, water until 1990 (one stage) — Natural Earth historic lakes.
  - Persian Gulf head near Ur and Eridu: water until −1999 (one stage; a second, smaller stage until 500 if the shapes allow).
  - Miletus (Latmian Gulf): water until 500; Ephesus bay: until 300.
  - Ravenna / Po delta strip: until 500.
  - Thermopylae strait strip: until −199.
  - Land reclamation: Singapore (until 1965), Tokyo Bay fills (until 1950), Hong Kong harbour fills (until 1950), Dubai Palm Jumeirah and The World are after 2000, so they are not in the set (the today era does not change).
  - Optional (only if the shapes are good): the Wash and the Fens (until 1650), Haarlemmermeer as a lake (until 1852).
- Old land that is sea today (before the 1287 Zuiderzee flood) is left out of Plan I (spec: optional and rare).

- [ ] **Step 1: Write the failing tests** (`old-water.test.js`):

```js
it('has 20 to 40 dated areas, each with a name and a source, under 80 KB', () => { /* count, props, from < to, to <= 1999, file size */ });
it('is water only in its years (from inclusive, to exclusive)', () => {
  const at = (year, f) => evaluate(OLD_WATER_NOW, f.properties, { year }); // use @maplibre/maplibre-gl-style-spec createExpression with globalState
  const flevo = feature('zuidelijk-flevoland');
  expect(at(1967, flevo)).toBe(true);
  expect(at(1968, flevo)).toBe(false);
});
```

and in `era-styles.test.js`: every older era has `old-water` just below `sea-cover` and `old-water-coast` just above it; the today style has no `old-water` source (the guard of Task 1 covers this too).
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Draw the areas (hand shapes: few vertices, along today's coast on the land side), write `build.mjs`, build, wire `build.js` and `main.js`.
- [ ] **Step 4:** About text in `index.html`, beside the terrain line: "Old coasts (polders, the Aral Sea, silted bays): approximate, after Natural Earth (public domain) and old maps."
- [ ] **Step 5:** Add an e2e test in `era.spec.js`: open `#y=1600,1700` (Blaeu), check `map.getGlobalState?.().year` or the debug value is 1700 at `ready`, and that `map.querySourceFeatures('old-water')` is not empty after zoom 5 over 5.5 E 52.5 N (the source loads).
- [ ] **Step 6:** `npm test`, `npx playwright test` — all pass. Screenshots: Flevoland 1900 vs 1980 (z7), Aral 1950 vs 1999 (z5), Mesopotamia −2500 (z5). Check the fills stop at the old coast.
- [ ] **Step 7:** Commit `Plan I task 8: dynamic coasts (old water by year)`.

---

### Task 9: Quiet markers in all eras, failure paths, docs

**Files:**
- Modify: the five older era defs (`look`), `web/test/unit/era-styles.test.js`, `web/test/e2e/era.spec.js`, `web/README.md` (era section), `web/scripts/terrain/README.md` (the raster serves all eras)

**Interfaces:**
- Each older look gets `quiet: true, labelsBelow: 'city-labels'` (its colours stay). `main.js` already handles quiet looks for any era (states.json and languages.json); the province QIDs stay today-only.

- [ ] **Step 1:** Change the unit test "is quiet only in the today era" to "is quiet in every era", asserting `look.quiet === true` and `labelsBelow === 'city-labels'` for all six defs, and that each older look keeps its `stroke`, `label`, `halo`, `ring`.
- [ ] **Step 2:** Run — FAIL. Implement. Run — PASS.
- [ ] **Step 3: Failure paths (e2e)**, modelled on the today tests: for Blaeu (`#y=1600,1700`):
  - "missing terrain raster in an older era: ready, no message, the era on its paper" (route `**/terrain/ne2.pmtiles` to 404; assert no `terrain` layer, no message, `ready`).
  - "relief host down in an older era: flat relief, no message" (route the relief host to abort; as the today test).
  - "a peoples area has no fill" — with the sample 1500 snapshot: `querySourceFeatures('borders-areas')` has features without `fc` for a people name in the sample (pick one that the sample has) and with `fc` for a state.
- [ ] **Step 4:** Docs: `web/README.md` era section (terrain, identity colours, peoples, old water, quiet markers in all eras; how to rebuild fixtures and repairs: `node scripts/colours/extract.mjs && node scripts/colours/repair.mjs`); `scripts/coasts/README.md` from Task 8 is linked.
- [ ] **Step 5:** `npm test`, `npx playwright test` — all pass.
- [ ] **Step 6:** Commit `Plan I task 9: quiet markers in all eras, failure paths, docs`.

---

### Task 10: Speed check and screenshots for the user

**Files:**
- Create: `scratchpad\perf\report-plan-i.md` (not in the repo)
- Modify (only if needed): the area loading path (pre-tiled areas) — see Step 3.

- [ ] **Step 1:** Prod build with the full data; run the scratchpad perf scripts (`scratchpad\perf\batch-g.sh` style: cold load, era change, drag) for each older era, localhost and NET20, CPU 1x and 4x, as in `report-plan-h.md`.
- [ ] **Step 2:** Compare with `report-plan-h.md` (today: era change ~200 ms localhost; NET20 cold ~1.5 s). Write `report-plan-i.md` with a table per era.
- [ ] **Step 3:** If an older era is more than 25 % over the today numbers, find the cause. `paintAreas` must cost < 5 ms per file (measure); the extra areas file is the likely cost. Pre-tiled areas are then in scope (spec 4): stop and write a ruling in the ledger with the numbers before you start that work, as it is a larger change.
- [ ] **Step 4:** Screenshot set for the user (one folder `scratchpad\plan-i\`): each older era at Europe z3, Mediterranean z4, Middle East z4, East Asia z3, Americas z3, plus the old-water pairs of Task 8.
- [ ] **Step 5:** Commit only code changes (if any) as `Plan I task 10: <what changed for speed>`; else no commit, and the ledger records the numbers.
