//! Counts the items whose dates no window of the site can show.
//! Run: cargo run --release --example date_audit -- <items.parquet>

use builder::store;

fn main() -> anyhow::Result<()> {
    let path = std::env::args().nth(1).expect("path of items.parquet");
    let all = store::read_items(std::path::Path::new(&path))?;
    let future: Vec<_> = all.iter().filter(|i| i.start_year.is_some_and(|s| s > 2026)).collect();
    let deep = all.iter().filter(|i| i.start_year.is_some() && i.end_year.or(i.start_year).is_some_and(|e| e < -1_000_000)).count();
    println!("items {}, start after 2026: {}, end before -1000000: {deep}", all.len(), future.len());
    let important = future.iter().filter(|i| i.importance >= 5).count();
    println!("start after 2026 with importance >= 5: {important}");
    let mut by_year = std::collections::BTreeMap::new();
    for i in &future {
        *by_year.entry(i.start_year.unwrap()).or_insert(0u32) += 1;
    }
    println!("{by_year:?}");
    for i in future.iter().take(8) {
        println!("Q{} {} s={:?} e={:?}", i.qid, i.title, i.start_year, i.end_year);
    }
    Ok(())
}
