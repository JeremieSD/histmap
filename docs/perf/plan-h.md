# Plan H speed results (the today era as a strategy map)

The speed part of the Plan H Task 9 report (2026-10-22), copied without change. The base is 9dfd47a (before
Plan H); the numbers after f10dec1 are the merged state.

Status: DONE_WITH_CONCERNS. Commits: ee5c12e (terrain WebP overviews, 512 px tiles; full 95->20 MB, sample 2.0->0.5 MB z0-2), f10dec1 (lazy province lines from z3, province label data from z4, composeStyle no longer waits for states/languages/provinces, areas prefetch at page start, ne2 via ensureArchive with no-raster fallback, relief:// protocol with 60 s back-off, no rasterising for drawings:false, 3 new e2e).
Tests: npm test 1472 pass; playwright 79 pass. Other-era fixtures unchanged.
Numbers (median ms, base 9dfd47a -> as built 3873df4 -> after f10dec1):
- cold ready localhost 858-917 -> 1224 -> 932
- cold ready NET20 1099-1230 -> 2814 -> 1566
- warm ready NET20 568-600 -> 2062 -> 1089
- 20th->today content localhost 100 -> 329 -> 202 (CPU4x 213-219 -> 457)
- range change in today 69 -> 163 -> 131 (CPU4x 130-135 -> 255-270)
- drag in today 55-63 fps/80 -> 59 fps/150-158 after release
Concerns: (1) into-today and range change ~2x base: cause = area fills (1.1 MB areas in worker, fill buckets back on main thread); same cost as other fill eras; next step pre-tiled areas. (2) NET20 load bandwidth-bound ~2.0 vs 1.2 MB. (3) one 157-161 ms long task at drag start at CPU4x (base 66-75), cause not found. (4) cold-load variance from WebGL setup. (5) not measured: memory, rotate/zoom in today, DPR 2.
Data: scratchpad/perf batch-h-*.log, results/load-*.json, era-h-*.json, smooth-h-*.json.
