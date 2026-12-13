//! `builder db`: the search database as SQL files (schema, batched INSERTs, batched FTS inserts).

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::fs;
use std::path::PathBuf;

use anyhow::{Context, Result, bail};
use serde::Serialize;
use unicode_normalization::UnicodeNormalization;

use crate::config::Globes;
use crate::model::Item;
use crate::store;

/// Rows that one `items-NNNN.sql` or one FTS statement holds at most.
pub const FILE_ROWS: usize = 50_000;
/// A statement stays below this size (D1 allows 100,000 bytes for each statement).
pub const STMT_BYTES: usize = 90_000;

const SCHEMA: &str = "\
DROP TABLE IF EXISTS items_fts;
DROP TABLE IF EXISTS items;
CREATE TABLE items (
  rid   INTEGER PRIMARY KEY,
  qid   INTEGER NOT NULL UNIQUE,
  globe TEXT    NOT NULL,
  label TEXT    NOT NULL,
  title TEXT,
  norm  TEXT    NOT NULL,
  lat   REAL    NOT NULL,
  lon   REAL    NOT NULL,
  s     INTEGER,
  e     INTEGER,
  g     INTEGER NOT NULL,
  i     INTEGER NOT NULL
);
CREATE INDEX items_globe_norm ON items (globe, norm, rid);
CREATE VIRTUAL TABLE items_fts USING fts5(
  label, title, globe,
  content='items', content_rowid='rid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
";

pub struct DbOptions {
    pub items: PathBuf,
    pub out_dir: PathBuf,
    pub globes: PathBuf,
    /// Rows for each INSERT statement.
    pub batch: usize,
}

#[derive(Serialize, Debug, Clone)]
pub struct DbReport {
    pub items: u64,
    pub files: Vec<String>,
    pub by_globe: BTreeMap<String, u64>,
}

/// Same as `normalizeQuery` in `web/src/search.js`: NFD, no combining marks U+0300..U+036F, lower case, trim.
pub fn normalize(text: &str) -> String {
    let s: String = text.nfd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)).collect();
    s.to_lowercase().trim().to_string()
}

fn quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// A real with at most 5 decimals and no trailing zeros.
fn real(x: f64) -> String {
    let s = format!("{x:.5}");
    let s = s.trim_end_matches('0');
    let s = if s.ends_with('.') { format!("{s}0") } else { s.to_string() };
    if s == "-0.0" { "0.0".to_string() } else { s }
}

fn opt_int(v: Option<i32>) -> String {
    v.map_or_else(|| "NULL".to_string(), |n| n.to_string())
}

fn row_sql(rid: usize, slug: &str, it: &Item) -> Result<String> {
    let g = it.group.with_context(|| format!("item Q{} has no group", it.qid))?;
    let title = if it.title == it.label { "NULL".to_string() } else { quote(&it.title) };
    let (s, e) = match it.start_year {
        Some(s) => (Some(s), it.end_year),
        None => (None, None),
    };
    Ok(format!(
        "({rid},{},{},{},{title},{},{},{},{},{},{g},{})",
        it.qid,
        quote(slug),
        quote(&it.label),
        quote(&normalize(&it.label)),
        real(it.lat),
        real(it.lon),
        opt_int(s),
        opt_int(e),
        it.importance
    ))
}

pub fn run(o: &DbOptions) -> Result<DbReport> {
    if o.batch == 0 {
        bail!("--batch must be at least 1");
    }
    let mut items = store::read_items(&o.items)?;
    if let Some(i) = items.iter().find(|i| i.group.is_none()) {
        bail!("item Q{} has no group ({} is not a final items file)", i.qid, o.items.display());
    }
    let globes = Globes::load(&o.globes)?;
    fs::create_dir_all(&o.out_dir)?;
    items.sort_by(|a, b| b.importance.cmp(&a.importance).then(a.qid.cmp(&b.qid)));

    let write = |name: &str, text: &str| -> Result<()> {
        let p = o.out_dir.join(name);
        fs::write(&p, text).with_context(|| format!("write {}", p.display()))
    };
    let mut files = vec!["schema.sql".to_string()];
    write("schema.sql", SCHEMA)?;

    let mut by_globe: BTreeMap<String, u64> = BTreeMap::new();
    let mut slugs: BTreeMap<u32, String> = BTreeMap::new();
    for (n, file_items) in items.chunks(FILE_ROWS).enumerate() {
        let mut text = String::new();
        let (mut in_stmt, mut stmt_bytes) = (0usize, 0usize);
        for (k, it) in file_items.iter().enumerate() {
            let rid = n * FILE_ROWS + k + 1;
            let slug = slugs.entry(it.globe).or_insert_with(|| globes.slug_and_name(it.globe).0);
            *by_globe.entry(slug.clone()).or_default() += 1;
            let row = row_sql(rid, slug, it)?;
            // Close the statement at the row cap, or before it would pass the byte cap.
            if in_stmt > 0 && (in_stmt == o.batch || stmt_bytes + row.len() + 4 > STMT_BYTES) {
                text.push_str(";\n");
                in_stmt = 0;
            }
            if in_stmt == 0 {
                text.push_str("INSERT INTO items VALUES\n");
                stmt_bytes = "INSERT INTO items VALUES\n;\n".len();
            }
            text.push_str(if in_stmt == 0 { " " } else { "," });
            text.push_str(&row);
            text.push('\n');
            stmt_bytes += row.len() + 2;
            in_stmt += 1;
        }
        if in_stmt > 0 {
            text.push_str(";\n");
        }
        let name = format!("items-{:04}.sql", n + 1);
        write(&name, &text)?;
        files.push(name);
    }

    let total = items.len();
    let mut text;
    for n in 0..total.div_ceil(FILE_ROWS) {
        let (a, b) = (n * FILE_ROWS + 1, ((n + 1) * FILE_ROWS).min(total));
        text = String::new();
        writeln!(
            text,
            "INSERT INTO items_fts(rowid, label, title, globe) SELECT rid, label, COALESCE(title, label), globe FROM items WHERE rid BETWEEN {a} AND {b};"
        )?;
        let name = format!("fts-{:04}.sql", n + 1);
        write(&name, &text)?;
        files.push(name);
    }

    let report = DbReport { items: total as u64, files, by_globe };
    write("report.json", &serde_json::to_string_pretty(&report)?)?;
    Ok(report)
}
