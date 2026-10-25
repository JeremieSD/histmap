# Speed after Plan K: workers, tile buffer, prefetch of all eras (2026-10-25)

Three changes after Plan K, at the user's request ("make it even more optimised"):

1. **Workers.** MapLibre 6 parses all tiles on one worker (Safari: up to 3). The app now sets half the logical
   processors, 1 to 4 (`web/src/workers.js`): 4 on this 16-thread PC.
2. **Tile buffer.** The border tiles were cut with MapLibre's GeoJSON buffer of 128 px (2048 of 8192); 52-59 % of
   the vertices of a tile at zooms 1-4 lay in that buffer, outside the tile. The buffer is now 16 px (256): fills
   are cut at the tile edge, labels come from the tile of their point, and the widest line on a border source
   reaches 7.5 px (`web/scripts/borders/README.md`). The archives went from 1,400.5 to 906.0 MB.
3. **Prefetch of all eras.** After the next buttons, the idle prefetch now also loads the tiles of the view and
   the style files of every other era button (the nearest first, after the 16 KB entries of all), and the
   drawings of every other era are rasterised in idle time. Before, a far era (Antiquity from Today) loaded
   them on the click.

All on the full data set, `vite preview`, medians of 3 runs, content ready in ms (first visit / revisit).
Budget (spec `2026-10-23-pre-tiled-borders-design.md`): 1x 208/221, CPU 4x 556/524, NET20 231/223.

## A/B matrix of changes 1 and 2 (same session)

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

The 4 workers cost 25-39 ms of the cold load at 1x; the smaller tiles gain more than that at NET20.

## Final state: all three changes (`npm run perf`, 3 runs per step)

The standard batch on commit 308b066 (the perf build was made from the same files just before the commit, so
it is named 4a1d739-dirty), results in `web/perf-out/results/final-workers-buffer16/`. Bold is over the budget.

| era button | 1x first / revisit | CPU 4x first / revisit | NET20 first / revisit |
|---|---|---|---|
| budget | 208 / 221 | 556 / 524 | 231 / 223 |
| Antiquity (Ptolemaic) | 159 / 60 | **562** / 267 | 176 / 61 |
| Middle Ages (Mappa) | 129 / 85 | **564** / 299 | 147 / 84 |
| Early modern (Blaeu) | 174 / 93 | **581** / 430 | 170 / 85 |
| 19th c. (Imperial) | 123 / 95 | 455 / 394 | 125 / 92 |
| 20th c. (Pictorial) | 83 / 77 | 355 / 312 | 87 / 72 |
| Today | 72 / 64 | 307 / 281 | 68 / 63 |

- Year change Early modern 1600 -> 1650: 61 ms at 1x (budget 150), 281 at 4x, 220 at NET20. Today 2010 -> 2024:
  58 / 166 / 52.
- Cold load to ready, NET20 median (max): Ptolemaic 1296 (1322), Mappa 1366 (1389), Blaeu 1319 (1363), Imperial
  1348 (1353), Pictorial 1368 (1427), Today 1310 (1323); budget 1500. At 1x: 798-1073.
- Drag: 144 fps at 1x in all eras (budget 120); 120-134 at 4x.
- Blank frames: 0 in all three changes, at 1x and NET20.

Against Plan K (Task 8): the first Antiquity visit from Today at NET20 fell from 287 to 176 ms (the prefetch of
all eras) and at 4x from 788 to 562 ms (the drawings rasterised in idle time); 1x first visits fell from up to
253 to at most 174 ms. Only three 4x first visits stay over, by 6-25 ms; at 4x the rest of an era change is
main-thread work (the style change, label placement and drawing), which the workers and the buffer do not touch.

## Look of the 16 px buffer

18 views (6 eras, each as the whole globe, Europe at zoom 3 and the Low Countries at zoom 5), tile set A, B and A
again, 1200 x 800 px, pixels with a channel difference over 24 counted. A against A again: 0 px in 16 views
(483 and 3,150 px in two Today views: label fades). A against B: 0-171 px in 14 views, 487 and 798 px in the two
Today views (as the noise), and 1,287 and 1,511 px (0.13 and 0.16 %) in Imperial and Pictorial over Europe. In
those two, the differences are sub-pixel antialiasing along a few borders and coasts (at most 40 of 255; the
globe cuts the tiles into other triangles) and a few country names that the label placement put a few pixels
away (the placement keeps the names it placed first, and the tiles came in another order). No line, fill or
name is missing or new.
