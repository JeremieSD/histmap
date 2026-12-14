mod common;

use std::path::{Path, PathBuf};

use builder::extract::{self, ExtractOptions};
use builder::project::{mercator, tile_of};
use builder::testutil::write_synthetic_dump;
use builder::tiles::{self, GlobeEntry, GroupEntry, TilesOptions};
use common::{decode, int, read_tile, string};

fn manifest(file: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(file)
}

/// Runs extract + tiles on the synthetic dump. Returns (tempdir, tiles dir).
fn build() -> (tempfile::TempDir, PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let items = dir.path().join("items.parquet");
    extract::run(&ExtractOptions {
        dump,
        out: items.clone(),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        part_lines: 4,
        resume: false,
        classify_only: false,
        stop_after_parts: None,
    })
    .unwrap();
    let out_dir = dir.path().join("tiles");
    tiles::run(&TilesOptions {
        items,
        out_dir: out_dir.clone(),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        max_zoom: 12,
        limit: 200,
        current_year: 2026,
        verified_thin: None,
    })
    .unwrap();
    (dir, out_dir)
}

#[test]
fn globes_json_contract() {
    let (_dir, out) = build();
    let globes: Vec<GlobeEntry> = serde_json::from_slice(&std::fs::read(out.join("globes.json")).unwrap()).unwrap();
    let rows: Vec<(u32, &str, &str, u64, &str)> =
        globes.iter().map(|g| (g.qid, g.slug.as_str(), g.name.as_str(), g.count, g.file.as_str())).collect();
    assert_eq!(rows, vec![
        (2, "earth", "Earth", 5, "earth.pmtiles"),
        (111, "mars", "Mars", 1, "mars.pmtiles"),
        (405, "moon", "Moon", 1, "moon.pmtiles"),
    ]);
    for g in &globes {
        assert!(out.join(&g.file).exists(), "{}", g.file);
    }
    let groups: Vec<GroupEntry> = serde_json::from_slice(&std::fs::read(out.join("groups.json")).unwrap()).unwrap();
    assert_eq!(groups.len(), 11);
    assert_eq!((groups[0].index, groups[0].id.as_str()), (0, "settlements"));
    assert_eq!((groups[10].index, groups[10].id.as_str()), (10, "other"));
}

#[test]
fn earth_tiles_have_expected_features() {
    let (_dir, out) = build();
    let bytes = read_tile(&out.join("earth.pmtiles"), 0, 0, 0).expect("z0 tile");
    let layers = decode(&bytes);
    assert_eq!(layers.len(), 1);
    let (name, feats) = &layers[0];
    assert_eq!(name, "items");
    let mut qids: Vec<i64> = feats.iter().map(|f| int(f, "qid").unwrap()).collect();
    qids.sort();
    assert_eq!(qids, vec![1001, 1002, 1007, 1008, 1009]);
    let f = |q: i64| feats.iter().find(|f| int(f, "qid") == Some(q)).unwrap();

    let battle = f(1001);
    assert_eq!((int(battle, "s"), int(battle, "e"), int(battle, "u")), (Some(-489), Some(-489), None));
    assert_eq!((int(battle, "g"), int(battle, "i")), (Some(1), Some(3)));
    assert_eq!(string(battle, "title").as_deref(), Some("Battle of Testmarathon"));
    assert_eq!(string(battle, "label"), None); // same as title → not written

    let castle = f(1002);
    assert_eq!((int(castle, "s"), int(castle, "e")), (Some(1200), None));
    assert_eq!(string(castle, "label").as_deref(), Some("Ōsaka Testcastle"));

    let unknown = f(1007);
    assert_eq!((int(unknown, "u"), int(unknown, "s"), int(unknown, "g")), (Some(1), None, Some(10)));
}

#[test]
fn max_zoom_tile_contains_item() {
    let (_dir, out) = build();
    let (x, y) = mercator(23.978, 38.118);
    let (tx, ty) = tile_of(x, y, 12);
    let bytes = read_tile(&out.join("earth.pmtiles"), 12, tx, ty).expect("z12 tile");
    let feats = &decode(&bytes)[0].1;
    assert_eq!(feats.len(), 1);
    assert_eq!(int(&feats[0], "qid"), Some(1001));
}

#[test]
fn other_globes_have_their_items() {
    let (_dir, out) = build();
    let moon = decode(&read_tile(&out.join("moon.pmtiles"), 0, 0, 0).unwrap());
    let f = &moon[0].1[0];
    assert_eq!((int(f, "qid"), int(f, "g"), int(f, "u")), (Some(1003), Some(9), Some(1)));
    let mars = decode(&read_tile(&out.join("mars.pmtiles"), 0, 0, 0).unwrap());
    assert_eq!(int(&mars[0].1[0], "qid"), Some(1004));
}

#[test]
fn part_file_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("part.parquet");
    let item = builder::model::Item {
        qid: 1, title: "t".into(), label: "t".into(), lat: 0.0, lon: 0.0, globe: 2,
        start_year: None, end_year: None, p31: vec![], group: None, importance: 0,
    };
    builder::store::write_items(&path, builder::store::Stage::Part, &[item]).unwrap();
    let err = tiles::run(&TilesOptions {
        items: path,
        out_dir: dir.path().join("t"),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        max_zoom: 12,
        limit: 200,
        current_year: 2026,
        verified_thin: None,
    })
    .unwrap_err()
    .to_string();
    assert!(err.contains("group"), "{err}");
}

#[test]
fn bad_max_zoom_is_refused() {
    let (dir, _out) = build();
    let err = tiles::run(&TilesOptions {
        items: dir.path().join("items.parquet"),
        out_dir: dir.path().join("t23"),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        max_zoom: 23,
        limit: 200,
        current_year: 2026,
        verified_thin: None,
    })
    .unwrap_err()
    .to_string();
    assert!(err.contains("max-zoom"), "{err}");
}

#[test]
fn default_era_limit_is_60() {
    assert_eq!(tiles::DEFAULT_ERA_LIMIT, 60);
}
