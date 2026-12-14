use std::path::{Path, PathBuf};

use builder::extract::{self, ExtractOptions, Outcome};
use builder::store;
use builder::tiles::{self, TilesOptions};

fn manifest(file: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(file)
}

#[test]
fn real_sample_builds() {
    let dir = tempfile::tempdir().unwrap();
    let items = dir.path().join("items.parquet");
    let Outcome::Done(report) = extract::run(&ExtractOptions {
        dump: manifest("tests/fixtures/sample-dump.json"),
        out: items.clone(),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        part_lines: 10_000,
        resume: false,
        classify_only: false,
        stop_after_parts: None,
    })
    .unwrap() else {
        panic!("expected Done")
    };
    assert_eq!(report.counts.bad_json, 0);
    assert!(report.counts.items_kept >= 30, "{:?}", report.counts);
    for globe in ["earth", "moon", "mars"] {
        assert!(report.per_globe.get(globe).copied().unwrap_or(0) > 0, "no {globe} items: {:?}", report.per_globe);
    }
    let all = store::read_items(&items).unwrap();
    assert!(all.iter().any(|i| i.start_year.is_some_and(|y| y < 0)), "no BCE item");
    assert!(all.iter().any(|i| i.start_year.is_none()), "no undated item");

    let entries = tiles::run(&TilesOptions {
        items,
        out_dir: dir.path().join("tiles"),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        max_zoom: 12,
        limit: 200,
        current_year: 2026,
        verified_thin: None,
    })
    .unwrap();
    assert_eq!(entries[0].slug, "earth");
    assert!(entries.iter().all(|e| dir.path().join("tiles").join(&e.file).exists()));
}
