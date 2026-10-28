# Plan J speed results (Roman provinces)

The speed of the app with and without the Roman province features, measured in one session on 2026-10-27
(spec `docs/superpowers/specs/2026-10-26-historical-provinces-design.md`, plan
`docs/superpowers/plans/2026-10-26-plan-j-historical-provinces.md`, Task 9). Plan J changes the data, not the
way the app loads it: the province lines and names are features in the lines archives of the 42 Roman
snapshots (-201 to 692). The layers of the Ptolemaic and Mappa styles read them from the `borders-end` source;
the other eras have no Roman province layers (the Today era has its own layers for the modern provinces). So the
cost is the larger lines archives of those years.

Both columns of this file run the same build, with the three province layers of the two styles and the load of
`historical-provinces.json`. The A/B changes only the data (the 42 lines archives; the app does not read the
`provinces` key of the index). So it measures the cost of the data, not that of the layers or of the file.

How the A/B ran (build 4394095, the full data set, `vite preview`, one PC session):

1. `npm run perf:build`, then `npm run perf -- --label plan-j`: the data as `npm run historical-provinces`
   made it.
2. The `provinces` keys came out of `public/data/borders/index.json`, and the 42 years were tiled again with
   `tileBorders(..., { years })` (64 s). The archives are then those of before Plan J (971.0 MB). Then
   `npm run perf -- --label plan-j-without`.
3. `npm run historical-provinces -- --out public/data` put the provinces back (below). No third batch ran.

Results are in `web/perf-out/results/plan-j/` and `plan-j-without/` (not in git). Times are "content ready" in
ms, median of 3 runs. Bold is over the budget. Budget (`docs/perf/2026-10-25-workers-buffer.md`): era change 1x
208/221, CPU 4x 556/524, NET20 231/223 (first visit/revisit); year change 1600 -> 1650 at most 150 ms at 1x;
drag at least 120 fps at 1x; NET20 cold load at most 1500 ms. The Antiquity button shows the snapshot 490 (its
lines archive holds provinces); the Middle Ages button shows 500 at the start (provinces, not drawn: only the end
source is read) and 1497 at the end.

The numbers of this session differ from those of the 2026-10-25 file (most times are lower; the drag rate is 126 to
127 fps in all eras against 144 then). The PC state changes from session to session (`docs/perf/README.md`): compare
the two columns here, not with the older file.

## Data

| | without provinces | with provinces | change |
|---|---|---|---|
| all 528 archives | 971,008,622 B (971.0 MB) | 976,605,667 B (976.6 MB) | +5,597,045 B (+0.58 %) |
| the 42 lines archives of the Roman years | 21,362,058 B | 26,959,103 B | +26.2 % |
| all 264 lines archives | 184,086,466 B | 189,683,511 B | +3.0 % |
| all areas archives | 786,922,156 B | 786,922,156 B | 0 (the 42 are byte-identical) |
| lines archive of 490 (Antiquity button) | 541,934 B | 689,860 B | +147,926 B (+27.3 %) |
| lines archive of 117 | 487,090 B | 647,320 B | +160,230 B (+32.9 %) |

The change per year runs from +0.1 % (-201) to +51.6 % (373). It is under 6 % before 0, +21 to +52 % from 0 to 623,
and under 1 % from 647 to 692 (only the African provinces and Sicilia remain there). The 42 `<year>.provinces.json`
files are 12.5 MB in all (the largest, 400, is 587,126 B; the limit is 3 MB). The 1.5 GB limit of the archives is met
(976.6 MB).

A cold load at 1x (until 1.5 s after ready) asks the same 101 border tile ranges (91 for Today) with or without
provinces and receives 6-10 kB (0.5-0.9 %) more of its 1.0-1.2 MB, in every era. The extra bytes are most likely tiles
of the Roman years that the idle prefetch of all eras reads (the cause was not checked request by request). In each
older era the cold load requests `historical-provinces.json` once: the file is 1,314 B on disk and 627 B transferred.
The speed script counts it in its category "provinces.json" (it matches by substring), so the raw load files show
627 B there; in the Today era that category is the real `provinces.json`, 99,247 B.

## Era change

CPU 1x (first / revisit):

| era button | with provinces | without |
|---|---|---|
| budget | 208 / 221 | 208 / 221 |
| Antiquity (Ptolemaic) | 151 / 51 | 147 / 53 |
| Middle Ages (Mappa) | 132 / 77 | 124 / 74 |
| Early modern (Blaeu) | 145 / 75 | 143 / 76 |
| 19th c. (Imperial) | 100 / 76 | 97 / 77 |
| 20th c. (Pictorial) | 68 / 63 | 67 / 66 |
| Today | 61 / 62 | 59 / 59 |

CPU 4x:

| era button | with provinces | without |
|---|---|---|
| budget | 556 / 524 | 556 / 524 |
| Antiquity (Ptolemaic) | 443 / 199 | 440 / 197 |
| Middle Ages (Mappa) | 423 / 220 | 422 / 219 |
| Early modern (Blaeu) | 415 / 302 | 415 / 311 |
| 19th c. (Imperial) | 328 / 272 | 326 / 268 |
| 20th c. (Pictorial) | 245 / 220 | 247 / 220 |
| Today | 211 / 197 | 219 / 199 |

NET20:

| era button | with provinces | without |
|---|---|---|
| budget | 231 / 223 | 231 / 223 |
| Antiquity (Ptolemaic) | **233** / 51 | **233** / 52 |
| Middle Ages (Mappa) | 125 / 73 | 129 / 78 |
| Early modern (Blaeu) | 144 / 73 | 145 / 71 |
| 19th c. (Imperial) | 95 / 75 | 98 / 76 |
| 20th c. (Pictorial) | 72 / 62 | 66 / 62 |
| Today | 61 / 62 | 60 / 64 |

The runs of the first visits vary more than the difference between the two columns:

- Antiquity at 1x has two levels (the idle prefetch of that far era is done when the click comes, or not):
  with 104, 151, 156 ms; without 106, 147, 160 ms.
- Mappa at 1x: with 130, 132, 206 ms; without 120, 124, 129 ms. The medians differ by 8 ms (+6 %).
- Antiquity at NET20: with 226, 233, 233 ms; without 233, 233, 233 ms. This is the cell of the 2026-10-25 file
  that was over the budget (238 ms); it is 2 ms over the budget in both columns.
- The hop Today -> Antiquity (a revisit of a far era, after the two passes): 53 / 53 ms at 1x, 203 / 205 at 4x, 52 / 51
  at NET20.

The largest differences against the "without" column are +13 % (the hop Today -> 20th c. at 1x, 69 against 61 ms, an
era with no provinces), +10 % (NET20 first visit of Pictorial, 72 against 66 ms) and +6 % (Mappa, above); the other
direction has -14 % (the NET20 year change below). The runs of the +13 % and +10 % cells overlap. The runs of the two
batches do not overlap in seven cells (checked for all cells of the era, year, hop and load steps). With provinces
slower: the 1x first visit of Mappa (+8 ms, +6 %), the 1x revisit of Mappa (+3 ms, +4 %), the 1x first visit of Blaeu
(+2 ms, +1 %), the 4x hop 20th c. -> Today (+4 ms, +2 %) and the warm load into Pictorial at 1x (327 [323-337] against
317 [315-322] ms: +10 ms, +3 %; table below). Faster: the NET20 first visit of Mappa (-4 ms; 125 against 129 ms) and
the NET20 year change (-37 ms). The Middle Ages button shows the snapshot 500 as its start source (its lines archive
holds provinces that no layer draws), so a small real cost there is possible. No cell is more than 15 % slower with
provinces.

## Year change, cold load, drag, blank frames

Year change (content ready, ms; with / without): Early modern 1600 -> 1650: 1x 54 / 57 (budget 150), 4x 202 / 201,
NET20 217 / 254. Today 2010 -> 2024: 43 / 42, 114 / 113, 46 / 44. (Early modern has no provinces: the NET20
difference of 37 ms between the two batches is noise.)

Cold load to ready, median (max of 3), ms:

| era | 1x with | 1x without | NET20 with | NET20 without |
|---|---|---|---|---|
| budget | - | - | 1500 | 1500 |
| Ptolemaic | 942 (2305) | 918 (949) | 1255 (1274) | 1260 (1270) |
| Mappa | 924 (928) | 914 (922) | 1281 (1332) | 1290 (1304) |
| Blaeu | 1037 (1040) | 1018 (1019) | 1350 (1371) | 1419 (1485) |
| Imperial | 968 (990) | 953 (971) | 1311 (1358) | 1297 (1388) |
| Pictorial | 902 (912) | 896 (923) | 1297 (1337) | 1305 (1310) |
| Today | 767 (772) | 771 (814) | 1338 (1352) | 1278 (1318) |

The run of 2305 ms is the first run of the first batch, right after the build (runs 2305, 890, 942; probably a
cold file cache of the PC). The first batch ran first, so the 1x cold loads with provinces are 6-24 ms (+0.7 to +2.6 %)
above those without in five eras (Today: -4 ms), also in eras that have no provinces: that is most likely this
order and not the data. The NET20 medians differ by -69 to +60 ms inside the spread of the runs. All NET20 maxima
are under 1500 ms.

Warm load (a reload of the page) to ready, median [min-max of the 3 runs], ms:

| era | 1x with | 1x without | NET20 with | NET20 without |
|---|---|---|---|---|
| Ptolemaic | 302 [292-318] | 295 [290-315] | 855 [795-869] | 839 [838-848] |
| Mappa | 310 [308-312] | 310 [307-321] | 850 [816-897] | 847 [843-851] |
| Blaeu | 365 [353-415] | 368 [348-375] | 900 [884-939] | 908 [888-909] |
| Imperial | 329 [323-330] | 333 [330-342] | 875 [850-885] | 858 [836-896] |
| Pictorial | 327 [323-337] | 317 [315-322] | 909 [886-912] | 883 [864-893] |
| Today | 253 [245-260] | 245 [242-254] | 851 [828-876] | 861 [835-867] |

The medians with provinces are -3 to +10 ms (1x) and -10 to +26 ms (NET20) from those without. The runs overlap in
all cells but one: the warm load into Pictorial at 1x (an era with no provinces).

Drag (fps during a 2 s drag, median; budget at least 120 at 1x):

| era | 1x with | 1x without | 4x with | 4x without |
|---|---|---|---|---|
| Ptolemaic | 127 | 127 | 127 | 126 |
| Mappa | 127 | 127 | 127 | 131 |
| Blaeu | 127 | 127 | 127 | 125 |
| Imperial | 127 | 126 | 125 | 120 |
| Pictorial | 127 | 127 | 124 | 120 |
| Today | 127 | 127 | 122 | 121 |

The drag cells need care (note below). In the second batch the third 1x runs of Pictorial and Today, after the wake,
measured 144 fps instead of 127, and the third run of Imperial measured 0 fps (release 325 ms); the medians are not
touched. The 4x drag steps of the second batch ran after the wake, and their release times (content ready after the
release) are 37 to 57 % longer than in the first batch in all six eras, also in Today (Ptolemaic 181 and 252 ms, Today
116 and 169 ms). So the 4x drag cells (fps and release) of the two columns are not comparable, and a difference there
is no result on the provinces.

Blank frames (lines and areas, the three changes of `blank.mjs`, at 1x and NET20): 0 in both batches.

Note: the PC went to sleep at 18:22:58 and woke at 21:08:22 (power button) in the middle of the second batch, during
the 1x drag step. The era and load steps of both batches, which carry the conclusion, ended before that. The 4x drag
steps and the blank checks of the second batch ran after the resume. The power plan (Balanced) is set to sleep after
60 min without keyboard or mouse input on AC power, and a running batch does not stop that. When a step took far too
long, look in the Windows event log (Power-Troubleshooter, event 1) for a sleep.

## Restore of the data

After the second batch, `npm run historical-provinces -- --out public/data` took 95.0 s (the fills of the 42 snapshots
about 15 s, the tiling of 42 years the rest; the OHM and AWMC downloads were in the cache) and tiled the 42 lines and
areas archives. Checks: `borders/index.json` is byte-identical to its text before the A/B, the `provinces` keys are
back for the same 42 years (-201 to 692), and the sha256 of the 42 lines archives, the 42 areas archives and the 42
`provinces.json` files, and of `historical-provinces.json` and `historical-provinces-SOURCE.txt`, equal the values
before. A second run tiled 0 archives (15.0 s).

## Verdict

The provinces cost 5.6 MB of archives (+0.58 %). This A/B measures the data only: both columns run the same build,
with the province layers and the load of `historical-provinces.json` (their own cost is in both columns and is not
measured). In the era changes the medians with provinces are at most 8 ms above those without (the 1x first visit of
Mappa, +6 %, and the hop Today -> 20th c., +13 %, an era with no provinces; the NET20 first visit of Pictorial is +6 ms,
+10 %), and no cell is more than 15 % slower. Every cell that was in the budget stays in it, with and without
provinces. The one cell over the budget, the first Antiquity visit at NET20 (233 ms, budget 231), is the same with and
without provinces and is the two-level cell of the 2026-10-25 file.

Of the timed changes in the drag steps, only one lies on a province snapshot: the release of the Ptolemaic drag. That
drag ends at year 433 (slider position 290 in `web/scripts/perf/drag.mjs`), where the end snapshot is 417, which has
provinces. The release takes 37.9 ms with provinces and 37.4 ms without at 1x.
