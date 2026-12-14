//! Measures how many kept markers are hidden: the centre of a marker lies inside a more important marker that shares
//! an era with it. Uses the plain marker radius of `web/src/items-layer.js`.
//! Run: cargo run --release --example overlap_audit -- <items.parquet>

use std::collections::HashMap;

use builder::eras::era_mask;
use builder::project::mercator;
use builder::store;
use builder::thin::{ThinInput, min_zooms};
use rayon::prelude::*;

const MAX_ZOOM: u8 = 12;

fn radius(z: f64, importance: f64) -> f64 {
    const R: [(f64, f64, f64); 3] = [(0.0, 1.2, 3.0), (6.0, 2.5, 5.0), (12.0, 4.0, 9.0)];
    let (z0, a0, b0, z1, a1, b1) = if z < 6.0 { (R[0].0, R[0].1, R[0].2, R[1].0, R[1].1, R[1].2) } else { (R[1].0, R[1].1, R[1].2, R[2].0, R[2].1, R[2].2) };
    let t = (z - z0) / (z1 - z0);
    let (a, b) = (a0 + t * (a1 - a0), b0 + t * (b1 - b0));
    a + (importance.min(50.0) / 50.0) * (b - a)
}

fn main() -> anyhow::Result<()> {
    let path = std::env::args().nth(1).expect("path of items.parquet");
    let all = store::read_items(std::path::Path::new(&path))?;
    let earth: Vec<_> = all.iter().filter(|i| i.globe == 2).collect();
    let input: Vec<ThinInput> = earth
        .iter()
        .map(|i| {
            let (x, y) = mercator(i.lon, i.lat);
            ThinInput { x, y, importance: i.importance, qid: i.qid, eras: era_mask(i.start_year, i.end_year, 2026) }
        })
        .collect();
    let mz = min_zooms(&input, MAX_ZOOM, 60);
    let mut order: Vec<usize> = (0..input.len()).collect();
    order.sort_by(|&a, &b| input[b].importance.cmp(&input[a].importance).then(input[a].qid.cmp(&input[b].qid)));
    let rows: Vec<String> = (0..MAX_ZOOM)
        .into_par_iter()
        .map(|z| {
            let world = 512.0 * f64::from(1u32 << z);
            let cell = radius(f64::from(z), 50.0);
            let mut grid: HashMap<(i64, i64), Vec<usize>> = HashMap::new();
            let (mut kept, mut hidden, mut same_point) = (0u64, 0u64, 0u64);
            for &i in &order {
                if mz[i] > z {
                    continue;
                }
                kept += 1;
                let (px, py) = (input[i].x * world, input[i].y * world);
                let (cx, cy) = ((px / cell).floor() as i64, (py / cell).floor() as i64);
                let mut over = false;
                let mut same = false;
                for dx in -1..=1 {
                    for dy in -1..=1 {
                        if let Some(list) = grid.get(&(cx + dx, cy + dy)) {
                            for &j in list {
                                if input[j].eras & input[i].eras == 0 {
                                    continue;
                                }
                                let d = (input[j].x * world - px).hypot(input[j].y * world - py);
                                if d < radius(f64::from(z), f64::from(input[j].importance)) {
                                    over = true;
                                    if d < 1.0 {
                                        same = true;
                                    }
                                }
                            }
                        }
                    }
                }
                hidden += u64::from(over);
                same_point += u64::from(same);
                grid.entry((cx, cy)).or_default().push(i);
            }
            format!("| {z} | {kept} | {hidden} | {:.1} | {same_point} | {:.1} |", 100.0 * hidden as f64 / kept as f64, 100.0 * same_point as f64 / kept as f64)
        })
        .collect();
    println!("| zoom | kept | centre under a stronger marker | % | within 1 px of it | % |\n|---|---|---|---|---|---|");
    for r in rows {
        println!("{r}");
    }
    Ok(())
}
