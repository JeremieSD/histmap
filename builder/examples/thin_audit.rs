//! Compares the earlier thinning rule and the optimal rule on a real items.parquet.
//! Run: cargo run --release --example thin_audit -- <items.parquet>

use std::collections::HashMap;

use builder::eras::{ERA_COUNT, era_mask};
use builder::project::{mercator, tile_of};
use builder::store;
use builder::thin::{ThinInput, min_zooms};

const MAX_ZOOM: u8 = 12;
const LIMIT: u32 = 60;
const TODAY_BIT: u8 = 24;

fn eras_of(mask: u32) -> impl Iterator<Item = u8> {
    (0..ERA_COUNT as u8).filter(move |e| mask & (1 << e) != 0)
}

/// The rule before 2026-11-01: items kept at the zoom before count first; then only kept items count.
fn old_min_zooms(items: &[ThinInput], order: &[usize]) -> Vec<u8> {
    let mut min_zoom = vec![MAX_ZOOM; items.len()];
    let mut kept = vec![false; items.len()];
    for z in 0..MAX_ZOOM {
        let mut counts: HashMap<(u32, u32, u8), u32> = HashMap::new();
        let tile = |i: usize| tile_of(items[i].x, items[i].y, z);
        for &i in order {
            if kept[i] {
                let (tx, ty) = tile(i);
                for e in eras_of(items[i].eras) {
                    *counts.entry((tx, ty, e)).or_default() += 1;
                }
            }
        }
        for &i in order {
            if kept[i] {
                continue;
            }
            let (tx, ty) = tile(i);
            if eras_of(items[i].eras).any(|e| counts.get(&(tx, ty, e)).copied().unwrap_or(0) < LIMIT) {
                kept[i] = true;
                min_zoom[i] = z;
                for e in eras_of(items[i].eras) {
                    *counts.entry((tx, ty, e)).or_default() += 1;
                }
            }
        }
    }
    min_zoom
}

/// The eight dated eras of the earlier code.
fn old_mask(start: Option<i32>, end: Option<i32>) -> u32 {
    const ERAS: [(i32, i32); 8] = [(i32::MIN, -500), (-499, 499), (500, 999), (1000, 1499), (1500, 1799), (1800, 1899), (1900, 1949), (1950, i32::MAX)];
    let Some(s) = start else { return 1 };
    let e = end.unwrap_or(2026.max(s));
    let (lo, hi) = (s.min(e), s.max(e));
    ERAS.iter().enumerate().filter(|(_, r)| lo <= r.1 && hi >= r.0).fold(0, |m, (i, _)| m | 1 << (i + 1))
}

#[derive(Default, Clone)]
struct Row {
    kept: u64,
    biggest_tile: u64,
    missing: u64,
    missing_today: u64,
    /// Places in a top list at this zoom.
    places: u64,
}

/// `rows[z]`: what a result holds at zoom z, measured against the promise for the new eras.
fn measure(rows: &mut [Row], items: &[ThinInput], order: &[usize], min_zoom: &[u8]) {
    for z in 0..MAX_ZOOM {
        let row = &mut rows[z as usize];
        let mut counts: HashMap<(u32, u32, u8), u32> = HashMap::new();
        let mut sizes: HashMap<(u32, u32), u64> = HashMap::new();
        for &i in order {
            let (tx, ty) = tile_of(items[i].x, items[i].y, z);
            let kept = min_zoom[i] <= z;
            if kept {
                row.kept += 1;
                *sizes.entry((tx, ty)).or_default() += 1;
            }
            for e in eras_of(items[i].eras) {
                let c = counts.entry((tx, ty, e)).or_default();
                if *c < LIMIT {
                    *c += 1;
                    row.places += 1;
                    if !kept {
                        row.missing += 1;
                        if e == TODAY_BIT {
                            row.missing_today += 1;
                        }
                    }
                }
            }
        }
        row.biggest_tile = row.biggest_tile.max(sizes.values().copied().max().unwrap_or(0));
    }
}

fn print(name: &str, rows: &[Row]) {
    println!("\n## {name}\n\n| zoom | kept items | biggest tile | top places | missing | of these, 2000+ |\n|---|---|---|---|---|---|");
    for (z, r) in rows.iter().enumerate() {
        println!("| {z} | {} | {} | {} | {} | {} |", r.kept, r.biggest_tile, r.places, r.missing, r.missing_today);
    }
    let sum: u64 = rows.iter().map(|r| r.missing).sum();
    println!("\nMissing in all zooms: {sum}.");
}

fn main() -> anyhow::Result<()> {
    let path = std::env::args().nth(1).expect("path of items.parquet");
    let all = store::read_items(std::path::Path::new(&path))?;
    println!("Items: {}", all.len());
    let mut by_globe: HashMap<u32, Vec<(ThinInput, u32)>> = HashMap::new();
    for i in &all {
        let (x, y) = mercator(i.lon, i.lat);
        by_globe.entry(i.globe).or_default().push((
            ThinInput { x, y, importance: i.importance, qid: i.qid, eras: era_mask(i.start_year, i.end_year, 2026) },
            old_mask(i.start_year, i.end_year),
        ));
    }
    let mut old = vec![Row::default(); MAX_ZOOM as usize];
    let mut opt = vec![Row::default(); MAX_ZOOM as usize];
    for pairs in by_globe.values() {
        let items: Vec<ThinInput> = pairs.iter().map(|p| p.0).collect();
        let items = &items;
        let mut order: Vec<usize> = (0..items.len()).collect();
        order.sort_by(|&a, &b| items[b].importance.cmp(&items[a].importance).then(items[a].qid.cmp(&items[b].qid)));
        let old_items: Vec<ThinInput> = pairs.iter().map(|p| ThinInput { eras: p.1, ..p.0 }).collect();
        measure(&mut old, items, &order, &old_min_zooms(&old_items, &order));
        measure(&mut opt, items, &order, &min_zooms(items, MAX_ZOOM, LIMIT));
    }
    print("Earlier rule, earlier eras", &old);
    print("Optimal rule, new eras", &opt);
    Ok(())
}
