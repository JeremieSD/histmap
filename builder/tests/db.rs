use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use builder::db::{self, DbOptions, DbReport};
use builder::model::Item;
use builder::store::{self, Stage};

fn manifest(file: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(file)
}

#[derive(Debug, PartialEq, Clone)]
enum V {
    Null,
    Int(i64),
    Real(f64),
    Text(String),
}

/// Parses `(v,v,...),(v,...)` after `VALUES`, up to the final `;`.
fn parse_rows(sql: &str) -> Vec<Vec<V>> {
    let body = sql.trim().strip_prefix("INSERT INTO items VALUES").expect("INSERT prefix");
    let body = body.trim().strip_suffix(';').expect("ends with ;");
    let ch: Vec<char> = body.chars().collect();
    let (mut rows, mut i) = (Vec::new(), 0);
    while i < ch.len() {
        match ch[i] {
            '(' => {
                let mut row = Vec::new();
                i += 1;
                loop {
                    if ch[i] == '\'' {
                        let mut s = String::new();
                        i += 1;
                        loop {
                            if ch[i] == '\'' {
                                if ch.get(i + 1) == Some(&'\'') {
                                    s.push('\'');
                                    i += 2;
                                    continue;
                                }
                                i += 1;
                                break;
                            }
                            s.push(ch[i]);
                            i += 1;
                        }
                        row.push(V::Text(s));
                    } else {
                        let st = i;
                        while ch[i] != ',' && ch[i] != ')' {
                            i += 1;
                        }
                        let t: String = ch[st..i].iter().collect();
                        row.push(if t == "NULL" {
                            V::Null
                        } else if let Ok(n) = t.parse::<i64>() {
                            V::Int(n)
                        } else {
                            V::Real(t.parse().unwrap())
                        });
                    }
                    if ch[i] == ',' {
                        i += 1;
                    } else {
                        i += 1;
                        break;
                    }
                }
                rows.push(row);
            }
            _ => i += 1,
        }
    }
    rows
}

fn item(qid: u32, label: &str, title: &str, imp: u16, s: Option<i32>, e: Option<i32>, globe: u32) -> Item {
    Item {
        qid,
        title: title.into(),
        label: label.into(),
        lat: 48.123456789,
        lon: -2.5,
        globe,
        start_year: s,
        end_year: e,
        p31: vec![],
        group: Some(3),
        importance: imp,
    }
}

fn build(items: &[Item], batch: usize) -> (tempfile::TempDir, PathBuf, DbReport) {
    let dir = tempfile::tempdir().unwrap();
    let parquet = dir.path().join("items.parquet");
    store::write_items(&parquet, Stage::Final, items).unwrap();
    let out = dir.path().join("db");
    let report =
        db::run(&DbOptions { items: parquet, out_dir: out.clone(), globes: manifest("globes.toml"), batch }).unwrap();
    (dir, out, report)
}

fn all_rows(out: &Path, report: &DbReport) -> Vec<Vec<V>> {
    report
        .files
        .iter()
        .filter(|f| f.starts_with("items-"))
        .flat_map(|f| statements(&std::fs::read_to_string(out.join(f)).unwrap()))
        .flat_map(|st| parse_rows(&st))
        .collect()
}

/// Splits a file into statements (a `;` at the end of a line ends one).
fn statements(sql: &str) -> Vec<String> {
    sql.split_inclusive(";\n").map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect()
}

fn text(v: &V) -> &str {
    match v {
        V::Text(s) => s,
        o => panic!("{o:?}"),
    }
}

#[test]
fn db_rows_match_tile_values() {
    let items = vec![
        item(10, "Alpha", "Alpha", 50, Some(-300), Some(100), 2),
        item(11, "Beta", "Beta Kingdom", 40, Some(1200), None, 2),
        item(12, "Gamma", "Gamma", 30, None, None, 405),
    ];
    let (_d, out, report) = build(&items, 2000);
    let rows = all_rows(&out, &report);
    assert_eq!(rows.len(), 3);
    let globes = builder::config::Globes::load(&manifest("globes.toml")).unwrap();
    for r in &rows {
        assert_eq!(r.len(), 12);
        let V::Int(qid) = r[1] else { panic!() };
        let it = items.iter().find(|i| i.qid as i64 == qid).unwrap();
        assert_eq!(text(&r[2]), globes.slug_and_name(it.globe).0);
        assert_eq!(text(&r[3]), it.label);
        if it.title == it.label {
            assert_eq!(r[4], V::Null);
        } else {
            assert_eq!(text(&r[4]), it.title);
        }
        assert_eq!(r[8], it.start_year.map_or(V::Null, |s| V::Int(s as i64)));
        let e = if it.start_year.is_some() { it.end_year } else { None };
        assert_eq!(r[9], e.map_or(V::Null, |s| V::Int(s as i64)));
        assert_eq!(r[10], V::Int(3));
        assert_eq!(r[11], V::Int(it.importance as i64));
        assert_eq!(r[6], V::Real(48.12346));
    }
    assert_eq!(report.items, 3);
    assert_eq!(report.by_globe.values().sum::<u64>(), 3);
    assert!(report.files.contains(&"schema.sql".to_string()));
    assert!(out.join("report.json").exists());
    let _: BTreeMap<String, u64> = report.by_globe.clone();
}

#[test]
fn db_end_is_null_without_start() {
    let (_d, out, report) = build(&[item(1, "A", "A", 1, None, Some(5), 2)], 2000);
    let rows = all_rows(&out, &report);
    assert_eq!(rows[0][8], V::Null);
    assert_eq!(rows[0][9], V::Null);
}

#[test]
fn db_rid_is_importance_order() {
    let items = vec![
        item(30, "C", "C", 10, None, None, 2),
        item(20, "B", "B", 90, None, None, 2),
        item(10, "A", "A", 90, None, None, 2),
        item(40, "D", "D", 99, None, None, 2),
    ];
    let (_d, out, report) = build(&items, 2000);
    let rows = all_rows(&out, &report);
    let order: Vec<(i64, i64)> = rows
        .iter()
        .map(|r| match (&r[0], &r[1]) {
            (V::Int(a), V::Int(b)) => (*a, *b),
            _ => panic!(),
        })
        .collect();
    assert_eq!(order, vec![(1, 40), (2, 10), (3, 20), (4, 30)]);
}

#[test]
fn db_norm_strips_accents() {
    assert_eq!(db::normalize("Château d'If"), "chateau d'if");
    assert_eq!(db::normalize("Ōsaka"), "osaka");
    assert_eq!(db::normalize("  Zürich "), "zurich");
    let (_d, out, report) = build(&[item(1, "Ōsaka", "Ōsaka", 1, None, None, 2)], 2000);
    assert_eq!(text(&all_rows(&out, &report)[0][5]), "osaka");
}

#[test]
fn db_files_split() {
    let items: Vec<Item> = (1..=5).map(|q| item(q, "X", "X", 100 - q as u16, None, None, 2)).collect();
    let (_d, out, report) = build(&items, 2);
    let sql = std::fs::read_to_string(out.join("items-0001.sql")).unwrap();
    assert_eq!(sql.matches("INSERT INTO items VALUES").count(), 3);
    assert_eq!(report.files, vec!["schema.sql", "items-0001.sql", "fts-0001.sql"]);
    let fts = std::fs::read_to_string(out.join("fts-0001.sql")).unwrap();
    assert!(fts.contains("BETWEEN 1 AND 5"), "{fts}");
    assert!(fts.contains("INSERT INTO items_fts(rowid, label, title, globe) SELECT rid, label, COALESCE(title, label), globe FROM items"));
    assert_eq!(parse_rows_all(&sql), 5);
}

fn parse_rows_all(sql: &str) -> usize {
    statements(sql).iter().map(|st| parse_rows(st).len()).sum()
}

#[test]
fn db_quotes_escaped() {
    let (_d, out, report) = build(&[item(1, "O'Brien's Tower", "O'Brien's Tower", 1, None, None, 2)], 2000);
    let sql = std::fs::read_to_string(out.join("items-0001.sql")).unwrap();
    assert!(sql.contains("'O''Brien''s Tower'"), "{sql}");
    assert_eq!(text(&all_rows(&out, &report)[0][3]), "O'Brien's Tower");
}

#[test]
fn db_schema_is_written() {
    let (_d, out, _r) = build(&[item(1, "A", "A", 1, None, None, 2)], 2000);
    let s = std::fs::read_to_string(out.join("schema.sql")).unwrap();
    assert!(s.contains("label, title, globe,\n"));
    assert!(!s.contains("UNINDEXED"));
    assert!(s.contains("CREATE INDEX items_globe_norm ON items (globe, norm, rid);"));
}

#[test]
fn db_missing_group_is_error() {
    let mut it = item(1, "A", "A", 1, None, None, 2);
    it.group = None;
    let dir = tempfile::tempdir().unwrap();
    let parquet = dir.path().join("items.parquet");
    store::write_items(&parquet, Stage::Part, &[it]).unwrap();
    let r = db::run(&DbOptions {
        items: parquet,
        out_dir: dir.path().join("db"),
        globes: manifest("globes.toml"),
        batch: 10,
    });
    assert!(r.is_err());
}

#[test]
fn db_statements_stay_under_byte_cap() {
    let long = "L".repeat(1000);
    let items: Vec<Item> =
        (1..=300).map(|q| item(q, &format!("{long}{q}"), &format!("{long}{q}"), 1000 - q as u16, None, None, 2)).collect();
    let (_d, out, report) = build(&items, 2000);
    let mut stmts = 0;
    for f in report.files.iter().filter(|f| f.starts_with("items-")) {
        for st in statements(&std::fs::read_to_string(out.join(f)).unwrap()) {
            assert!(st.len() < 100_000, "{} bytes", st.len());
            stmts += 1;
        }
    }
    assert!(stmts >= 3, "byte cap did not split: {stmts}");
    assert_eq!(all_rows(&out, &report).len(), 300);
}

fn many(n: u32) -> Vec<Item> {
    (1..=n).map(|q| item(q, "X", "X", 1, None, None, 2)).collect()
}

#[test]
fn db_split_at_exactly_50000() {
    let (_d, out, report) = build(&many(50_000), 2000);
    assert_eq!(report.files, vec!["schema.sql", "items-0001.sql", "fts-0001.sql"]);
    let fts = std::fs::read_to_string(out.join("fts-0001.sql")).unwrap();
    assert!(fts.contains("BETWEEN 1 AND 50000;"), "{fts}");
}

#[test]
fn db_split_at_50001() {
    let (_d, out, report) = build(&many(50_001), 2000);
    assert_eq!(
        report.files,
        vec!["schema.sql", "items-0001.sql", "items-0002.sql", "fts-0001.sql", "fts-0002.sql"]
    );
    let rows = parse_rows(&statements(&std::fs::read_to_string(out.join("items-0002.sql")).unwrap())[0]);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0][0], V::Int(50_001));
    let fts = std::fs::read_to_string(out.join("fts-0002.sql")).unwrap();
    assert!(fts.contains("BETWEEN 50001 AND 50001;"), "{fts}");
}

#[test]
fn db_empty_input_writes_schema_and_report_only() {
    let (_d, out, report) = build(&[], 2000);
    assert_eq!(report.items, 0);
    assert_eq!(report.files, vec!["schema.sql"]);
    assert!(out.join("report.json").exists());
    assert!(!out.join("items-0001.sql").exists());
}
