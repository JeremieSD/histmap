# Plan K speed results (pre-tiled borders)

The speed sections of the Plan K task reports, copied without change (spec
`docs/superpowers/specs/2026-10-23-pre-tiled-borders-design.md`, plan
`docs/superpowers/plans/2026-10-23-plan-k-pre-tiled-borders.md`). The final result and the decision of the
user (2026-10-23: accepted with the cells over the budget) are in the Result section of the plan.

Times are "content ready" in ms (from the click to the last source loaded), median of 3 runs, on the full data
set with `vite preview`. Bold is over the budget. Budget: era change 1x 208/221, CPU 4x 556/524, NET20 231/223
(first visit/revisit); year change 1600 -> 1650 at most 150 at 1x; drag at least 120 fps at 1x; NET20 cold
load at most 1500 ms. NET20 is 20 Mbit/s with 40 ms latency (Chrome network emulation).

The reports name the scratchpad scripts of that time. They are now in `web/scripts/perf/` (README there):
`era-h.mjs` is `era.mjs`, `smooth-i.mjs` is `drag.mjs`, `blank-k.mjs` and `blank-k6.mjs` are `blank.mjs`,
`load.mjs` is `load.mjs`, and `batch-k*.sh` is `npm run perf`. The probes (`probe-k*.mjs`, `critpath-k7.mjs`,
`critall-k7.mjs`, `shot-k8.mjs`) and the A/B scripts were one-off checks and are not kept.

## Task 5: the first full run on the archives

### Tiling: size and run time
528 archives, 1,400.6 MB (1,400,574,141 bytes; lines 279.2 MB, areas 1,121.4 MB). Budget 1.5 GB: met. Run time 707 s (about 12 min). Largest: `1492.areas.pmtiles` 8.0 MB, `1497.areas.pmtiles` 7.9 MB. `index.json` has `linesTiles`/`areasTiles` for all 264 years; `tiles.new/` is gone.

### Key numbers against the budget (ms, median of 3; era change = content ready, the same field as Plan I)

| | budget | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|---|
| era change 1x first/revisit | 208/221 | 154/137 | 169/118 | **211**/173 | **258**/192 | **215**/202 | 170/159 |
| (Plan I) | | 166/177 | 153/108 | 347/277 | 275/233 | 225/214 | 191/178 |
| era change CPU 4x first/revisit | 556/524 | 400/357 | **771**/368 | **754**/464 | **714/542** | **572**/483 | 478/406 |
| (Plan I) | | 445/419 | 725/273 | 1089/738 | 776/611 | 561/488 | 452/399 |
| era change NET20 first/revisit | 231/223 | **453/445** | **468/376** | **552/425** | **540/475** | **495/477** | **446/445** |
| (Plan I) | | 185/178 | 345/123 | 976/318 | 492/243 | 386/219 | 402/184 |
| cold load NET20 median (max of 3) | 1500 (Plan I max 1569) | 1377 (1392) | 1349 (1425) | 1345 (1406) | 1472 (1520) | 1418 (1441) | 1389 (1399) |
| cold load localhost | - | 791 | 936 | 980 | 1036 | 1008 | 989 |
| drag fps 1x / 4x | 120 at 1x | 144/135 | 144/138 | 144/142 | 144/138 | 144/133 | 144/134 |
| content after drag release 1x / 4x | - | 95/218 | 58/269 | 85/282 | 116/323 | 112/381 | 106/244 |

Era buttons: Ptolemaic = antiquity, Mappa = middle-ages, Blaeu = early-modern, Imperial = 19th, Pictorial = 20th.

Year change inside an era (Early modern 1600 -> 1650), budget 150: localhost **126** (Plan I 150), met; CPU 4x 349 (Plan I 361); NET20 372 (Plan I 379). Way back (1650 -> 1600): 112 / 259 / 230. Today range 2010 -> 2024: 98 (1x), 215 (4x), 188 (NET20).

Verdict: over the budget.
- Met: today at 1x and 4x; Ptolemaic and Pictorial at 1x; Pictorial at 4x; the in-era year change at 1x; drag; NET20 cold load (medians <= 1472, max 1520 < Plan I 1569).
- Over: every era change at NET20 (also into today: 453 against 185 in Plan I); the 1x first visit of Mappa (+3 ms), Blaeu (+50) and Imperial (+7); the 4x first visit of Ptolemaic, Mappa, Blaeu, Imperial and the 4x revisit of Blaeu.
- Better than Plan I: Mappa (347 -> 211 at 1x, 1089 -> 754 at 4x, 976 -> 552 at NET20 first), Blaeu at 1x/4x, the in-era range change.

### Style build cost (compose / setStyle, ms, median, first visit; Plan I in brackets)

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x compose | 2.7 (2.9) | 27.8 (26.3) | 1.4 (1.5) | 4.7 (3.8) | 3.1 (2.5) | 2.7 (2.3) |
| 1x setStyle | 12.9 (9.6) | 11.0 (8.1) | 7.6 (4.8) | 13.0 (6.2) | 15.2 (7.9) | 9.7 (6.7) |
| 4x compose | 13.4 (13.3) | 150.5 (144) | 8.9 (8.4) | 19.1 (19.0) | 14.3 (13.4) | 12.9 (11.8) |
| 4x setStyle | 63.4 (56.4) | 62.1 (41.6) | 52.8 (30.6) | 66.2 (35.5) | 71.3 (43.7) | 54.1 (28.2) |

The `match` expressions on `ic` (about 400 palette colours, three per era) do not change compose (cached per era def), but setStyle costs +3 to +7 ms at 1x and +20 to +31 ms at 4x in the older eras. Small against the totals; not the cause of the over-budget numbers. (Ptolemaic compose 150 ms at 4x is the era image rasterising on the first visit, as in Plan I.)

### Blank interval on a year change (blank-k.mjs)
Each animation frame counts the rendered features (`queryRenderedFeatures`) of the layers on `borders-end` and `borders-areas`; a frame with 0 after the change is blank. Times from the input (ms, median of 3; frames at 144 Hz).

| change | where | lines: blank from -> shown (blank ms / frames) | areas: blank from -> shown (blank ms / frames) |
|---|---|---|---|
| range 1600 -> 1650 (Early modern) | localhost | 60 -> 99 (42 / 6) | 55 -> 116 (61 / 9) |
| range 1600 -> 1650 | NET20 | 151 -> 256 (104 / 15) | 144 -> 342 (194 / 28) |
| era Early modern -> 19th c. | localhost | 37 -> 224 (188 / 24) | 21 -> 169 (148 / 17) |
| era Early modern -> 19th c. | NET20 | 36 -> 287 (251 / 33) | 22 -> 447 (426 / 57) |
| era 19th c. -> Middle Ages | localhost | 27 -> 170 (143 / 14) | 13 -> 166 (154 / 14) |
| era 19th c. -> Middle Ages | NET20 | 26 -> 355 (327 / 42) | 13 -> 408 (394 / 52) |

Yes, the user sees the borders blink. On a year change the lines and fills go away when the source is remade and come back when the new tiles have loaded: about 40-60 ms (6-9 frames) on localhost, 0.1-0.2 s on NET20 (areas longer than lines). On an era change the blank starts at the style diff (13-37 ms, before the remake at about 46 ms) and lasts 0.15-0.19 s on localhost and 0.25-0.43 s on NET20; there the whole style changes too, so it reads more as part of the switch. In Plan I `setData` kept the old borders on screen until the new ones were ready (no blank). A possible fix: add the new source under a second id and move the layers when its tiles have loaded (double buffer). Not started (gate).

### Profiled causes
1. NET20 (all eras, also today): a chain of 3-4 round trips per era change, and nothing comes from the cache (probe-k-net20.log: 17 border requests per change, 0 from the HTTP cache, also in the second cycle):
   1. header + root directory of each archive (16 kB range, about 75 ms);
   2. for the areas archive, the metadata (palette check, `getMetadata`) as a second request (+60 ms); only then is the source made (remake 140-190 ms after the click);
   3. the line tiles and the first leaf directory of the areas archive (about 140 ms; the areas archives have leaf directories, the lines archives do not);
   4. the area tiles after the leaf directory (about 100 ms).
   The border store keeps 8 open archives, but one era cycle uses about 17, so a revisit opens its archives again; and `vite preview` 206 responses are not reused by Chrome, so each change downloads 150-400 kB again. Plan I had the GeoJSON in its cache on a revisit (NET20 revisit 123-318).
2. Localhost first visits: the main thread is mostly idle (CPU profile of the Blaeu first visit: 88 ms program, 67 ms `getProgramParameter` = shader compile of the new era layers; Mappa: 120 ms program, 27 ms draw). The time is waiting: the archives open in about 22 ms and the source is made at about 45 ms, but the tile requests start only at about 104 ms (after the style-diff frame), the area tiles need the leaf-directory hop, and the worker decode and layout of the line and area tiles take about 100 ms (borders loaded 150-215 ms after the remake).
3. CPU 4x first visits: the same chain with a slower worker (borders loaded 230-480 ms after the remake), plus shader compile and, for Ptolemaic, the era images (compose 150 ms, long tasks 216 ms).

Options for the controller (none started): (a) double-buffered source swap (removes the blink); (b) bigger archive cache (>= 24) or keep the neighbour eras' archives open; (c) take `getMetadata` off the critical path (palette hash in `index.json`, or check it after the source is made); (d) tiler: no leaf directories in the areas archives (whole directory in the first 16 kB, or a larger first fetch); (e) prefetch the neighbour eras' archives and low-zoom tiles; (f) cache headers for the archives on the data host.

## Task 6: no-blink swap, range cache, prefetch of the next eras, low zooms in the root

### Step 5: full run, size, speed

Tiling: `npm run borders:tiles -- --out public/data`: 528 archives, **1,400.5 MB** (lines 279.2, areas 1,121.3),
**676 s**. Budget 1.5 GB: met. Sample re-tile: byte-identical (no leaves), so no diff.

Speed: `dist-k` rebuilt at cfcab83, `vite preview` on port 5311 (my PIDs 39248, then 19604, both stopped by
PID). `batch-k6.sh` (= batch-k.sh, label k6) ran 3 runs and gives medians. `blank-k6.mjs` is the Task 5
script, adapted: shown layers are those above the background with a `borders-end`/`borders-areas` source
prefix. I checked bc6faa5 again: the 1x era sequence (`TAG=b`) and the blank check gave the same picture
(Blaeu first 246, Imperial 215, 0 blank frames).

Key numbers against the budget (ms, median of 3; era change = content ready). [Task 5] and (Plan I) are in
brackets.

| | budget | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|---|
| era change 1x first/revisit | 208/221 | 152/140 [154/137] (166/177) | 176/108 [169/118] (153/108) | 201/181 [211/173] (347/277) | **267**/213 [258/192] (275/233) | **217**/204 [215/202] (225/214) | 164/160 [170/159] (191/178) |
| era change CPU 4x first/revisit | 556/524 | 431/315 [400/357] (445/419) | **789**/273 [771/368] (725/273) | **741**/297 [754/464] (1089/738) | **857/545** [714/542] (776/611) | **583**/451 [572/483] (561/488) | 431/314 [478/406] (452/399) |
| era change NET20 first/revisit | 231/223 | 174/140 [453/445] (185/178) | **361**/108 [468/376] (345/123) | **397**/170 [552/425] (976/318) | **472**/214 [540/475] (492/243) | **381**/205 [495/477] (386/219) | **285**/153 [446/445] (402/184) |
| cold load NET20 median (max of 3) | 1500 (Plan I max 1569) | 1374 (1389) | 1287 (1306) | 1344 (1345) | **1506** (1509) | 1419 (1457) | 1374 (1429) |
| cold load localhost | - | 796 | 964 | 963 | 1055 | 1036 | 937 |
| drag fps 1x / 4x | 120 at 1x | 144/135.5 | 144/141 | 144/142 | 144/137.5 | 144/133 | 144/133 |
| content after drag release 1x / 4x | - | 88/200 | 59/231 | 80/253 | 123/331 | 114/343 | 108/265 |

Year change inside an era (Early modern 1600 -> 1650), budget 150: 1x **123** [126] (150), met. CPU 4x 344
[349], NET20 262 [372]. Way back (1650 -> 1600): 112 / 244 / 116 [112 / 259 / 230]. Today range 2010 -> 2024:
89 (1x), 199 (4x), 88 (NET20) [98 / 215 / 188].

Verdict: **over the budget.**
- Met: every **revisit** at 1x and NET20 (NET20 revisits fell from 376-477 to 108-214, so the range cache
  works), today in all three modes (NET20 first 453 -> 174), Ptolemaic, Mappa and Pictorial first at 1x, the
  year change at 1x, drag, NET20 cold load max (1509 < 1569).
- Over: NET20 first visits of the five older eras (285-472); 1x first visits of Blaeu (+59) and Imperial (+9);
  4x first visits of Ptolemaic, Mappa, Blaeu and Imperial, and the 4x Blaeu revisit (545); the Blaeu NET20 cold
  load median, 1506 against 1500 (Task 5: 1472; probably noise, the max is 1509).

### Blank interval (blank-k6.mjs, median of 3)

| change | where | lines: blank ms / frames [Task 5] | areas: blank ms / frames [Task 5] | new end / areas tiles loaded at |
|---|---|---|---|---|
| range 1600 -> 1650 | localhost | **0 / 0** [42 / 6] | **0 / 0** [61 / 9] | 137 / 124 ms |
| range 1600 -> 1650 | NET20 | **0 / 0** [104 / 15] | **0 / 0** [194 / 28] | 269 / 294 ms |
| era Early modern -> 19th c. | localhost | **0 / 0** [188 / 24] | **0 / 0** [148 / 17] | 217 / 207 ms |
| era Early modern -> 19th c. | NET20 | **0 / 0** [251 / 33] | **0 / 0** [426 / 57] | 136 / 239 ms |
| era 19th c. -> Middle Ages | localhost | **0 / 0** [143 / 14] | **0 / 0** [154 / 14] | 218 / 185 ms |
| era 19th c. -> Middle Ages | NET20 | **0 / 0** [327 / 42] | **0 / 0** [394 / 52] | 327 / 186 ms |

bc6faa5 again: 0 / 0 everywhere. The borders and fills no longer blink. Only the country names fade out and
in at the swap.

### Profiled causes of what is still over

1. **NET20 first visits** (probe `scratchpad\perf\probe-k6-net20.log`, first Middle Ages visit after
   Antiquity):
   - The prefetch reads only the **end** snapshots of the next buttons, as the brief says. An era button
     range has a **start** snapshot too (Middle Ages 500-1499: start 500, end 1497). So `500.lines` still
     costs a header round trip (25-105 ms) and then its tiles (119-174 ms) on the critical path.
   - The prefetch is **not done** when the scripted sequence clicks the next button. It runs one request at a
     time (lines, then areas: 2 x (1 header + up to 21 tiles) at about 60 ms each, so 1.5-3 s). era-h clicks
     about 0.6-1 s after the content settles. In the probe, the 1497 lines were in, but the `1497.areas`
     header (25-105 ms) and its tiles (121-271 ms) were still fetched. Antiquity, the first click from today,
     is no neighbour of today, so nothing was prefetched for it.
   - With everything cached, the floor is the worker decode and layout (the NET20 revisits, 108-214 ms, equal
     the localhost revisits).
2. **1x first visits (Blaeu 267, Imperial 217):** the main thread is mostly waiting. `bWorker` (source set to
   tiles loaded) is 212 / 170 ms for the first visit and 195 / 184 ms for the revisit. So most of it is the
   worker decode and layout of the Blaeu and Imperial area tiles at the view zoom, plus the first-visit
   archive open and tiles from localhost (+20-55 ms). The Task 5 profile also found the shader compile of the
   new era layers. The parked layers are drawn below the background while they load, which costs some GPU
   work. I did not profile it (gate).
3. **CPU 4x first visits:** the same chain with a 4x slower worker (`bWorker` 250-490 ms), plus compose
   (Ptolemaic images 152 ms) and setStyle (51-84 ms). Blaeu first is worse than in Task 5 (857 against 714).
   Likely contributors, not profiled: the idle prefetch's main-thread work (pmtiles `getZxy` decompress) can
   overlap the next click in the scripted sequence; during the swap wait the kept old layers and the parked
   new layers both render; and the 4x setStyle is a little longer (the bigger diff with the kept layers).

Options for the controller (none started): prefetch the start snapshots of the neighbour buttons too, and
the areas before the lines; prefetch with 2-3 requests in flight; skip prefetch decompress (store raw ranges
only: `archive.getZxy` decompresses, a ranged read of the directory entry would not); put the parked layers
at minzoom-safe positions to cut GPU work; tile less detail at zoom 4+ for the areas (not allowed by the
"no extra simplification" rule).

### Fix round 1 of Task 6 (prefetch starts after the swap)

NET20 era change after the fix: dist-k rebuilt at 2532ee2, `NET=20 TAG=fix1 node era-h.mjs ... k6 3`,
median of 3, content ready in ms (results `perf\results\era-h-k6-fix1-net20.json`; preview PID 42088,
stopped). Budget 231 first / 223 revisit.

| era | first: before / after fix | revisit: before / after fix |
|---|---|---|
| today | 174 / 178 | 140 / 137 |
| Ptolemaic | 361 / 348 | 108 / 110 |
| Mappa | 397 / 408 | 170 / 185 |
| Blaeu | 472 / 424 | 214 / 205 |
| Imperial | 381 / 363 | 205 / 206 |
| Pictorial | 285 / 287 | 153 / 164 |

All revisits and today still meet the budget. The NET20 first visits of the older eras are still over, for
the causes in the main report: the prefetch takes only the end snapshots and is not done before the next
scripted click. In this sequence the map was idle after the swap anyway, so the fix changes little here. It
matters when the headers are slow.

## Task 7: prefetch of both snapshots and of the tiles of the view

### Speed (dist-k at d4058ba, vite preview port 5311, my PID 42128, stopped)

The machine was slower in this session than in Task 6. The cold loads, which the prefetch does not touch (it
starts after the swap and idle), are 8-15% slower on localhost than the Task 6 numbers. So I also ran an A/B
in one session: the Task 6 code (2532ee2, `git archive` into the scratchpad, `dist-k6base`, port 5312, PID
42968, stopped) against Task 7, interleaved.

#### Normal sequence (batch-k7.sh = batch-k6.sh, label k7; median of 3; content ready, ms)

Budget: 1x 208/221, CPU 4x 556/524, NET20 231/223 (first/revisit). [Task 6, NET20 from fix round 1]

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first | 182 [152] | 206 [176] | **238** [201] | **263** [267] | **229** [217] | 183 [164] |
| 1x revisit | 149 [140] | 121 [108] | 194 [181] | 217 [213] | **229** [204] | 187 [160] |
| 4x first | 385 [431] | **890** [789] | **800** [741] | **712** [857] | **575** [583] | 457 [431] |
| 4x revisit | 328 [315] | 304 [273] | 370 [297] | 512 [545] | 479 [451] | 349 [314] |
| NET20 first | 161 [178] | **293** [348] | **313** [408] | **285** [424] | 223 [363] | 186 [287] |
| NET20 revisit | 165 [137] | 115 [110] | 189 [185] | 223 [205] | 205 [206] | 174 [164] |

Same-session A/B, content ready (ms), median of 3, two 1x rounds:

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first, Task 6 / Task 7, round 1 | 169 / 150 | 196 / 173 | 247 / 188 | 269 / 247 | 230 / 202 | 174 / 164 |
| 1x first, Task 6 / Task 7, round 2 | 147 / 149 | 173 / 167 | 191 / 192 | 260 / 249 | 219 / 209 | 175 / 177 |
| 1x revisit, round 1 | 159 / 141 | 111 / 103 | 195 / 164 | 210 / 197 | 218 / 203 | 167 / 150 |
| NET20 first | 170 / 165 | 372 / 310 | 394 / 303 | 444 / 273 | 376 / 225 | 289 / 190 |
| NET20 revisit | 138 / 146 | 110 / 119 | 203 / 189 | 194 / 217 | 201 / 218 | 152 / 170 |

In the same session, Task 7 is equal to or faster than Task 6 at 1x. The border fetch on first visits went
from 380-660 ms to 3-54 ms (only Antiquity: 287). NET20 first visits fell by 60-170 ms. In the A/B round, 1x
first meets 208 everywhere except Blaeu (247-249). The higher values in the batch table are mostly the slower
machine state (the cold loads show the same shift).

Other budget items (batch, median):
- Year change 1600 -> 1650: 1x **132** (budget 150, met) [123]; 4x 368 [344]; NET20 280 [262].
  Way back 120 / 251 / 123.
- Today range 2010 -> 2024: 100 / 207 / 91 [89 / 199 / 88].
- Drag fps at 1x: 144 in all eras (budget 120, met). 4x: 118-131 [133-142].
- NET20 cold load, median (runs): today 1436, Ptolemaic 1301, Mappa 1386, **Blaeu 1568 (1568, 1572)**,
  Imperial 1499, Pictorial 1382. Budget 1500 and Plan I max 1569: Blaeu is over (Task 6: 1506 / 1509). The
  prefetch does not run before this point, so the code path is the same as Task 6. Localhost cold loads moved
  in the same way: today 796 -> 908, Blaeu 1055 -> 1197.

#### 3 s pause before each click (PAUSE=3000, same scripts; median of 3; content ready, ms)

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first / revisit | 171 / 156 | 212 / 124 | 270 / 218 | 296 / 223 | 264 / 221 | 217 / 200 |
| 4x first / revisit | 389 / 382 | 1033 / 302 | 881 / 391 | 776 / 550 | 575 / 477 | 513 / 407 |
| NET20 first / revisit | 205 / 188 | 356 / 162 | 373 / 244 | 545 / 270 | 314 / 262 | 260 / 222 |

The pause table is slower than the normal sequence, also in the **revisits**, which make no request. Run 3 of
the NET20 pause set was slow in every cell (e.g. revisit Imperial 211 / 262 / 414). So the pause changes the
machine state (an idle Chromium/CPU before the click), not the network path. A direct check
(`critpath-k7.mjs`, NET20, 3 s and 0.7 s pause) found **no border request between the click and the swap**
for Middle Ages, Early modern, 19th c., 20th c. and Today. Only Antiquity, the first click from today, loads
its tiles (8 requests), because it is not a neighbour of today and gets only its 16 KB entries.

#### Blank check (blank-k6.mjs, median of 3)

0 blank frames / 0 ms for lines and areas in all changes (range 1600 -> 1650, era Early modern -> 19th c.,
19th c. -> Middle Ages), on localhost and NET20. The no-blink swap is unchanged.

### Verdict: still over the budget

Met: every revisit at NET20 except Blaeu, which is equal to its budget (223); today in all modes; NET20 first
for Imperial (223), Pictorial and today; year change at 1x; drag; 4x first of today and Pictorial and all 4x
revisits; 1x first everywhere except Mappa, Blaeu and Imperial in the batch (in the A/B only Blaeu). The 4x
first of Blaeu went down (857 -> 712) but is still over.
Over: NET20 first Ptolemaic 293, Mappa 313, Blaeu 285 (budget 231); 1x first Mappa 238 / Blaeu 263 / Imperial
229 and 1x revisit Imperial 229 in the batch (the slow session state; in the A/B only Blaeu first 247-249);
4x first Ptolemaic, Mappa, Blaeu and Imperial; Blaeu NET20 cold load 1568 (session shift; code path unchanged).

### Causes of what is still over

1. **NET20 first visits: no border tiles on the critical path any more** (except Antiquity), but other first-
   visit downloads are there. Requests between the click and the swap (`critall-k7.mjs`, NET20):
   - Mappa: the UnifrakturMaguntia woff2 and 6 glyph PBFs (`fonts/UnifrakturMaguntia Regular/*.pbf`), plus
     `old-water.json`.
   - Blaeu: 5 Cormorant Garamond glyph PBFs plus `old-water.json`.
   - Antiquity: its 8 border tile ranges (not a neighbour of today), the Cinzel woff2 and `old-water.json`.
   - Pictorial: the Oswald woff2 and 1 glyph PBF.
   Each costs 40 ms latency + transfer at 20 Mbps. Glyph and font prefetch is outside this task (the styles must
   not change). `old-water.json` is requested again on every era change (also 19th c.). It may not be cached by
   `vite preview`. I did not check this.
2. **Worker decode and layout** of the new era's tiles (bWorker 180-250 ms at 1x on the first visits of Mappa,
   Blaeu and Imperial; the revisits are almost the same). That is the floor for these three eras at 1x. At 4x
   it is 440-780 ms, plus compose and setStyle. A prefetch cannot remove this.
3. **Antiquity from today**: it gets only the entry, as specified (not a neighbour).

## Task 8: fonts, glyphs and old water off the critical path

### Critical path probe (NET20, `scratchpad/perf/probe-k8.mjs`: glyph, woff2 and old-water requests between the click and the swap)

| | ed51f7c (Task 7) | Task 8 |
|---|---|---|
| Antiquity (from today, not a neighbour) | old-water, Cinzel woff2, 1 PBF (+ 8 tile ranges) | Cinzel woff2, 1 PBF (+ tiles) |
| Middle Ages | old-water, Unifraktur woff2, 6 PBFs + 5 missing ranges | **none** |
| Early modern | old-water, 5 PBFs | **none** |
| 19th c. | old-water | **none** |
| 20th c. | old-water, Oswald woff2, 1 PBF | **none** |
| Today | none | none |

### Speed (dist-k at a25dddb, vite preview port 5311; Task 7 base ed51f7c as `dist-k7base` from `git archive`, port 5313; both stopped)

Budget: 1x 208/221, CPU 4x 556/524, NET20 231/223 (first/revisit). Content ready, ms, median of 3.

#### Normal sequence (batch-k8.sh = batch-k7.sh) — Task 8 [Task 7 batch]

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first | 142 [182] | 182 [206] | **243** [238] | **244** [263] | **221** [229] | 168 [183] |
| 1x revisit | 140 [149] | 109 [121] | 191 [194] | 205 [217] | 201 [229] | 163 [187] |
| 4x first | 333 [385] | **788** [890] | **557** [800] | **601** [712] | 511 [575] | 363 [457] |
| 4x revisit | 293 [328] | 303 [304] | 326 [370] | 441 [512] | 410 [479] | 336 [349] |
| NET20 first | 148 [161] | **287** [293] | 227 [313] | **256** [285] | 219 [223] | 172 [186] |
| NET20 revisit | 136 [165] | 110 [115] | 184 [189] | 204 [223] | 198 [205] | 163 [174] |

#### Same-session A/B, ed51f7c / Task 8 (interleaved, median of 3)

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first r1 | 154 / 153 | 204 / 192 | 249 / 229 | 251 / 251 | 217 / 220 | 171 / 169 |
| 1x first r2 | 141 / 154 | 189 / 175 | 226 / 231 | 241 / 253 | 206 / 216 | 168 / 174 |
| 1x revisit r1 | 140 / 144 | 107 / 109 | 182 / 195 | 236 / 208 | 214 / 206 | 163 / 166 |
| 1x revisit r2 | 140 / 137 | 108 / 108 | 186 / 186 | 198 / 200 | 202 / 194 | 164 / 157 |
| NET20 first r1 | 146 / 161 | 292 / 301 | **297 / 239** | 271 / 276 | 209 / 238 | 184 / 188 |
| NET20 first r2 | 156 / 148 | 297 / 288 | **300 / 220** | 268 / 257 | 224 / 220 | 188 / 171 |
| NET20 revisit r1 | 143 / 148 | 108 / 116 | 187 / 189 | 213 / 215 | 203 / 219 | 169 / 167 |
| NET20 revisit r2 | 142 / 145 | 114 / 112 | 186 / 191 | 221 / 205 | 197 / 203 | 160 / 162 |
| 4x first | 355 / 364 | 890 / 868 | **800 / 628** | 741 / 642 | 528 / 545 | 463 / 393 |
| 4x revisit | 333 / 345 | 298 / 323 | 344 / 364 | 495 / 492 | 449 / 437 | 351 / 368 |

The machine state is close to the one in Task 7: the ed51f7c NET20 numbers here (292/297/270) are close to
the Task 7 batch numbers (293/313/285). The clear gain is Mappa's NET20 first visit (about -70 ms, 220-239,
within the budget) and its 4x first visit (-170 ms). Blaeu NET20 changes by only -10 ms in one round: it now
makes no request on the critical path, and its time is the worker floor (below). At 1x the two builds are
equal within the noise, as expected (on localhost the downloads were already short).

#### 3 s pause before each click (pause-k8.sh; median of 3)

| | today | Ptolemaic | Mappa | Blaeu | Imperial | Pictorial |
|---|---|---|---|---|---|---|
| 1x first / revisit | 153 / 150 | 202 / 107 | 227 / 186 | 242 / 202 | 214 / 196 | 167 / 159 |
| 4x first / revisit | 313 / 294 | 819 / 277 | 627 / 327 | 580 / 451 | 468 / 398 | 343 / 305 |
| NET20 first / revisit | 149 / 141 | 298 / 106 | 237 / 193 | 246 / 200 | 218 / 195 | 177 / 156 |

(Task 7 pause NET20 first: 205 / 356 / 373 / 545 / 314 / 260.)

#### Other budget items (batch)

- Year change 1600 -> 1650: 1x **120** (budget 150, met) [132]; 4x 314 [368]; NET20 263 [280].
- Drag fps at 1x: 144 in all eras (budget 120, met). 4x: 128-142 [118-131].
- NET20 cold load, median: today 1410, Ptolemaic 1284, Mappa 1387, **Blaeu 1518** (1464, 1548, 1518),
  Imperial 1459, Pictorial 1390 [1436, 1301, 1386, 1568, 1499, 1382]. Blaeu is over 1500 but below the Plan I
  max of 1569. On the cold load, the only change is that the glyphs go through the cache protocol.
- Localhost cold load: today 863, Ptolemaic 1055, Mappa 1033, Blaeu 1110, Imperial 1052, Pictorial 1032.

#### Blank check (blank-k6.mjs, median of 3)

0 blank frames / 0 ms for lines and areas in all 3 changes (range 1600 -> 1650, era Early modern -> 19th c.,
19th c. -> Middle Ages), on localhost and NET20 (12 of 12 cells).

#### Look

`scratchpad/perf/shot-k8.mjs` takes page screenshots of the same view from ed51f7c and Task 8 and compares the
pixels. Mappa `#y=500,1499` (default view, with the Cherokee/Deseret names that are drawn locally): 0 pixels
differ in 2 runs. Mappa `#lat=30&lon=20&z=2&y=500,1300`: 5 in one run, 0 in the next. Blaeu over the
Zuiderzee (old water) `#lat=52.5&lon=5.5&z=5&y=1500,1700`: 0 pixels. A Task 8 vs Task 8 run also differed by
421 pixels once (label fade timing), so the one 5-pixel difference is noise.

### Verdict: still over the budget in some cells

- Met: NET20 first for Mappa (227), Imperial (219), Pictorial and today; all NET20 revisits; all revisits at 1x
  and 4x; the year change; drag; 4x first for today, Pictorial and Imperial (511); 1x first for today,
  Ptolemaic and Pictorial.
- Over: NET20 first Ptolemaic 287 and Blaeu 256 (budget 231). 1x first Mappa 229-243, Blaeu 241-253 and
  Imperial 216-221 (budget 208). 4x first Ptolemaic 788, Mappa 557 (the A/B gave 628) and Blaeu 580-642
  (budget 556). Blaeu NET20 cold load 1518 (budget 1500; the Plan I max of 1569 is not exceeded).

### Causes of what is still over

1. **Worker decode and layout of the new era's tiles** (`bWorker` in the runs): Mappa 217-232, Blaeu 232-256,
   Imperial 192-212 at 1x and at NET20, and 600-700 at 4x. The revisits, which make no request, are almost
   the same (Blaeu revisit 200-208). This is the floor for these eras now. No request is left on the
   critical path of a neighbour click (probe above), so a further prefetch cannot remove it. To go lower,
   the tiles must be lighter to lay out (for example fewer label features or smaller tiles at low zoom),
   which is outside this task.
2. **Ptolemaic (Antiquity) from today**: it is not a neighbour of today, so it gets only its 16 KB entries.
   Its 8 border tile ranges, the Cinzel woff2 and 1 Cinzel PBF are on the critical path (`bFetch` ~745 ms at
   NET20). A fix would be to also queue the view tiles and style files of non-neighbour buttons in phase 2.
   That costs about 1 MB more idle download per era, and the spec chose neighbours only.
3. Blaeu NET20 cold load 1518: this is the first load, before any prefetch. The code path is the same as in
   Task 7 apart from the glyph protocol (Task 7: 1568, Task 6: 1506). I see it as session variance.
