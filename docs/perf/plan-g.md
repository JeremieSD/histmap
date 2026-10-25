# Plan G speed results (border snapshots split, faster era change)

Two reports of that time, copied without change: the measurement before Plan G and the one after it
(2026-10-20). The scripts they name are the first versions of `web/scripts/perf/`.

## Before Plan G

### 1. Setup

- Code: `C:\Users\Jerem\Projects\histmap\web` (MapLibre GL JS 6.11, Vite 8). No repo file was changed.
- Port 5190 was already in use by a vite dev server that I did not start (PID 43596, `VITE_DATA_BASE=./data/` only). I did not stop it. My dev server ran on **5192** with `VITE_DATA_BASE=./data/ VITE_BASEMAP_BASE=./data/basemaps/`. Port 5193 was also in use (not mine).
- Prod build: `vite build`, same env, scratch config `vite.perf.config.mjs` (`publicDir: false`, so the 600 MB of data is not copied). `dist-perf/data` and `dist-perf/fonts` are junctions to `web/public/data` and `web/public/fonts`. Served by `vite preview` on **5191**. A second build with `VITE_EARTH_STYLE=none` was served on 5197 for comparison.
- Browser: Playwright Chromium 153.0.8010.12, new headless (`channel: 'chromium'`), `--use-angle=default --ignore-gpu-blocklist`. **Renderer: `ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 Direct3D11 vs_5_0 ps_5_0, D3D11)`** (real GPU; the default headless shell gives SwiftShader). Viewport 1440x900, DPR 1 (one run at DPR 2).
- Headless Chromium has no vsync here: an unloaded page runs rAF at ~128 fps (7.7 ms).
- Weaker-client conditions: `CPU=4` (CDP CPU throttle 4x; it also slows the MapLibre workers) and `NET=20` (CDP 20 Mbit/s down, 40 ms latency).
- 3 runs per measurement (new browser each run); tables give the **median**.
- Instrumentation (`instrument.js`): wraps `fetch`, `Response.json` (body/parse), `Image.decode`, `drawImage`, `getImageData`, the 250 ms `setTimeout` of `settleSoon`, `map.setStyle/setFilter/setGlobalStateProperty/addImage`, `source.setData`; logs MapLibre `data` metadata events (= worker finished the GeoJSON index), `sourcedata` with `isSourceLoaded`, `idle`; `longtask` and `long-animation-frame` observers; rAF frame recorder; CDP CPU profiles for some runs.
- `setData` in MapLibre 6 is async, so its sync time is ~0 ms. The real cost is "worker" (setData -> metadata event) and "tiles" (setData -> last isSourceLoaded).

### 2. Results

#### 2.1 Initial load (to `histmap.ready`)

| | cold | warm (reload) |
|---|---|---|
| prod, localhost | **793 ms** | **307 ms** |
| dev, localhost | 835 ms | 329 ms |
| prod, NET=20 | 1032 ms | 693 ms |
| prod, NET=20, borders really in (setData / worker done) | **1619 / 1666 ms** | 471 / 548 ms |
| FCP (prod) | 284 ms | 32 ms |
| long tasks before ready (prod) | 6, sum 460 ms, max 100-164 ms | 0 |

`histmap.ready` is set at the first `idle` after `showGlobe`; `syncBorders` is not part of it. On a slow network the map is "ready" and the loading bar is hidden **0.6 s before the borders arrive**.

Cold-load main thread (CDP profile, prod): MapLibre `Program` constructor (shader compile/link) **409 ms self** + uniform block binding 66 ms. One 267 ms long task just before ready is almost all shader compile. SVG rasterise ~33 ms, JSON parse ~10 ms.

Cold-load requests (prod, localhost, transfer bytes):

| category | req | transfer | note |
|---|---|---|---|
| JS + CSS | 3 | 360 KB gz | main 1257 KB raw / 347 gz; worker 498 / 143 gz; CSS 107 / 15 gz |
| web fonts | 3 | 60 KB | 64 woff files emitted, 3 used |
| globes + groups json | 2 | 1 KB | |
| earth.pmtiles (markers) | 6 ranges | 62 KB | |
| borders/index.json | 1 | 1.5 KB | |
| **border snapshots** (-2999 + 2024) | 2 | **1723 KB, not compressed** | `application/geo+json` is not gzipped by vite dev/preview; gzip ~557 KB |
| cities.json | 1 | 223 KB (1300 raw; gzipped as application/json) | |
| OpenFreeMap tilejson + 4 tiles | 5 | 442 KB | z1 tiles ~105-125 KB each |
| local glyph pbf | 1 | 27 KB | |

NET=20 critical path: JS ends 531 ms -> borders index 582 ms -> two border files end **1611 ms** (976 ms for 1.7 MB). OFM tiles end 1005 ms.

#### 2.2 Era change by era button (prod, localhost, DPR 1)

idle = click -> last idle; content = click -> last isSourceLoaded (after this only the label fade runs); deb = click -> settle; compose = settle -> setStyle (SVG rasterise); bSet = click -> border setData; bWork = border worker index; bTiles = setData -> border tiles loaded; feat = features in end snapshot; filt = setFilter calls / label-filter characters; items = last setFilter -> marker source reloaded; LT = long tasks n/sum/max ms.

First visit:

| era | idle | content | deb | compose | setStyle | bSet | bWork | bTiles | feat | filt | items | LT |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| antiquity | 924 | 425 | 265 | 27 | 5 | 331 | 68 | 94 | 799 | 4 / 6.5k | 33 | 1/52/52 |
| middle-ages | **1242** | **696** | 254 | 36 | 3 | 368 | **209** | **328** | **9884** | 4 / 23k | 43 | 1/107/107 |
| early-modern | 944 | 571 | 257 | 36 | 5 | 362 | 96 | 205 | 2868 | 4 / 29k | 69 | 1/62/62 |
| 19th | 925 | 593 | 255 | 24 | 6 | 347 | 72 | 247 | 871 | 4 / 44k | 72 | 1/70/70 |
| 20th | 923 | 483 | 254 | 30 | 4 | 344 | 54 | 137 | 894 | 4 / 47k | 66 | 0 |
| today | 887 | 401 | 257 | 1 | 3 | 306 | 44 | 99 | 921 | 4 / 47k | 58 | 0 |

Revisit (images cached): idle 883-1208 ms, content 354-615 ms, compose 0.5-3 ms; other phases the same. Dev server: same within 3 % (dev only differs at load: 58 module requests, 10.7 MB JS).

First visit, content / idle (ms) under other conditions:

| era | localhost | DPR 2 | CPU 4x | NET 20 |
|---|---|---|---|---|
| antiquity | 425 / 924 | 434 / 933 | 965 / 1508 | 763 / 1219 |
| middle-ages | 696 / 1242 | 756 / 1268 | **1708 / 2351** | **3048 / 3628** |
| early-modern | 571 / 944 | 614 / 957 | 1274 / 1716 | 1742 / 2322 |
| 19th | 593 / 925 | 607 / 942 | 1076 / 1479 | 1706 / 2257 |
| 20th | 483 / 923 | 522 / 930 | 986 / 1491 | 1501 / 2120 |
| today | 401 / 887 | 418 / 885 | 669 / 1273 | 967 / 1580 |

CPU 4x first visit: compose 128-193 ms; border worker 99-464 ms; border tiles 189-834 ms; items reload 69-174 ms; 2-5 long tasks per change, sum up to **826 ms**, max **397 ms** (middle-ages).

Long-task attribution (long-animation-frame):
- `Response.text.then` (border JSON.parse + `linesOnly` + handing GeoJSON objects to MapLibre): middle-ages 127 ms frame / 61 ms blocking; **CPU 4x 422 ms / 369 ms blocking**. JSON.parse of 1497.geojson alone is 17 ms (68 ms at 4x); the rest is structured clone to the worker.
- `TimerHandler:setTimeout` (settle: rasterise + setStyle diff): 42-45 ms; 219-224 ms at 4x.
- `FrameRequestCallback` (render: new shader programs, buffer upload): 26-70 ms; early-modern profile shows `getProgramParameter` 87 ms.

Rasterise: 27-30 SVGs per era decoded in parallel (~17 ms each; wall 25-40 ms; 0.1 Mpx). DPR 2: 27-54 ms. Cached after first visit.

content -> idle is **~450-550 ms on every change**. With `map._fadeDuration = 0` it goes away (range change idle 747 -> 231 ms): it is the symbol fade-in (default 300 ms) + placement cycles, not data.

#### 2.3 Range change inside one era (Early modern, end 1600 -> 1650, handle release = flush, no debounce)

| | localhost | CPU 4x | NET 20 |
|---|---|---|---|
| 1600 -> 1650 (new 1650.geojson, 1.79 MB) content / idle | **179 / 698** | 363 / 991 | **940 / 1570** |
| 1650 -> 1600 (file in LRU) content / idle | 171 / 792 | 307 / 1003 | 172 / 790 |
| click -> border setData | 26 | 123 | 789 |
| border worker (3535 features) | 68 | 160 | 64 |
| border tiles after setData | 155 | 241 | 148 |
| cities worker | 10-37 | 45-160 | 10-38 |
| setFilter calls / label filter chars | 2 / 25.7k | | |
| items reload | 12-45 | 36-45 | 8-42 |

`borders-start` is set again on every change of the `start,end` key, also when only the end snapshot changes.

#### 2.4 Slider drag (end handle, 2 s, 1700 -> 1850 across the 1800 boundary, then release)

| | localhost 1x | CPU 4x |
|---|---|---|
| frames during drag | 128 fps, median 7.6, max 10.6 ms, 0 > 20 ms | **44 fps, median 23 ms, p95 31 ms**, 76 frames > 20 ms, 1 long task 221 ms |
| setFilter calls | **202** (2 per input) | 170 |
| full marker-source reloads | **100** | 83 |
| after release: content / idle | 328 / 678 ms | 765 / 1258 ms |
| after release: bad frames | 1 frame 64-69 ms | 4 > 50 ms, 2 > 100 ms (max 165), 3 long tasks 296 ms |

Each `input` -> `applyFilter` (per frame) -> `setFilter` on circles + labels -> MapLibre reloads all marker tiles in the worker.

#### 2.5 Rotation and zoom

Localhost 1x (RTX 5080): **all smooth** in Blaeu, Pictorial, Today, Blaeu without markers (`#g=`) and the `none` style: median 7.6-7.9 ms, p95 <= 8.5, max <= 15.7, 0 frames > 20 ms, 0 long tasks, at z1.5 and z4, first pass (104-136 tiles loaded at z4) and second pass; zoom 1.5 <-> 4 also smooth.

CPU 4x (fps / median ms / max ms):

| | Blaeu | Pictorial | Blaeu no markers | none style |
|---|---|---|---|---|
| z1.5 rotate | 117 / 7.9 / 32 | 124 / 7.6 / 24 | 114 / 7.9 / 40 | 129 / 7.6 / 16 |
| z4 rotate, first pass | **69 / 15.5 / 32** | 74 / 15.1 / 32 | 64 / 15.5 / 31 | 129 / 7.7 / 12 |
| z4 rotate, second pass | 84 / 15.0 / 30 | 85 / 14.1 / 27 | 78 / 15.1 / 29 | 129 / 7.6 / 9 |
| zoom 1.5 -> 4 | 73 fps, **max 128**, 6 frames > 50, 3 long tasks 204 ms | 85, max 100 | 70, max 126 | 123, max 30 |

Markers cost almost nothing. Layer test (Blaeu, z4 rotate, CPU 4x, fps): all 87; no symbol layers 122; no city-labels 108; no country-names 101; no border lines 101; no drawings 93; no markers 93; no sea 92. Per-frame cost = mostly symbol placement, then border lines.

#### 2.6 Memory (prod, private bytes)

| | main JS heap | renderer | GPU | all |
|---|---|---|---|---|
| after load | 15 MB | 295 MB | 173 MB | 532 MB |
| after six eras once | 31 MB | **612 MB** | 258 MB | 953 MB |
| after six eras twice | 31 MB | **700 MB** | 257 MB | 1048 MB |

Main JS heap stays small. The growth is outside it: worker heaps (geojson-vt indexes of borders-start/-end and cities, tile caches). +88 MB on the second loop with the same data suggests delayed release of old indexes (could also be worker GC timing; worker GC could not be forced).

#### 2.7 Sizes

- Border snapshots: 264 files, **299 MB raw / 91 MB gzip / 71 MB brotli**; median 1.07 MB. Largest: 1492 4.81 MB (gz 1.36, br 0.86), 1497 4.67 MB (1.32 / 0.83), -4999 2.45 MB, then 1820/1815/1757/1648/1778 at 1.8-1.9 MB.
- 1497.geojson: 1752 area MultiPolygons (**125,935 vertices**), 6843 lines (64,028), 1289 label points. **Areas = 2/3 of the vertices** and only the imperial and pictorial eras draw them. 1600: areas 54.7k vs lines 16.9k; 2024: 58.3k vs 6.6k.
- cities.json: 1.30 MB raw / 227 KB gz / 186 KB br; 4978 cities, 25,257 name ranges.
- JS: main 1257 KB (347 gz) incl. 259 KB SVG source of all eras + 77 KB placements; worker 498 KB (143 gz); CSS 107 KB (15 gz); 64 woff files emitted (1.0 MB), 3 used.
- Marker label filter: up to **46,950 characters** (~4,900 QIDs in `match`, two `step` branches), sent to the worker with every marker reload.

### 3. Causes, ranked by user-visible cost

#### 1. Large, uncompressed GeoJSON border snapshots (network)
Evidence: an era change loads 1.7-5.5 MB raw. At 20 Mbit/s, first-visit content 1.5-3.0 s (middle-ages 3.05 s; 2.63 s of it waits for 1497 + 500.geojson) vs 0.4-0.7 s on localhost. Range 1600 -> 1650: 940 vs 179 ms. Load: borders 1.62 s, 0.6 s after `ready`. vite does not compress `application/geo+json`; check the production host.
Fixes:
- a. Serve compressed (pre-compressed `.br`/`.gz`, or `.json` name if the host compresses only known types): 3.5x (gz) to 5.6x (br) smaller. Gain at 20 Mbit/s: middle-ages -1.5 to -2 s, other eras -0.5 to -0.9 s, load -0.5 s. Risk very low.
- b. Split each snapshot into `lines+labels` and `areas`; load `areas` only for eras with fills; load only lines for `borders-start`. About -60 % bytes for 4 of 6 eras and every start snapshot. Risk low.
- c. Pre-tile (vector tiles / PMTiles per snapshot, or one archive with year range per feature and a global-state year filter), simplified per zoom. Bytes per change: MBs -> ~100-300 KB. Also fixes cause 3. Risk medium (build step, one label point per country).

#### 2. Fixed waits: 250 ms debounce on era buttons + ~500 ms label fade
Evidence: debounce 252-265 ms on every era click (preset -> `slider.setRange` -> `settleSoon`, no `flush`). content -> idle 450-550 ms on every change; fade 0 makes range-change idle 747 -> 231 ms.
Fixes: a. `settleSoon.flush()` after a preset click (and keyboard change): **-250 ms per era click** (35-60 % of localhost content time), risk very low. b. Shorter `fadeDuration` (100-150 ms): labels complete 150-200 ms sooner; cosmetic, risk low.

#### 3. Whole-snapshot parse, clone and geojson-vt tiling (main thread + worker)
Evidence: border worker 44-209 ms (4x: 99-464), border tiles 99-328 ms (4x: up to 834). Main-thread frame after fetch: middle-ages 127 ms (61 blocking), **4x: 422 ms (369 blocking)**. `borders-start` parses the whole start file to keep only lines; `borders-end` sends all area polygons also in the 4 eras without fills.
Fixes: a. Pre-tiled borders (1c): no global index, no main-thread parse; -150 to -700 ms per change on slow CPUs, risk medium. b. Without pre-tiling: `setData(url)` (worker fetches and parses; no main-thread clone) + split files (1b) + border source `maxzoom` ~8 and larger `tolerance`; -50-70 % worker time, main long task gone, risk low. c. Do not re-set `borders-start` when only the end changes: -20-60 ms worker per range change, risk very low.

#### 4. Marker filter changes reload all marker tiles
Evidence: 2 s drag = 202 setFilter, **100 marker reloads**; CPU 4x drag 44 fps, median 23 ms, a 221 ms long task, 2 frames > 100 ms after release. Each era change: 4 setFilter (applyFilter after setStyle and again from syncCities), items reload 33-72 ms (4x 69-174). Label filter up to 47k chars.
Fixes: a. Lower the filter update rate during drag (100-150 ms + on release): ~-80 % reloads, smoother drag on slow devices, risk low. b. Time range via `global-state` so the expression stays the same (verify MapLibre 6 does not reload the source on a global-state change), risk low-medium. c. Bake city info (name year range or a `city` flag + rank) into the marker tiles so the label filter is a small expression; or hide labels with `text-opacity` + feature-state (`promoteId: 'qid'`, no reload, but hidden labels keep collision space). Filter 47k -> < 300 chars, -10-40 % per reload, risk medium. d. One `applyFilter` per settle (after syncCities): one fewer marker reload per era change (-30 to -170 ms worker), risk low.

#### 5. Shader compilation and per-frame symbol placement
Evidence: cold load 409 + 66 ms in `Program` construction (267 ms long task before ready); first era visit up to 87 ms `getProgramParameter`. Rotation smooth on RTX 5080; at CPU 4x era styles 64-85 fps at z4 vs 129 fps for `none`; symbol layers 87 -> 122 fps when hidden (city labels alone 87 -> 108). Zoom 1.5 -> 4 at 4x: frames up to 128 ms.
Fixes: fewer distinct layer/program variants (fewer data-driven paint combos, share layers across eras); fewer variable-anchor symbol candidates at low zoom (city labels later, `text-variable-anchor` for names only from z3), more `text-padding`. Gain -100-300 ms cold-load main thread (driver dependent; repeat visits use Chrome's shader cache), +20-40 % fps on weak CPUs. Risk medium (look).

#### Smaller items
- 6. Memory: renderer 295 -> 612 -> 700 MB over two loops of the six eras. Fixes 1-3 reduce worker indexes; check that replaced sources free their worker data. Risk low.
- 7. First-visit SVG rasterise 25-54 ms (4x 128-193 ms, part of a ~220 ms long task). Pre-rasterise adjacent eras in `requestIdleCallback`, or ship PNG sprites per era/DPR. -130-190 ms on slow CPUs. Risk low.
- 8. `histmap.ready` and the loading bar ignore the border load. Keep loading on until `syncBorders` is done; set `ready` after borders. Correctness of feedback, not speed. Risk low.
- 9. Bundle: 347 KB gz main + 143 KB gz worker. Load per-era SVG with `import()` (~40-60 KB gz less); load cities.json after first render. -50-100 ms at 20 Mbit/s. Risk low.

### 4. Files (this folder)

- Scripts: `instrument.js`, `lib.mjs`, `load.mjs`, `era.mjs`, `smooth.mjs`, `memory.mjs`, `layers.mjs`, `loadprof.mjs`, `dump.mjs`, `gpucheck.mjs`, `batch1.sh`-`batch3.sh`, `vite.perf.config.mjs`.
- Results: `results/load-{prod,dev,prod-net20}.json`, `results/era-{prod,dev,prod-dpr2,prod-cpu4,prod-net20,prod-trial}.json` (trial has CPU profiles), `results/smooth-*.json`, `results/memory-prod.json`, `results/layers-cpu4.json`, `results/loadprof.json`.
- Builds: `dist-perf/`, `dist-none/`; their `data`/`fonts` are junctions to the repo public folder (remove the junctions, not the targets).

## After Plan G

Same method as `report.md` (before). Branch `plan-g-speed` (HEAD dccc392), prod build in `dist-perf-g/` (junctions `data`, `fonts`), `vite preview` on port 5195 (own server; 5173/5190/5193 untouched). Same GPU flags (RTX 5080 via ANGLE), viewport 1440x900, DPR 1, 3 runs each, median. No repo file changed.
Script changes in this folder (only): era.mjs (border setData of all three sources, no 250 ms wait before waitSettled), load.mjs (+ time of last border setData / worker), smooth.mjs and memory.mjs (waitSettled from click, since era buttons now apply at once). Results: `results/*-after*.json`, log `batch-g.log`.
Note: `histmap.ready` now includes borders, so "ready" is not comparable. Rows "borders set" give the time of the last border `setData` as before.
Note 2: vite preview now sends the `.json` snapshots gzip-compressed (`application/json`); before they were `application/geo+json`, uncompressed. So part of the byte gain is the name change, part is the split. Check the real host.

### 1. Load (localhost / NET 20 Mbit, 40 ms)

| ms (median) | before | after |
|---|---|---|
| cold, localhost: ready | 793 | 868 (now includes borders) |
| cold, localhost: borders set | 292 | 431 |
| warm, localhost: ready / borders set | 307 / 103 | 290 / 112 |
| cold, NET 20: ready | 1032 (borders NOT in) | 1125 (borders in) |
| cold, NET 20: borders set | **1619** | **726** |
| warm, NET 20: ready / borders set | 693 / 471 | 563 / 440 |
| border bytes on cold load (wire) | 1723 KB | **52 KB** (lines only for 2024: start+end; gzip) |
| long task sum before ready, cold | 460 ms | 574 ms |

Cold localhost is not better (ready +75 ms, borders set +140 ms, long tasks +114 ms). With 3 runs this may be partly noise, but it did not improve. On a slow network the borders arrive 0.9 s sooner and the bar no longer hides early.

### 2. Era change by button, first visit: content / idle (ms)

| era | localhost before | localhost after | CPU 4x before | CPU 4x after | NET 20 before | NET 20 after |
|---|---|---|---|---|---|---|
| antiquity | 425 / 924 | **178 / 386** | 965 / 1508 | 556 / 940 | 763 / 1219 | 254 / 526 |
| middle-ages | 696 / 1242 | **314 / 518** | 1708 / 2351 | 856 / 1305 | 3048 / 3628 | 589 / 872 |
| early-modern | 571 / 944 | 289 / 529 | 1274 / 1716 | 723 / 994 | 1742 / 2322 | 522 / 836 |
| 19th | 593 / 925 | 273 / 495 | 1076 / 1479 | 642 / 879 | 1706 / 2257 | 456 / 624 |
| 20th | 483 / 923 | 217 / 497 | 986 / 1491 | 513 / 778 | 1501 / 2120 | 401 / 726 |
| today | 401 / 887 | 128 / 337 | 669 / 1273 | 270 / 560 | 967 / 1580 | 128 / 332 |

Revisit (images and files cached), content / idle: localhost 354-615 / 883-1208 -> 96-258 / 320-508; CPU 4x 557-1092 / 979-1594 -> 214-679 / 394-958.

Debounce is now 0 (era buttons apply at once). SVG compose 24-36 ms -> 2-5 ms (localhost; neighbour eras pre-rasterised), at CPU 4x 128-193 -> 10-20 ms (except antiquity 135).

#### Parsed border JSON per era change (raw KB, start+end/areas files; first visit)

| era | before | after |
|---|---|---|
| antiquity | 725 | 125 |
| middle-ages | 5505 | 2235 |
| early-modern | 2791 | 2015 |
| 19th | 2848 | 1688 |
| 20th | 2390 | 1511 |
| today | 2658 | 402 |

#### Border phases (localhost, ms; bSet = click -> last border setData, worker = setData -> metadata, tiles = setData -> tiles loaded)

| era | bSet before -> after | worker | tiles |
|---|---|---|---|
| middle-ages | 368 -> 69 | 209 -> 112 | 328 -> 245 |
| early-modern | 362 -> 69 | 96 -> 102 | 205 -> 219 |
| today | 306 -> 41 | 44 -> 28 | 99 -> 87 |

CPU 4x: bSet 730-854 -> 145-324; middle-ages worker 464 -> 203, tiles 834 -> 638. NET 20: middle-ages bSet 2634 -> 293.

#### Long tasks per era change (n / sum / max ms)

localhost: before 0-1 tasks, max 107; after 0-1, max 68 (antiquity, middle-ages, today, 20th: none).
CPU 4x: middle-ages 4/826/397 -> 5/402/136; early-modern 5/679/219 -> 5/447/134; 19th 5/498/174 -> 4/280/103; 20th 3/366/194 -> 1/104/104; today 2/171/112 -> 0.
setFilter calls per era change: 4 -> 2. Marker source reload after the last filter: unchanged (35-87 ms localhost; CPU 4x 100-150 ms).

#### Range change inside early-modern (1600 -> 1650), content / idle

| | before | after |
|---|---|---|
| localhost 1600 -> 1650 | 179 / 698 | 202 / 531 |
| localhost 1650 -> 1600 (cached) | 171 / 792 | 166 / 484 |
| CPU 4x 1600 -> 1650 | 363 / 991 | 370 / 703 |
| NET 20 1600 -> 1650 | 940 / 1570 | 406 / 725 |

Content time is the same on localhost (idle is 170-290 ms shorter: fadeDuration). On NET 20 it is -530 ms (lines file only).

### 3. Slider drag (end handle, 2 s, 1700 -> 1850, then release)

| | localhost before | localhost after | CPU 4x before | CPU 4x after |
|---|---|---|---|---|
| fps during drag | 128.6 | 143.5 | **43.8** | **121.6** |
| frame median / p95 / max (ms) | 7.6 / 8.5 / 10.6 | 6.9 / 7.0 / 14.3 | 23.1 / 30.7 / 32.1 | 7.0 / 13.9 / 20.9 |
| frames > 20 ms | 0 | 0 | 76 | 1 |
| setFilter calls | 202 | **34** | 170 | **34** |
| marker source reloads | 100 | **17** | 83 | **16** |
| long tasks during drag | 0 | 0 | 1 (221 ms) | 1 (105 ms) |
| after release: content / idle | 328 / 678 | 387 / 586 | 765 / 1258 | 589 / 852 |
| after release: frames > 50 ms | 1 | 1 (76 ms) | 4 (2 > 100, max 165) | 3 (2 > 100, max 160) |
| after release: long tasks | 1 / 69 ms | 1 / 79 ms | 3 / 296 ms | 3 / 271 ms |

(`fps` after release in the raw JSON is meaningless: the frame list is short.)

### 4. Memory (one run set, 3 runs, median; private MB)

| | before renderer / all | after renderer / all |
|---|---|---|
| after load | 295 / 532 | 246 / 501 |
| after six eras once | 612 / 953 | 467 / 802 |
| after six eras twice | 700 / 1048 | 562 / 895 |

Main JS heap: 15/31/31 MB -> 11/21/21 MB. GPU the same (about 260 MB). Growth on the second loop is still +95 MB in the renderer (worker data not freed at once).

### 5. What is still slow

1. Release of a drag across the era boundary at CPU 4x: 2 frames > 100 ms (max 160 ms) and 3 long tasks (271 ms): the style swap and render of new programs (setStyle + shader programs), unchanged by this work.
2. Middle-ages (1497 snapshot, 2.2 MB parsed for lines+areas) at CPU 4x: content 856 ms, worker 203 ms, tiles 638 ms, 5 long tasks, 402 ms total, max 136 ms. Parse + structured clone of GeoJSON still happens on the main thread.
3. Early-modern, 19th and 20th still parse 1.5-2.0 MB (area polygons). Pre-tiling or `setData(url)` is not done.
4. Cold load on localhost did not improve (ready 868 ms with borders; borders set at 431 ms; long tasks 574 ms, shader compile). Cities setData now comes ~100 ms later than before (420 vs 296 ms).
5. Marker reloads during drag are 17 (was 100) but each setFilter still sends a long label filter (up to 47k characters); each era change still has 2 filter updates and a marker reload of 35-150 ms.
6. Idle after content is still 200-300 ms on every change on localhost (fade 150 ms plus placement), 260-500 ms at CPU 4x.
7. Memory: renderer 562 MB after two loops of six eras; second loop still grows by about 95 MB.
8. Rotation and zoom frame cost (symbol placement) was not changed or re-measured here.
