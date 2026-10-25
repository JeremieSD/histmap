# Speed scripts

Measure the speed of the app on the full data set (`public/data/`, not in git): the era change, the year change,
the cold load, the slider drag and the blank frames of the border swap. The budget is in `budget.mjs` (spec
`docs/superpowers/specs/2026-10-23-pre-tiled-borders-design.md`, goal 1). The results of earlier plans are in
`docs/perf/`.

```bash
cd web
npm run perf:build         # production build on the full data set (mode "data") into perf-out/dist/
npm run perf -- --quick    # check that the scripts work: 1 run of 4 steps, about 1 minute
npm run perf               # the standard batch: 19 steps, 3 runs each, about 20 minutes
```

Build again after each code change: the batch measures the build in `perf-out/dist/` and names its results
after the commit of that build. `perf-out/` is not in git. The build does not copy `public/` (gigabytes).
While a server of the speed scripts runs, `perf-out/dist/data` and `perf-out/dist/fonts` are links to
`public/data` and `public/fonts` (`server.mjs`); the server removes them when it stops. Do not delete
`perf-out/` while a server runs: some recursive deletes follow the links (Windows PowerShell 5.1
`Remove-Item -Recurse` does) and would empty `public/data`, which is not in git. A run that was stopped hard
leaves the links; the next `npm run perf:build`, `npm run perf` or `npm run perf:serve` removes them first.

The batch starts `vite preview` of the perf build on a free port, runs each step in its own process and stops
the server at the end. The results go to `perf-out/results/<date>-<commit>/` (or `--label <name>`): one JSON
file per step and `summary.md`, the medians against the budget (bold is over the budget). `--runs <n>` sets
the runs per step. Do no other heavy work on the PC during a batch. The speed of the PC changes between
sessions, so compare two versions in the same session.

## The steps

| Script | Measures | Budget field |
|---|---|---|
| `load.mjs` | Start of the app to `histmap.ready`, cold (new browser) and warm (reload), with the requests per category | `median.coldReady` at NET20: at most 1500 ms |
| `era.mjs` | The six era buttons in order, twice (first visit, revisit), the hops out of and into today, a year change in today and in Early modern | `contentReady` (click to the last source loaded): see `budget.mjs`; year change 1600 -> 1650 at most 150 ms at 1x |
| `drag.mjs` | A 2 s drag of the end handle inside each era | `during.fps`: at least 120 at 1x |
| `blank.mjs` | Rendered border features in each frame of a year change and two era changes | `blankFrames`: 0 |

The standard batch runs `load.mjs` into each era (1x and NET20), `era.mjs` at 1x, CPU 4x and NET20, `drag.mjs`
at 1x and CPU 4x, and `blank.mjs` at 1x and NET20. `summary.mjs <results folder>` prints the tables again.

## One script alone

Start a server for the perf build in one terminal (Ctrl+C stops it and removes its links), then run the
script in a second terminal:

```bash
npm run perf:serve -- --port 5311
node scripts/perf/era.mjs http://127.0.0.1:5311/ [label] [runs]
```

Settings in the environment:

- `CPU=4`: a 4x slower CPU (Chrome CPU throttling).
- `NET=20`: 20 Mbit/s down, 5 Mbit/s up, 40 ms latency (Chrome network emulation).
- `TAG=<text>`: an extra part in the result file name.
- `PERF_RESULTS=<folder>`: where the JSON files go (default `perf-out/results/`).
- `era.mjs`: `PAUSE=<ms>` waits before each click (the prefetch of the other eras runs in that time);
  `PROFILE=1` adds a CPU profile of two first visits and of the year change; `HASH=#y=...` starts in an era;
  `DPR=2` sets the device pixel ratio.
- `load.mjs`: `HASH=#y=1500,1650` loads into an era.
- `drag.mjs`: `ERAS=blaeu,mappa` drags only in these eras.

The instrumentation (`instrument.js`) goes into the page before it loads. It logs the map changes (`setStyle`,
`setData`, `setFilter`, the border sources that are added again), the fetches, the image work, the long tasks
and the long animation frames to `window.__perf`. The relief tiles come from AWS over the internet in all
modes, so a slow internet connection changes the numbers too.
