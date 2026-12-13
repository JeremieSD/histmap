# Speed results

The speed measurements of the plans that changed the speed of the web app, with the numbers of that time.
The scripts that make these measurements are in `web/scripts/perf/` (README there: `npm run perf:build`, then
`npm run perf`).

| File | Plan | What changed |
|---|---|---|
| `plan-g.md` | G (2026-10-20) | Border snapshots split into lines and areas, era buttons apply at once, drag filter throttled |
| `plan-h.md` | H (2026-10-22) | The today era as a strategy map (fills, terrain, provinces) |
| `plan-k.md` | K (2026-10-23) | Pre-tiled borders (PMTiles), no-blink swap, range cache, prefetch of the next eras |
| `2026-10-25-workers-buffer.md` | after K (2026-10-25) | 4 MapLibre workers, a 32 px tile buffer, prefetch of all eras |
| `plan-j.md` | J (2026-10-27) | Roman provinces in the Ptolemaic and Mappa styles: province features in the lines archives of 42 years (A/B in one session) |
| `2026-12-13-sql-search.md` | SQL search (2026-12-13) | Search database on D1: sizes, load times, rows read per search (local D1) |

Plan I (the older eras as strategy maps) has its numbers in brackets in the Plan K tables.

The speed of the PC changes between sessions (in Plan K the cold loads moved by 8-15 % from one session to the
next). Compare two versions in the same session, one after the other, and not with a number from an older file.
