# Speed after Plan K: workers, tile buffer, prefetch of all eras (2026-10-25)

Three changes after Plan K, at the user's request ("make it even more optimised"):

1. **Workers.** MapLibre 6 parses all tiles on one worker (Safari: up to 3). The app now sets half the logical
   processors, 1 to 4 (`web/src/workers.js`): 4 on this 16-thread PC.
2. **Tile buffer.** The border tiles were cut with MapLibre's GeoJSON buffer of 128 px (2048 of 8192); 52-59 % of
   the vertices of a tile at zooms 1-4 lay in that buffer, outside the tile. Fills are cut at the tile edge and
   labels come from the tile of their point, so only lines need a buffer; the widest line on a border source
   reaches 7.5 px (`web/scripts/borders/README.md`). A first version used 16 px (measured in the matrix and the
   screenshots below). The review chose **32 px** (512): MapLibre shows loaded tiles up to three zooms deeper
   while it zooms out, and at 32 px the lines stay whole on tiles two zooms deeper (1/4 scale). Vertices of the
   z1-z4 tiles of 1650: 128 px 100 %, 64 px 68-69 %, 32 px 56 %, 16 px 51-52 %. The archives went from 1,400.5
   to 971.0 MB (16 px: 906.0).
3. **Prefetch of all eras.** After the next buttons, the idle prefetch now also loads the tiles of the view and
   the style files of every other era button (the nearest first, after the 16 KB entries of all, one button
   per idle time), and the drawings of every other era are rasterised in idle time (only the next eras with
   the data saver on or above pixel ratio 2). Before, a far era (Antiquity from Today) loaded them on the
   click. After the page shows, the prefetch loads about 1.2-1.4 MB: 0.6-1.0 MB of border tiles and 0.3-0.8 MB
   of glyphs (Today and Early modern at the globe view, Today at zoom 4 over Europe; 15 s after ready).

All on the full data set, `vite preview`, medians of 3 runs, content ready in ms (first visit / revisit).
Budget (spec `2026-10-23-pre-tiled-borders-design.md`): 1x 208/221, CPU 4x 556/524, NET20 231/223.

## A/B matrix of changes 1 and 2 (same session, 16 px buffer)

"base" is commit 4a1d739 (1 worker); "new" has 4 workers. "A" is the tile set with the 128 px buffer; "B" the
one with 16 px. The tile sets were swapped by folder names, the server restarted for each cell.

CPU 1x:

| era button | base/A | new/B | base/B | new/A |
|---|---|---|---|---|
| Antiquity (Ptolemaic) | 166 / 113 | 164 / 58 | 154 / 98 | 157 / 58 |
| Middle Ages (Mappa) | **210** / 181 | 143 / 84 | 163 / 151 | 130 / 96 |
| Early modern (Blaeu) | **250** / 209 | 167 / 92 | **210** / 150 | 176 / 99 |
| 19th c. (Imperial) | 208 / 191 | 124 / 88 | 168 / 162 | 141 / 108 |
| 20th c. (Pictorial) | 166 / 154 | 81 / 69 | 145 / 134 | 89 / 86 |
| Today | 148 / 142 | 71 / 66 | 117 / 113 | 82 / 77 |
| year change 1600 -> 1650 | 132 | 64 | 88 | 71 |

CPU 4x (Chrome's CPU throttling slows the main thread; the rest of the change is main-thread work, so the
workers and the buffer change little here):

| era button | new/B | base/A | new/A |
|---|---|---|---|
| Antiquity (Ptolemaic) | **777** / 272 | **727** / 259 | **778** / 277 |
| Middle Ages (Mappa) | 550 / 305 | **578** / 310 | **573** / 308 |
| Early modern (Blaeu) | **572** / 427 | **575** / 435 | **599** / 445 |
| 19th c. (Imperial) | 462 / 390 | 469 / 401 | 468 / 386 |
| 20th c. (Pictorial) | 344 / 309 | 342 / 317 | 363 / 308 |
| Today | 307 / 292 | 313 / 292 | 309 / 271 |
| year change 1600 -> 1650 | 268 | 303 | 293 |

NET20:

| era button | base/A | new/B |
|---|---|---|
| Antiquity (Ptolemaic) | **281** / 104 | **282** / 56 |
| Middle Ages (Mappa) | 216 / 166 | 160 / 87 |
| Early modern (Blaeu) | **247** / 193 | 181 / 89 |
| 19th c. (Imperial) | 207 / 189 | 120 / 90 |
| 20th c. (Pictorial) | 161 / 158 | 80 / 72 |
| Today | 147 / 140 | 71 / 68 |
| year change 1600 -> 1650 | 273 | 228 |

The first Antiquity visit is the first click from Today in the sequence: Antiquity was not a neighbour, so its
tiles, glyphs and drawings loaded on the click (change 3 is for this). At 4x its first visit was compose 159 ms
(the rasterising of 58 drawings), setStyle 73 ms and 435 ms until the border tiles were in.

Cold load to ready (load.mjs, 3 runs; base/A and new/B):

| | base/A cold (max) | new/B cold (max) | base/A warm | new/B warm |
|---|---|---|---|---|
| 1x Blaeu | 1055 (1092) | 1094 (1111) | 417 | 383 |
| 1x Today | 810 (855) | 835 (859) | 311 | 257 |
| NET20 Blaeu | 1480 (1494) | 1353 (1364) | 867 | 932 |
| NET20 Today | 1355 (1380) | 1310 (1381) | 798 | 882 |

The 4 workers cost 25-39 ms of the cold load at 1x; the smaller tiles gain more than that at NET20. The NET20
warm load (a reload) was 65-84 ms slower with new/B in this run; the cause is not known (one set of 3 runs; no
budget is on the warm load).

## First full batch (16 px buffer, before the review)

`npm run perf`, 3 runs per step, on the files of commit 308b066; results in
`web/perf-out/results/final-workers-buffer16/`.

| era button | 1x first / revisit | CPU 4x first / revisit | NET20 first / revisit |
|---|---|---|---|
| Antiquity (Ptolemaic) | 159 / 60 | **562** / 267 | 176 / 61 |
| Middle Ages (Mappa) | 129 / 85 | **564** / 299 | 147 / 84 |
| Early modern (Blaeu) | 174 / 93 | **581** / 430 | 170 / 85 |
| 19th c. (Imperial) | 123 / 95 | 455 / 394 | 125 / 92 |
| 20th c. (Pictorial) | 83 / 77 | 355 / 312 | 87 / 72 |
| Today | 72 / 64 | 307 / 281 | 68 / 63 |

## Final state (32 px buffer, after the review)

`npm run perf`, 3 runs per step, build 4585eaf; results in `web/perf-out/results/final-workers-buffer32/`.
Bold is over the budget.

| era button | 1x first / revisit | CPU 4x first / revisit | NET20 first / revisit |
|---|---|---|---|
| budget | 208 / 221 | 556 / 524 | 231 / 223 |
| Antiquity (Ptolemaic) | 106 / 58 | 547 / 272 | **238** / 55 |
| Middle Ages (Mappa) | 144 / 86 | 550 / 305 | 151 / 83 |
| Early modern (Blaeu) | 164 / 91 | **577** / 416 | 171 / 84 |
| 19th c. (Imperial) | 120 / 87 | 458 / 382 | 125 / 89 |
| 20th c. (Pictorial) | 81 / 71 | 339 / 311 | 83 / 71 |
| Today | 72 / 65 | 305 / 275 | 73 / 68 |

- Year change Early modern 1600 -> 1650: 62 ms at 1x (budget 150), 271 at 4x, 242 at NET20. Today 2010 -> 2024:
  57 / 166 / 50.
- Cold load to ready, NET20 median (max): Ptolemaic 1273 (1363), Mappa 1333 (1365), Blaeu 1401 (1432), Imperial
  1325 (1392), Pictorial 1338 (1347), Today 1311 (1345); budget 1500. At 1x: 837-1065.
- Drag: 144 fps at 1x in all eras (budget 120); 119-135 at 4x.
- Blank frames: 0 in all three changes, at 1x and NET20.

**The first Antiquity visit at NET20 has two levels.** The sequence clicks Antiquity, the farthest era from
Today, about 1 s after the page is ready. When the idle prefetch has reached Antiquity by then, the change takes
about 175 ms; when not, about 240 ms (before the prefetch of all eras: 282). Single runs: 16 px batch 176, 176,
173; 32 px batch 239, 236, 238; an A/B of the same 32 px build, NET20, 3 runs twice: 240, 175, 173 and 176,
251, 175. A test with a 100 ms timeout on each idle wait of the prefetch was worse (232 and 235 in two sets):
a forced step can fall into the era change. So the steps stay in true idle time. A person who looks at the
map for a moment before a click into a far era gets the lower level.

Against Plan K (Task 8): 1x first visits fell from up to 253 to at most 164 ms, NET20 first visits from up to
287 to at most 171 ms (Antiquity: see above), and the CPU 4x first visit of Antiquity from 788 to 547 ms (the
drawings rasterised in idle time). Only the 4x first visit of Blaeu stays over (577, budget 556); at 4x the
rest of an era change is main-thread work (the style change, label placement and drawing), which the workers
and the buffer do not touch.

## Look of the smaller buffer

Measured with the 16 px buffer; the final 32 px buffer keeps more of each line past the tile edge, so it lies
between this and the old 128 px tiles. 18 views (6 eras, each as the whole globe, Europe at zoom 3 and the Low
Countries at zoom 5), tile set A, B and A again, 1200 x 800 px, pixels with a channel difference over 24 counted.
A against A again: 0 px in 16 views (483 and 3,150 px in two Today views: label fades). A against B: 0-171 px in
14 views, 487 and 798 px in the two Today views (as the noise), and 1,287 and 1,511 px (0.13 and 0.16 %) in
Imperial and Pictorial over Europe. In those two, the differences are sub-pixel antialiasing along a few borders
and coasts (at most 40 of 255; the globe cuts the tiles into other triangles) and a few country names that the
label placement put a few pixels away (the placement keeps the names it placed first, and the tiles came in
another order). No line, fill or name is missing or new.
