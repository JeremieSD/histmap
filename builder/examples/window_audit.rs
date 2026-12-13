//! Measures the free slider windows on a real items.parquet, for many era partitions and limits.
//! Run: cargo run --release --example window_audit -- <items.parquet>
//!
//! The "recall" of a window is the part of its true top 60 (per tile) that the tiles hold.

use std::collections::HashMap;

use builder::partition::best_cuts;
use builder::project::{mercator, tile_of};
use builder::store;
use rayon::prelude::*;

const CURRENT: i32 = 2026;
const MAX_ZOOM: u8 = 12;
const WINDOW_TOP: u32 = 60;
const REQUIRED: [i32; 9] = [-1500, -499, 500, 1000, 1500, 1800, 1900, 1950, 2000];

/// `yearAt` of `web/src/timescale.js`.
fn year_at(pos: i32) -> i32 {
    const A: [(i32, i32); 8] =
        [(0, -2999), (150, -500), (300, 500), (450, 1000), (600, 1500), (750, 1800), (850, 1900), (1000, CURRENT)];
    for w in A.windows(2) {
        let ((p0, y0), (p1, y1)) = (w[0], w[1]);
        if pos <= p1 {
            return (f64::from(y0) + f64::from((y1 - y0) * (pos - p0)) / f64::from(p1 - p0)).round() as i32;
        }
    }
    CURRENT
}

#[derive(Clone, Copy)]
struct It {
    x: f64,
    y: f64,
    /// Inclusive dates; `dated` false means undated.
    s: i32,
    e: i32,
    dated: bool,
}

/// Cuts: sorted years, each the first year of a bucket. Buckets: (-inf, c0-1), [c0, c1-1], ..., [cn, inf).
/// Bucket 0 is undated; dated buckets are 1..
fn bucket_range(it: &It, cuts: &[i32]) -> (u16, u16) {
    if !it.dated {
        return (0, 0);
    }
    (1 + cuts.partition_point(|&c| c <= it.s) as u16, 1 + cuts.partition_point(|&c| c <= it.e) as u16)
}

fn min_zooms(items: &[It], order: &[u32], cuts: &[i32], limit: u32) -> Vec<u8> {
    let ranges: Vec<(u16, u16)> = items.iter().map(|i| bucket_range(i, cuts)).collect();
    let mut mz = vec![MAX_ZOOM; items.len()];
    for z in 0..MAX_ZOOM {
        let mut counts: HashMap<(u32, u32, u16), u32> = HashMap::new();
        for &o in order {
            let i = o as usize;
            let (tx, ty) = tile_of(items[i].x, items[i].y, z);
            let (a, b) = ranges[i];
            let mut fits = false;
            for e in a..=b {
                let c = counts.entry((tx, ty, e)).or_default();
                if *c < limit {
                    *c += 1;
                    fits = true;
                }
            }
            if fits && mz[i] == MAX_ZOOM {
                mz[i] = z;
            }
        }
    }
    mz
}

/// The cheapest `m` buckets by dynamic programming over slider positions. The cost of a bucket is (items that touch
/// it) x (slider positions inside it): how often a window ends inside it, times how many foreign items can compete.
fn dp_cuts(items: &[It], m: usize) -> Vec<i32> {
    let mut years: Vec<i32> = (0..=1000).map(year_at).chain(REQUIRED).collect();
    years.sort_unstable();
    years.dedup();
    let dated: Vec<&It> = items.iter().filter(|i| i.dated).collect();
    let mut starts: Vec<i32> = dated.iter().map(|i| i.s).collect();
    let mut ends: Vec<i32> = dated.iter().map(|i| i.e).collect();
    starts.sort_unstable();
    ends.sort_unstable();
    let touching = |a: i32, b: i32| (starts.partition_point(|&s| s <= b) - ends.partition_point(|&e| e < a)) as u64;
    let n = years.len();
    let required: Vec<usize> = REQUIRED.iter().map(|y| years.binary_search(y).unwrap()).collect();
    let cost = |a: usize, c: usize| {
        let hi = if c == n { CURRENT } else { years[c] - 1 };
        touching(years[a], hi) * (c - a) as u64
    };
    let (_, cuts) = best_cuts(n, m, cost, &required).expect("a partition");
    cuts.into_iter().map(|c| years[c]).collect()
}

fn next(s: &mut u64) -> u64 {
    *s = s.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
    *s >> 33
}

fn main() -> anyhow::Result<()> {
    let path = std::env::args().nth(1).expect("path of items.parquet");
    let all = store::read_items(std::path::Path::new(&path))?;
    let earth: Vec<_> = all.iter().filter(|i| i.globe == 2).collect();
    let items: Vec<It> = earth
        .iter()
        .map(|i| {
            let (x, y) = mercator(i.lon, i.lat);
            let (s, e) = match i.start_year {
                Some(s) => {
                    let e = i.end_year.unwrap_or(CURRENT.max(s));
                    (s.min(e), s.max(e))
                }
                None => (0, 0),
            };
            It { x, y, s, e, dated: i.start_year.is_some() }
        })
        .collect();
    let mut order: Vec<u32> = (0..items.len() as u32).collect();
    order.sort_by(|&a, &b| {
        let (a, b) = (earth[a as usize], earth[b as usize]);
        b.importance.cmp(&a.importance).then(a.qid.cmp(&b.qid))
    });
    println!("Earth items: {}", items.len());

    // The windows: slider positions, half of them narrow.
    let mut seed = 20261101;
    let windows: Vec<(i32, i32, bool)> = (0..200u32)
        .map(|w| {
            let a = (next(&mut seed) % 1001) as i32;
            let narrow = w % 2 == 0;
            let b = if narrow { (a + 1 + (next(&mut seed) % 60) as i32).min(1000) } else { (next(&mut seed) % 1001) as i32 };
            let (a, b) = (a.min(b), a.max(b));
            (year_at(a), year_at(b), narrow)
        })
        .collect();
    let zooms = [2u8, 4, 6, 8, 10];
    // The true top lists: (zoom, window, item).
    let places: Vec<(u8, u8, u32)> = windows
        .par_iter()
        .enumerate()
        .flat_map(|(w, &(from, to, _))| {
            let mut out = vec![];
            for &z in &zooms {
                let mut counts: HashMap<(u32, u32), u32> = HashMap::new();
                for &o in &order {
                    let it = &items[o as usize];
                    if it.dated && it.s <= to && it.e >= from {
                        let c = counts.entry(tile_of(it.x, it.y, z)).or_default();
                        if *c < WINDOW_TOP {
                            *c += 1;
                            out.push((z, w as u8, o));
                        }
                    }
                }
            }
            out
        })
        .collect();
    println!("Places in the true top lists: {}", places.len());

    let mut configs: Vec<(String, Vec<i32>, u32)> = vec![(
        "10 eras, k=60".to_string(),
        vec![-499, 500, 1000, 1500, 1800, 1900, 1950, 2000],
        60,
    )];
    println!("\nPartitions:");
    for m in [12usize, 16, 20, 24, 28, 32, 48, 63] {
        let cuts = dp_cuts(&items, m);
        println!("- {m} dated buckets: {cuts:?}");
        configs.push((format!("{m} buckets, k=60"), cuts, 60));
    }

    let results: Vec<String> = configs
        .par_iter()
        .map(|(name, cuts, k)| {
            let mz = min_zooms(&items, &order, cuts, *k);
            let mut per_zoom = [0u64; MAX_ZOOM as usize];
            for &z in &mz {
                if z < MAX_ZOOM {
                    per_zoom[z as usize] += 1;
                }
            }
            let mut sum = 0;
            let mut features = 0u64;
            for z in per_zoom {
                sum += z;
                features += sum;
            }
            let mut biggest = 0u64;
            for z in 0..MAX_ZOOM {
                let mut sizes: HashMap<(u32, u32), u64> = HashMap::new();
                for (i, it) in items.iter().enumerate() {
                    if mz[i] <= z {
                        *sizes.entry(tile_of(it.x, it.y, z)).or_default() += 1;
                    }
                }
                biggest = biggest.max(sizes.values().copied().max().unwrap_or(0));
            }
            let (mut hit, mut total) = (vec![0u64; windows.len()], vec![0u64; windows.len()]);
            for &(z, w, o) in &places {
                total[w as usize] += 1;
                if mz[o as usize] <= z {
                    hit[w as usize] += 1;
                }
            }
            let mut narrow = (0, 0);
            let mut wide = (0, 0);
            let mut worst = 1.0f64;
            for (w, win) in windows.iter().enumerate() {
                let t = if win.2 { &mut narrow } else { &mut wide };
                t.0 += hit[w];
                t.1 += total[w];
                if total[w] > 0 {
                    worst = worst.min(hit[w] as f64 / total[w] as f64);
                }
            }
            format!(
                "| {name} | {features} | {biggest} | {:.2} | {:.2} | {:.2} |",
                100.0 * narrow.0 as f64 / narrow.1.max(1) as f64,
                100.0 * wide.0 as f64 / wide.1.max(1) as f64,
                100.0 * worst
            )
        })
        .collect();
    println!("\n| config | features below zoom 12 | biggest tile | recall narrow % | recall wide % | worst window % |\n|---|---|---|---|---|---|");
    for r in results {
        println!("{r}");
    }
    Ok(())
}
