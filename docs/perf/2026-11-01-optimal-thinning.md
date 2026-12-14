# Optimal thinning (2026-11-01)

The proofs are in `proofs/Histmap/Premise.lean` and `Windows.lean`. Input: `items.parquet` of the dump of 2026-09-28, 1,423,699 items.

## Free slider windows and the eras (`builder/examples/window_audit.rs`)

Earth, limit 60, zooms 2, 4, 6, 8, 10, 200 random windows of slider positions (half narrow, up to 60 positions). "Recall" is the part of the true top 60 of a window that the tiles hold. The DP cost of a bucket is (items that touch it) × (slider positions in it). The cost is a proxy, and the proof says only that the DP is the cheapest for that cost.

| Dated buckets | Features below zoom 12 | Biggest tile | Recall narrow % | Recall wide % | Worst window % |
|---|---|---|---:|---:|---:|
| 9 (required only) | 3,977,599 | 333 | 98.41 | 98.77 | 90.80 |
| 12 | 4,003,462 | 339 | 98.91 | 99.27 | 92.01 |
| 16 | 4,026,496 | 364 | 99.39 | 99.63 | 94.59 |
| 20 | 4,041,965 | 374 | 99.60 | 99.77 | 94.59 |
| **24 (chosen)** | 4,051,516 | 384 | 99.72 | 99.84 | 94.59 |
| 28 | 4,058,523 | 389 | 99.78 | 99.87 | 94.59 |
| 32 | 4,062,412 | 417 | 99.84 | 99.91 | 94.94 |
| 48 | 4,075,776 | 435 | 99.92 | 99.96 | 96.52 |
| 63 | 4,081,187 | 460 | 99.95 | 99.98 | 96.52 |

The choice of 24 is a judgment: after it, the recall gain is small and the biggest tile grows faster. Windows here have a recall below 100 % only because they end inside an era.

## The limit

An earlier run with 60 windows, partly other partitions. A smaller limit removes top items in about the same proportion, but saves much less size, because most features are in the high zooms where a tile holds all its items.

| Config | Features | Biggest tile | Recall narrow % |
|---|---|---|---:|
| 10 eras, k=60 | 3,977,599 | 333 | 98.41 |
| 10 eras, k=40 | 3,501,592 | 225 | 91.67 |
| 10 eras, k=30 | 3,175,111 | 170 | 85.04 |
| 10 eras, k=20 | 2,732,761 | 120 | 75.21 |

The limit stays 60 at all zooms. A limit that changes with the zoom can only rise (`falling_limit_breaks_monotone`); there is no measured speed problem that a lower limit at low zoom would solve.

## Old and new rule, against the promise for the new eras (`builder/examples/thin_audit.rs`)

| Zoom | Top places | Missing, earlier | Missing, new | Kept, earlier | Kept, new | Biggest tile, earlier | Biggest tile, new |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0 | 2,048 | 63 | 0 | 830 | 883 | 292 | 345 |
| 1 | 6,598 | 412 | 0 | 2,146 | 2,370 | 317 | 367 |
| 2 | 14,920 | 1,362 | 0 | 4,695 | 5,310 | 331 | 384 |
| 3 | 36,159 | 3,727 | 0 | 10,397 | 11,989 | 291 | 357 |
| 4 | 87,774 | 8,815 | 0 | 23,238 | 27,154 | 280 | 347 |
| 5 | 197,326 | 17,646 | 0 | 51,008 | 59,042 | 270 | 375 |
| 6 | 422,030 | 32,165 | 0 | 110,392 | 124,423 | 297 | 360 |
| 7 | 836,275 | 47,477 | 0 | 228,127 | 248,798 | 256 | 374 |
| 8 | 1,452,077 | 58,932 | 0 | 429,834 | 456,334 | 250 | 351 |
| 9 | 2,164,459 | 59,074 | 0 | 728,961 | 754,091 | 252 | 333 |
| 10 | 2,834,166 | 55,007 | 0 | 1,080,429 | 1,102,255 | 206 | 303 |
| 11 | 3,206,207 | 44,752 | 0 | 1,274,623 | 1,291,769 | 213 | 300 |
| All | | **329,432** | **0** | | | | |

Most of the earlier "missing" count is because the earlier code did not have these eras, so it is not a fair measure of the inheritance rule alone. With the 10-era promise alone, the earlier rule missed 89,977 places.

This table is before the rule that a future item holds no place; 236 items start after 2026, 2 of them more than a few centuries on. With that rule the size is 301,881,720 bytes.

The size of all archives goes from 296,462,069 to 302,056,192 bytes (+1.9 %). The proved limit of a tile is 1,500 items; the biggest real tile has 384.

## Marker overlap (`builder/examples/overlap_audit.rs`)

10-era run, Earth. The centre of a marker lies under a stronger marker of a shared era: 29.5 % at zoom 0, 25 % at zoom 5, 6.6 % at zoom 11. Within 1 px of it: 12.7 % at zoom 0, 15.1 % at zoom 5, 3.3 % at zoom 11.

No change was made. Features are drawn in tile order, importance first, thus a smaller marker paints above a stronger marker and stays visible (from the code; not checked in a browser). The spider wheel reaches stacked markers. `visible_top_not_monotone` proves that a promise about visible markers cannot have nested tiles, so it costs extra items.

## The compiled Lean step

`builder tiles --verified-thin <proofs/.lake/build/bin/thin>` takes the keep decision from the Lean code that `fast_mem_iff` proves. On the real data, all 36 archives are byte-identical to the Rust build. Time: 31 s against 17 s.

Load and era-change times were not measured for this change.