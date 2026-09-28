# Plan A — histmap builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Rust command-line tool `builder`. `builder extract` reads the Wikidata JSON dump and writes `items.parquet`. `builder tiles` writes one PMTiles file for each globe, plus `globes.json` and `groups.json`.

**Architecture:** One Rust crate (library + binary) in `builder/`. Pure modules (`dates`, `entity`, `classify`, `eras`, `project`, `thin`) hold the rules from the spec and have unit tests. Pipeline modules (`extract`, `tiles`) connect them to files: a reader thread decompresses the dump, rayon parses lines in parallel, Stage A writes Parquet parts and a P279 edge file with a progress file for resume, Stage B classifies and writes the final Parquet. `tiles` projects items to Web Mercator, calculates a minimum zoom for each item (per-era thinning), encodes MVT tiles, and writes PMTiles.

**Tech Stack:** Rust 2024 (cargo 1.97.1, in WSL Ubuntu), serde/serde_json, memchr, flate2 (`zlib-rs` backend), rayon, arrow/parquet 60, mvt 0.15, pmtiles 0.24, clap 4, toml 1. Tests: cargo test, prost 0.14 + tokio + pmtiles reader (dev only). Scripts: Node.js 26 on Windows.

**Spec:** `docs/superpowers/specs/2026-09-28-histmap-design.md` (Sections 2–4, 6.1, 8.1, 10). Read the spec before you start.

## Global Constraints

- Rust exists **only in WSL**. Run every cargo command from Windows as:
  `wsl -e bash -lc 'cd /mnt/c/Users/Jerem/Projects/histmap/builder && CARGO_TARGET_DIR=$HOME/.cache/histmap-target cargo <ARGS>'`
  In this plan, `CARGO <ARGS>` means exactly that command.
- Run git from Windows: `git -C /c/Users/Jerem/Projects/histmap ...`. Every commit message ends with the line `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>` (after one empty line).
- Node scripts run on Windows: `node scripts/<name>.mjs` from `C:\Users\Jerem\Projects\histmap`.
- Stored years use astronomical numbering: year 0 = 1 BCE, −489 = 490 BCE. Dump years use historical numbering (no year 0): for y < 0, stored = y + 1.
- Latitude clamp: ±85.0°. Longitude range accepted: −180…360; values > 180 become value − 360.
- Earth globe QID = 2. A P625 value without `globe` is Earth.
- Group ids `natural`, `space`, `other` must exist in `groups.toml`.
- Tile contract (spec 4.2): one layer `items`, point features, properties `qid`, `title`, `label` (only if different from `title`), `s`, `e`, `g`, `i`, `u`. Zoom 0–12. At zoom 12 a tile keeps all its items.
- Era limit default: 200 items for each era for each tile. Part size default: 5 000 000 lines.
- The dump and all big outputs go into the WSL file system (`~/histmap-data/`), never into the repository.
- Do not add dependencies other than the ones in Task 1 `Cargo.toml`.

## Review Focus

1. Wikidata writes empty `labels`, `claims`, or `sitelinks` as `[]` (an empty JSON array), not `{}`. Such an item must still parse. → Task 2 test `empty_arrays_parse`.
2. An end year before the start year (bad data) must not make a negative range. Expected: end = start, and one bad date is counted. → Task 1 test `end_before_start_is_clamped`.
3. A P625 value without a `globe` key, or with longitude > 180, must give an Earth item with a normal longitude. → Task 2 test `coordinate_rules`.
4. A run that stops and then continues with `--resume` must give exactly the same `items.parquet` and counts as a run without a stop. → Task 6 test `resume_gives_same_output`.
5. Titles and labels with non-ASCII characters (for example `Ōsaka`) must survive Parquet and MVT unchanged. → Task 5 test `roundtrip_part_and_final`, Task 8 test `earth_tiles_have_expected_features`.

---

## File Structure

```
histmap/
  .gitattributes                 LF line endings for all text files
  .gitignore
  builder/
    Cargo.toml
    groups.toml                  type groups: id, name, colour, root class QIDs
    globes.toml                  globe QID → slug and name
    README.md                    how to run a full build (Task 9)
    src/
      main.rs                    CLI (clap): extract, tiles
      lib.rs                     module list
      model.rs                   Item, Counts, EARTH, MAX_LAT
      dates.rs                   time string → year, date rules
      entity.rs                  dump line → Item + P279 edges (serde, pre-filter, coordinates)
      testutil.rs                helpers that build dump lines (used by unit and integration tests)
      config.rs                  groups.toml, globes.toml
      classify.rs                P279 graph, group classification, globe rule
      store.rs                   Parquet read/write (part and final schema)
      extract.rs                 Stage A (stream, parts, resume), Stage B (classify), report
      eras.rs                    era bit mask, current year
      project.rs                 Web Mercator, tile coordinates
      thin.rs                    minimum zoom for each item (per-era limit)
      tiles.rs                   MVT encode, PMTiles write, globes.json, groups.json
    tests/
      common/mod.rs              MVT decoder (prost) and PMTiles tile reader for tests
      extract.rs                 integration: extract on the synthetic dump
      tiles.rs                   integration: extract + tiles on the synthetic dump
      sample.rs                  smoke test on the real sample fixture
      fixtures/sample-dump.json  ~60 real Wikidata items, trimmed (Task 9)
  scripts/
    verify-qids.mjs              checks the QIDs in groups.toml and globes.toml against Wikidata
    make-sample-fixture.mjs      makes tests/fixtures/sample-dump.json
```

---

### Task 0: Toolchain check (WSL)

**Files:** none.

- [ ] **Step 1: Check that a C linker exists in WSL**

Run: `wsl -e bash -lc 'command -v cc && cc --version | head -1'`
Expected: a path such as `/usr/bin/cc` and a gcc version line.

If there is no output: STOP. Ask the user to run this in a WSL terminal (it needs the sudo password):
`sudo apt update && sudo apt install -y build-essential pkg-config`
Then run Step 1 again.

- [ ] **Step 2: Check that a Rust program links**

Run: `wsl -e bash -lc 'cd ~ && rm -rf /tmp/hello-check && cargo new -q /tmp/hello-check && cd /tmp/hello-check && cargo run -q'`
Expected: `Hello, world!`

---

### Task 1: Crate scaffold and date rules

**Files:**
- Create: `.gitattributes`, `.gitignore`
- Create: `builder/Cargo.toml`, `builder/src/main.rs`, `builder/src/lib.rs`, `builder/src/dates.rs`

**Interfaces:**
- Produces (in `builder::dates`):
  - `pub struct TimeValue { pub time: String, pub precision: u8 }`
  - `pub enum YearOf { Year(i32), TooCoarse, Bad }`
  - `pub fn to_astronomical(h: i64) -> i64`
  - `pub fn parse_hist_year(time: &str) -> Option<i64>`
  - `pub fn year_of(v: &TimeValue) -> YearOf`
  - `pub struct DateClaims { pub p585, p571, p580, p1619, p582, p576: Option<TimeValue> }` (all `pub`, `Default`)
  - `pub struct Dates { pub start: Option<i32>, pub end: Option<i32>, pub bad_values: u32 }`
  - `pub fn resolve(c: &DateClaims) -> Dates`

- [ ] **Step 1: Write the repository files and the crate scaffold**

`.gitattributes`:
```
* text=auto eol=lf
*.png binary
*.pmtiles binary
*.parquet binary
```

`.gitignore`:
```
/builder/target/
node_modules/
*.parquet
*.pmtiles
*.work/
```

`builder/Cargo.toml`:
```toml
[package]
name = "builder"
version = "0.1.0"
edition = "2024"
publish = false

[dependencies]
anyhow = "1"
arrow = { version = "60", default-features = false }
clap = { version = "4.6", features = ["derive"] }
flate2 = { version = "1.1", default-features = false, features = ["zlib-rs"] }
memchr = "2.8"
mvt = "0.15"
parquet = { version = "60", default-features = false, features = ["arrow", "zstd"] }
pmtiles = { version = "0.24", default-features = false, features = ["write"] }
rayon = "1.12"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
toml = "1"

[dev-dependencies]
pmtiles = { version = "0.24", default-features = false, features = ["write", "mmap-async-tokio"] }
prost = "0.14"
tempfile = "3"
tokio = { version = "1", features = ["rt", "macros", "fs"] }

[profile.release]
debug = 1
```

`builder/src/lib.rs`:
```rust
//! histmap builder: Wikidata dump → items.parquet → PMTiles.

pub mod dates;
```

`builder/src/main.rs`:
```rust
fn main() {
    eprintln!("usage: builder <extract|tiles> [options]");
    std::process::exit(2);
}
```

- [ ] **Step 2: Write the failing tests in `builder/src/dates.rs`**

```rust
//! Wikidata time values → years in astronomical numbering (year 0 = 1 BCE).

#[cfg(test)]
mod tests {
    use super::*;

    fn tv(time: &str, precision: u8) -> TimeValue {
        TimeValue { time: time.to_string(), precision }
    }

    #[test]
    fn historical_to_astronomical() {
        assert_eq!(to_astronomical(-490), -489);
        assert_eq!(to_astronomical(-1), 0);
        assert_eq!(to_astronomical(1), 1);
        assert_eq!(to_astronomical(1850), 1850);
    }

    #[test]
    fn parses_signed_year_prefix() {
        assert_eq!(parse_hist_year("-0490-00-00T00:00:00Z"), Some(-490));
        assert_eq!(parse_hist_year("+1850-00-00T00:00:00Z"), Some(1850));
        assert_eq!(parse_hist_year("+2001-12-31T00:00:00Z"), Some(2001));
        assert_eq!(parse_hist_year("1850-01-01"), None);
        assert_eq!(parse_hist_year("+-01"), None);
        assert_eq!(parse_hist_year(""), None);
    }

    #[test]
    fn year_precision_and_finer() {
        assert_eq!(year_of(&tv("-0490-00-00T00:00:00Z", 9)), YearOf::Year(-489));
        assert_eq!(year_of(&tv("-0001-00-00T00:00:00Z", 9)), YearOf::Year(0));
        assert_eq!(year_of(&tv("+0001-00-00T00:00:00Z", 9)), YearOf::Year(1));
        assert_eq!(year_of(&tv("+1850-00-00T00:00:00Z", 11)), YearOf::Year(1850));
    }

    #[test]
    fn middle_year_examples_from_spec() {
        assert_eq!(year_of(&tv("+1801-00-00T00:00:00Z", 7)), YearOf::Year(1850));
        assert_eq!(year_of(&tv("+1800-00-00T00:00:00Z", 7)), YearOf::Year(1750));
        assert_eq!(year_of(&tv("-0450-00-00T00:00:00Z", 7)), YearOf::Year(-449));
        assert_eq!(year_of(&tv("+1995-00-00T00:00:00Z", 8)), YearOf::Year(1995));
        assert_eq!(year_of(&tv("+2000-00-00T00:00:00Z", 6)), YearOf::Year(1500));
        assert_eq!(year_of(&tv("-0455-00-00T00:00:00Z", 8)), YearOf::Year(-454));
    }

    #[test]
    fn coarse_and_bad_values() {
        assert_eq!(year_of(&tv("-13798000000-00-00T00:00:00Z", 3)), YearOf::TooCoarse);
        assert_eq!(year_of(&tv("+0000-00-00T00:00:00Z", 9)), YearOf::Bad);
        assert_eq!(year_of(&tv("abc", 9)), YearOf::Bad);
        assert_eq!(year_of(&tv("+1850-00-00T00:00:00Z", 15)), YearOf::Bad);
        assert_eq!(year_of(&tv("-13798000000-00-00T00:00:00Z", 9)), YearOf::Bad);
    }

    #[test]
    fn point_in_time_gives_same_end() {
        let d = resolve(&DateClaims { p585: Some(tv("-0490-09-00T00:00:00Z", 10)), ..Default::default() });
        assert_eq!(d, Dates { start: Some(-489), end: Some(-489), bad_values: 0 });
    }

    #[test]
    fn inception_without_end_is_open() {
        let d = resolve(&DateClaims { p571: Some(tv("+1200-00-00T00:00:00Z", 9)), ..Default::default() });
        assert_eq!(d, Dates { start: Some(1200), end: None, bad_values: 0 });
    }

    #[test]
    fn start_and_end_from_properties() {
        let d = resolve(&DateClaims {
            p571: Some(tv("+1801-00-00T00:00:00Z", 7)),
            p582: Some(tv("+1995-00-00T00:00:00Z", 8)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1850), end: Some(1995), bad_values: 0 });
    }

    #[test]
    fn end_before_start_is_clamped() {
        let d = resolve(&DateClaims {
            p571: Some(tv("+1900-00-00T00:00:00Z", 9)),
            p576: Some(tv("+1800-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1900), end: Some(1900), bad_values: 1 });
    }

    #[test]
    fn end_without_start_is_undated() {
        let d = resolve(&DateClaims { p582: Some(tv("+1900-00-00T00:00:00Z", 9)), ..Default::default() });
        assert_eq!(d, Dates { start: None, end: None, bad_values: 0 });
    }

    #[test]
    fn bad_first_value_falls_through_to_next_property() {
        let d = resolve(&DateClaims {
            p585: Some(tv("garbage", 9)),
            p571: Some(tv("+1500-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1500), end: None, bad_values: 1 });
    }

    #[test]
    fn coarse_point_in_time_is_skipped_without_error() {
        let d = resolve(&DateClaims {
            p585: Some(tv("-5000000-00-00T00:00:00Z", 3)),
            p571: Some(tv("+1500-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1500), end: None, bad_values: 0 });
    }
}
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `CARGO test dates`
Expected: compile errors (`cannot find type TimeValue`, `cannot find function year_of`, and others).

- [ ] **Step 4: Write the implementation above the test module in `builder/src/dates.rs`**

```rust
/// A Wikidata time value: the `time` string and the `precision` number.
#[derive(Debug, Clone, PartialEq)]
pub struct TimeValue {
    pub time: String,
    pub precision: u8,
}

/// The result of reading one time value.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum YearOf {
    Year(i32),
    /// Precision coarser than millennium (< 6). Ignored, not an error.
    TooCoarse,
    /// The value cannot be used: bad string, year 0, precision > 14, or out of i32 range.
    Bad,
}

/// Historical year (no year 0) → astronomical year (year 0 = 1 BCE).
pub fn to_astronomical(h: i64) -> i64 {
    if h < 0 { h + 1 } else { h }
}

/// Reads the signed year at the start of a time string. Same as the regex `^([+-]\d+)-`.
/// A date library is not used, because month and day can be `00`.
pub fn parse_hist_year(time: &str) -> Option<i64> {
    let sign = match time.as_bytes().first()? {
        b'+' => 1,
        b'-' => -1,
        _ => return None,
    };
    let rest = &time[1..];
    let end = rest.find('-')?;
    let digits = &rest[..end];
    if digits.is_empty() || !digits.bytes().all(|c| c.is_ascii_digit()) {
        return None;
    }
    Some(sign * digits.parse::<i64>().ok()?)
}

/// Year of one time value (spec 3.5), in astronomical numbering.
/// Decade, century and millennium precision give the middle year of the period.
pub fn year_of(v: &TimeValue) -> YearOf {
    if v.precision > 14 {
        return YearOf::Bad;
    }
    if v.precision < 6 {
        return YearOf::TooCoarse;
    }
    let Some(h) = parse_hist_year(&v.time) else { return YearOf::Bad };
    if h == 0 {
        return YearOf::Bad;
    }
    let a = h.abs();
    let m = match v.precision {
        8 => a / 10 * 10 + 5,
        7 => (a - 1) / 100 * 100 + 50,
        6 => (a - 1) / 1000 * 1000 + 500,
        _ => a,
    };
    match i32::try_from(to_astronomical(h.signum() * m)) {
        Ok(y) => YearOf::Year(y),
        Err(_) => YearOf::Bad,
    }
}

/// The date values of one item, already chosen by rank. `None` = the property is absent.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DateClaims {
    pub p585: Option<TimeValue>,
    pub p571: Option<TimeValue>,
    pub p580: Option<TimeValue>,
    pub p1619: Option<TimeValue>,
    pub p582: Option<TimeValue>,
    pub p576: Option<TimeValue>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Dates {
    pub start: Option<i32>,
    /// `None` with a start year means "open" (still exists).
    pub end: Option<i32>,
    /// Number of date values that could not be used, plus 1 if the end was before the start.
    pub bad_values: u32,
}

/// Returns the index and year of the first usable value.
fn first_year(vals: &[Option<&TimeValue>], bad: &mut u32) -> Option<(usize, i32)> {
    for (i, v) in vals.iter().enumerate() {
        if let Some(v) = v {
            match year_of(v) {
                YearOf::Year(y) => return Some((i, y)),
                YearOf::Bad => *bad += 1,
                YearOf::TooCoarse => {}
            }
        }
    }
    None
}

/// Start and end year of an item (spec 3.5).
pub fn resolve(c: &DateClaims) -> Dates {
    let mut bad = 0;
    let start = first_year(&[c.p585.as_ref(), c.p571.as_ref(), c.p580.as_ref(), c.p1619.as_ref()], &mut bad);
    let end = first_year(&[c.p582.as_ref(), c.p576.as_ref()], &mut bad).map(|(_, y)| y);
    let Some((source, s)) = start else {
        return Dates { start: None, end: None, bad_values: bad };
    };
    let mut e = match end {
        Some(e) => Some(e),
        None if source == 0 => Some(s), // P585 (point in time): end = start
        None => None,
    };
    if let Some(ev) = e {
        if ev < s {
            e = Some(s);
            bad += 1;
        }
    }
    Dates { start: Some(s), end: e, bad_values: bad }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `CARGO test dates`
Expected: `test result: ok. 12 passed`. The first build downloads and compiles the dependencies; it takes some minutes.

- [ ] **Step 6: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add .gitattributes .gitignore builder/Cargo.toml builder/Cargo.lock builder/src
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: crate scaffold and date rules

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Entity parsing (dump line → item and P279 edges)

**Files:**
- Create: `builder/src/model.rs`, `builder/src/entity.rs`, `builder/src/testutil.rs`
- Modify: `builder/src/lib.rs`

**Interfaces:**
- Consumes: `builder::dates::{TimeValue, DateClaims, resolve}`.
- Produces:
  - `builder::model::EARTH: u32 = 2`, `builder::model::MAX_LAT: f64 = 85.0`
  - `builder::model::Item { qid: u32, title: String, label: String, lat: f64, lon: f64, globe: u32, start_year: Option<i32>, end_year: Option<i32>, p31: Vec<u32>, group: Option<u8>, importance: u16 }` (all `pub`; `Debug, Clone, PartialEq`)
  - `builder::model::Counts { lines_read, candidates, bad_json, items_kept, no_coordinate, bad_coords, polar_clamped, bad_dates: u64 }` (all `pub`; `Debug, Default, Clone, PartialEq, Serialize, Deserialize`) with `pub fn add(&mut self, o: &Counts)`
  - `builder::entity::parse_qid(s: &str) -> Option<u32>`
  - `builder::entity::LineResult { pub item: Option<Item>, pub edges: Vec<(u32, u32)>, pub counts: Counts }`
  - `builder::entity::process_line(raw: &str) -> LineResult`
  - `builder::testutil::{stmt, snak_only, item_ref, coord, time, entity, property_line, synthetic_dump_lines, write_synthetic_dump}` (signatures in Step 1)

- [ ] **Step 1: Write `model.rs`, `testutil.rs`, and add the modules**

`builder/src/model.rs`:
```rust
use serde::{Deserialize, Serialize};

/// Wikidata QID of Earth. A coordinate without `globe` is on Earth.
pub const EARTH: u32 = 2;
/// Web Mercator limit used for all globes (spec 4.5).
pub const MAX_LAT: f64 = 85.0;

/// One geotagged item. `p31` is filled in Stage A; `group` in Stage B.
#[derive(Debug, Clone, PartialEq)]
pub struct Item {
    pub qid: u32,
    pub title: String,
    pub label: String,
    pub lat: f64,
    pub lon: f64,
    pub globe: u32,
    pub start_year: Option<i32>,
    pub end_year: Option<i32>,
    pub p31: Vec<u32>,
    pub group: Option<u8>,
    pub importance: u16,
}

/// Counters for the extract report (spec 3.7).
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
pub struct Counts {
    pub lines_read: u64,
    /// Lines that passed the substring pre-filter.
    pub candidates: u64,
    pub bad_json: u64,
    pub items_kept: u64,
    /// Items with an English article and P625, but no usable P625 value.
    pub no_coordinate: u64,
    pub bad_coords: u64,
    pub polar_clamped: u64,
    pub bad_dates: u64,
}

impl Counts {
    pub fn add(&mut self, o: &Counts) {
        self.lines_read += o.lines_read;
        self.candidates += o.candidates;
        self.bad_json += o.bad_json;
        self.items_kept += o.items_kept;
        self.no_coordinate += o.no_coordinate;
        self.bad_coords += o.bad_coords;
        self.polar_clamped += o.polar_clamped;
        self.bad_dates += o.bad_dates;
    }
}
```

`builder/src/testutil.rs` (used by unit tests and by the integration tests, so it is a normal module):
```rust
//! Helpers that build Wikidata dump lines for tests.
#![doc(hidden)]

use std::path::{Path, PathBuf};

use serde_json::{Map, Value, json};

/// A statement with a value.
pub fn stmt(prop: &str, value: Value, rank: &str) -> Value {
    json!({
        "mainsnak": {"snaktype": "value", "property": prop, "datavalue": {"value": value}},
        "type": "statement",
        "rank": rank
    })
}

/// A statement without a value (`snaktype` is "somevalue" or "novalue").
pub fn snak_only(prop: &str, snaktype: &str) -> Value {
    json!({"mainsnak": {"snaktype": snaktype, "property": prop}, "type": "statement", "rank": "normal"})
}

pub fn item_ref(q: u32) -> Value {
    json!({"entity-type": "item", "numeric-id": q, "id": format!("Q{q}")})
}

/// A globecoordinate value. `globe: None` leaves out the `globe` key.
pub fn coord(lat: f64, lon: f64, globe: Option<u32>) -> Value {
    let mut v = json!({"latitude": lat, "longitude": lon, "altitude": null, "precision": 0.0001});
    if let Some(g) = globe {
        v["globe"] = json!(format!("http://www.wikidata.org/entity/Q{g}"));
    }
    v
}

pub fn time(t: &str, precision: u8) -> Value {
    json!({
        "time": t, "timezone": 0, "before": 0, "after": 0, "precision": precision,
        "calendarmodel": "http://www.wikidata.org/entity/Q1985727"
    })
}

/// One item line. Empty labels, claims or sitelinks are written as `[]`, like the real dump.
pub fn entity(id: &str, label: Option<&str>, claims: Value, sitelinks: &[(&str, &str)]) -> String {
    let labels = match label {
        Some(l) => json!({"en": {"language": "en", "value": l}}),
        None => json!([]),
    };
    let sl: Map<String, Value> = sitelinks
        .iter()
        .map(|(site, title)| (site.to_string(), json!({"site": site, "title": title, "badges": []})))
        .collect();
    let sitelinks = if sl.is_empty() { json!([]) } else { Value::Object(sl) };
    let claims = if claims.as_object().is_some_and(Map::is_empty) { json!([]) } else { claims };
    json!({"type": "item", "id": id, "labels": labels, "claims": claims, "sitelinks": sitelinks}).to_string()
}

/// A property entity line (not an item). It contains "P279", so it passes the pre-filter.
pub fn property_line() -> String {
    json!({
        "type": "property", "id": "P279", "datatype": "wikibase-item",
        "labels": {"en": {"language": "en", "value": "subclass of"}},
        "claims": {"P279": [stmt("P279", json!({"entity-type": "property", "id": "P31"}), "normal")]}
    })
    .to_string()
}

/// The entity lines of the synthetic test dump (without "[" and "]"). Expected results are in
/// the Task 6 integration test.
pub fn synthetic_dump_lines() -> Vec<String> {
    let cal = |t: &str, p: u8| time(t, p);
    vec![
        // Battle, Earth, point in time 490 BCE. importance 3 (commonswiki is not a Wikipedia).
        entity("Q1001", Some("Battle of Testmarathon"), json!({
            "P625": [stmt("P625", coord(38.118, 23.978, Some(2)), "normal")],
            "P31": [stmt("P31", item_ref(178561), "normal")],
            "P585": [stmt("P585", cal("-0490-09-00T00:00:00Z", 10), "normal")]
        }), &[("enwiki", "Battle of Testmarathon"), ("frwiki", "Bataille"), ("dewiki", "Schlacht"), ("commonswiki", "Category:X")]),
        // Castle via subclass Q9001 → castle (Q23413). Open end. Label differs from title.
        entity("Q1002", Some("Ōsaka Testcastle"), json!({
            "P625": [stmt("P625", coord(34.687, 135.526, Some(2)), "normal")],
            "P31": [stmt("P31", item_ref(9001), "normal")],
            "P571": [stmt("P571", cal("+1200-00-00T00:00:00Z", 9), "normal")]
        }), &[("enwiki", "Osaka Test Castle")]),
        // Moon impact crater near the pole: clamped to −85, natural → space by globe rule.
        entity("Q1003", Some("Testcrater"), json!({
            "P625": [stmt("P625", coord(-89.9, 12.5, Some(405)), "normal")],
            "P31": [stmt("P31", item_ref(55818), "normal")]
        }), &[("enwiki", "Testcrater")]),
        // Mars mountain: preferred coordinate wins, deprecated ignored, longitude 350 → −10.
        entity("Q1004", Some("Test Mons"), json!({
            "P625": [
                stmt("P625", coord(1.0, 350.0, Some(111)), "normal"),
                stmt("P625", coord(18.65, 350.0, Some(111)), "preferred"),
                stmt("P625", coord(50.0, 10.0, Some(111)), "deprecated")
            ],
            "P31": [stmt("P31", item_ref(8502), "normal")]
        }), &[("enwiki", "Test Mons"), ("eswiki", "Test Mons")]),
        // P625 "somevalue": no coordinate.
        entity("Q1005", Some("No Coordinate Place"), json!({
            "P625": [snak_only("P625", "somevalue")]
        }), &[("enwiki", "No Coordinate Place")]),
        // No English article. The label is exactly "enwiki", so the line contains `"enwiki"`
        // and passes the pre-filter.
        entity("Q1006", Some("enwiki"), json!({
            "P625": [stmt("P625", coord(10.0, 10.0, Some(2)), "normal")]
        }), &[("dewiki", "Nur Deutsch")]),
        // Empty labels ([]), coordinate without globe key → Earth, unknown class → other.
        entity("Q1007", None, json!({
            "P625": [stmt("P625", coord(0.5, 0.5, None), "normal")],
            "P31": [stmt("P31", item_ref(7777), "normal")]
        }), &[("enwiki", "Unknown Thing")]),
        // End before start → end = start, one bad date.
        entity("Q1008", Some("Backwards Building"), json!({
            "P625": [stmt("P625", coord(53.35, -6.26, Some(2)), "normal")],
            "P31": [stmt("P31", item_ref(41176), "normal")],
            "P571": [stmt("P571", cal("+1900-00-00T00:00:00Z", 9), "normal")],
            "P576": [stmt("P576", cal("+1800-00-00T00:00:00Z", 9), "normal")]
        }), &[("enwiki", "Backwards Building")]),
        // Century and decade precision; deprecated date ignored; class depth 2.
        entity("Q1009", Some("Century Tower"), json!({
            "P625": [stmt("P625", coord(48.85, 2.35, Some(2)), "normal")],
            "P31": [stmt("P31", item_ref(9002), "normal")],
            "P571": [
                stmt("P571", cal("+1500-00-00T00:00:00Z", 9), "deprecated"),
                stmt("P571", cal("+1801-00-00T00:00:00Z", 7), "normal")
            ],
            "P582": [stmt("P582", cal("+1995-00-00T00:00:00Z", 8), "normal")]
        }), &[("enwiki", "Century Tower")]),
        // Class entities (no coordinate).
        entity("Q9001", Some("test castle kind"), json!({
            "P279": [stmt("P279", item_ref(23413), "normal")]
        }), &[]),
        entity("Q9002", Some("test tower kind"), json!({
            "P279": [
                stmt("P279", item_ref(9001), "normal"),
                stmt("P279", item_ref(178561), "deprecated")
            ]
        }), &[]),
        // Truncated JSON that passes the pre-filter.
        r#"{"type":"item","id":"Q1010","sitelinks":{"enwiki":{"title":"Broken"}},"claims":{"P625":["#.to_string(),
        property_line(),
    ]
}

/// Writes the synthetic dump in the real dump layout: "[", entity lines ending with ",", "]".
/// The file has 15 lines.
pub fn write_synthetic_dump(dir: &Path) -> PathBuf {
    let path = dir.join("synthetic-dump.json");
    let body = synthetic_dump_lines().join(",\n");
    std::fs::write(&path, format!("[\n{body}\n]\n")).expect("write synthetic dump");
    path
}
```

Replace `builder/src/lib.rs` with:
```rust
//! histmap builder: Wikidata dump → items.parquet → PMTiles.

pub mod dates;
pub mod entity;
pub mod model;
pub mod testutil;
```

- [ ] **Step 2: Write the failing tests in `builder/src/entity.rs`**

```rust
//! One dump line → an item (if it is geotagged with an English article) and its P279 edges.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::*;
    use serde_json::json;

    fn one(line: &str) -> LineResult {
        process_line(line)
    }

    #[test]
    fn full_item_line() {
        let line = format!("{},", synthetic_dump_lines()[0]); // with the dump's trailing comma
        let r = one(&line);
        let it = r.item.expect("item");
        assert_eq!(it.qid, 1001);
        assert_eq!(it.title, "Battle of Testmarathon");
        assert_eq!(it.label, "Battle of Testmarathon");
        assert_eq!((it.lat, it.lon, it.globe), (38.118, 23.978, 2));
        assert_eq!((it.start_year, it.end_year), (Some(-489), Some(-489)));
        assert_eq!(it.p31, vec![178561]);
        assert_eq!(it.group, None);
        assert_eq!(it.importance, 3);
        assert_eq!(r.counts, Counts { lines_read: 1, candidates: 1, items_kept: 1, ..Default::default() });
    }

    #[test]
    fn crlf_and_brackets() {
        let line = format!("{},\r", synthetic_dump_lines()[0]);
        assert!(one(&line).item.is_some());
        let r = one("[");
        assert!(r.item.is_none());
        assert_eq!(r.counts, Counts { lines_read: 1, ..Default::default() });
        assert_eq!(one("]").counts.candidates, 0);
    }

    #[test]
    fn empty_arrays_parse() {
        // labels = []
        let r = one(&synthetic_dump_lines()[6]); // Q1007
        let it = r.item.expect("item");
        assert_eq!(it.label, "Unknown Thing");
        // claims = []: the label "P625" makes the line pass the pre-filter; it parses, and has
        // no coordinate.
        let line = entity("Q5", Some("P625"), json!({}), &[("enwiki", "X")]);
        assert!(line.contains("\"claims\":[]"));
        let r = one(&line);
        assert_eq!((r.counts.bad_json, r.counts.no_coordinate), (0, 1));
        // sitelinks = []
        let line = entity("Q6", None, json!({"P279": [stmt("P279", item_ref(1), "normal")]}), &[]);
        assert!(line.contains("\"sitelinks\":[]"));
        let r = one(&line);
        assert_eq!((r.counts.bad_json, r.edges.clone()), (0, vec![(6, 1)]));
    }

    #[test]
    fn coordinate_rules() {
        let it = one(&synthetic_dump_lines()[6]).item.unwrap(); // no globe key
        assert_eq!(it.globe, EARTH);
        let r = one(&synthetic_dump_lines()[3]); // Mars, preferred, lon 350
        let it = r.item.unwrap();
        assert_eq!((it.lat, it.lon, it.globe), (18.65, -10.0, 111));
        let r = one(&synthetic_dump_lines()[2]); // Moon, lat −89.9
        let it = r.item.unwrap();
        assert_eq!((it.lat, it.globe), (-85.0, 405));
        assert_eq!(r.counts.polar_clamped, 1);
    }

    #[test]
    fn bad_coordinates_are_counted() {
        for (lat, lon) in [(95.0, 0.0), (0.0, 400.0), (0.0, -181.0)] {
            let line = entity("Q7", Some("x"), json!({"P625": [stmt("P625", coord(lat, lon, Some(2)), "normal")]}), &[("enwiki", "X")]);
            let r = one(&line);
            assert!(r.item.is_none());
            assert_eq!(r.counts.bad_coords, 1, "lat {lat} lon {lon}");
        }
        let bad_globe = json!({"latitude": 1.0, "longitude": 1.0, "globe": "not a uri"});
        let line = entity("Q8", Some("x"), json!({"P625": [stmt("P625", bad_globe, "normal")]}), &[("enwiki", "X")]);
        assert_eq!(one(&line).counts.bad_coords, 1);
    }

    #[test]
    fn no_coordinate_and_no_english_article() {
        let r = one(&synthetic_dump_lines()[4]); // somevalue
        assert!(r.item.is_none());
        assert_eq!(r.counts.no_coordinate, 1);
        let r = one(&synthetic_dump_lines()[5]); // no enwiki sitelink
        assert!(r.item.is_none());
        assert_eq!(r.counts.candidates, 1);
        assert_eq!(r.counts.no_coordinate, 0);
    }

    #[test]
    fn dates_use_rank_and_count_bad_values() {
        let it = one(&synthetic_dump_lines()[8]).item.unwrap(); // Q1009
        assert_eq!((it.start_year, it.end_year), (Some(1850), Some(1995)));
        let r = one(&synthetic_dump_lines()[7]); // Q1008 end before start
        assert_eq!((r.item.as_ref().unwrap().start_year, r.item.as_ref().unwrap().end_year), (Some(1900), Some(1900)));
        assert_eq!(r.counts.bad_dates, 1);
    }

    #[test]
    fn p279_edges_skip_deprecated_and_non_items() {
        assert_eq!(one(&synthetic_dump_lines()[10]).edges, vec![(9002, 9001)]);
        let r = one(&property_line());
        assert!(r.edges.is_empty());
        assert!(r.item.is_none());
        assert_eq!(r.counts.candidates, 1);
    }

    #[test]
    fn bad_json_is_counted() {
        let r = one(&synthetic_dump_lines()[11]);
        assert_eq!(r.counts.bad_json, 1);
        assert!(r.item.is_none());
    }

    #[test]
    fn non_candidate_lines_are_not_parsed() {
        let line = entity("Q9", Some("x"), json!({}), &[("enwiki", "X")]); // no P625, no P279
        let r = one(&line);
        assert_eq!(r.counts, Counts { lines_read: 1, ..Default::default() });
    }

    #[test]
    fn qid_parse() {
        assert_eq!(parse_qid("Q42"), Some(42));
        assert_eq!(parse_qid("P31"), None);
        assert_eq!(parse_qid("Q"), None);
    }
}
```


- [ ] **Step 3: Run the tests to verify they fail**

Run: `CARGO test entity`
Expected: compile errors (`cannot find function process_line`, `cannot find type LineResult`).

- [ ] **Step 4: Write the implementation above the test module in `builder/src/entity.rs`**

```rust
use std::collections::HashMap;
use std::fmt;
use std::marker::PhantomData;

use memchr::memmem;
use serde::Deserialize;
use serde::de::{self, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde_json::Value;

use crate::dates::{DateClaims, TimeValue, resolve};
use crate::model::{Counts, EARTH, Item, MAX_LAT};

/// Sitelink keys that end with "wiki" but are not a Wikipedia.
const NON_WIKIPEDIA: &[&str] = &[
    "commonswiki", "specieswiki", "metawiki", "mediawikiwiki", "wikidatawiki", "sourceswiki",
    "outreachwiki", "wikimaniawiki", "wikifunctionswiki", "incubatorwiki", "foundationwiki",
    "testwiki", "test2wiki", "testwikidatawiki",
];

#[derive(Deserialize)]
struct Entity {
    id: String,
    #[serde(rename = "type")]
    kind: String,
    #[serde(default, deserialize_with = "map_or_empty_seq")]
    labels: Labels,
    #[serde(default, deserialize_with = "map_or_empty_seq")]
    claims: Claims,
    #[serde(default, deserialize_with = "map_or_empty_seq")]
    sitelinks: HashMap<String, Sitelink>,
}

#[derive(Deserialize, Default)]
struct Labels {
    en: Option<LangValue>,
}

#[derive(Deserialize)]
struct LangValue {
    value: String,
}

#[derive(Deserialize)]
struct Sitelink {
    title: String,
}

#[derive(Deserialize, Default)]
struct Claims {
    #[serde(rename = "P625", default)]
    p625: Vec<Statement>,
    #[serde(rename = "P31", default)]
    p31: Vec<Statement>,
    #[serde(rename = "P279", default)]
    p279: Vec<Statement>,
    #[serde(rename = "P585", default)]
    p585: Vec<Statement>,
    #[serde(rename = "P571", default)]
    p571: Vec<Statement>,
    #[serde(rename = "P580", default)]
    p580: Vec<Statement>,
    #[serde(rename = "P1619", default)]
    p1619: Vec<Statement>,
    #[serde(rename = "P582", default)]
    p582: Vec<Statement>,
    #[serde(rename = "P576", default)]
    p576: Vec<Statement>,
}

#[derive(Deserialize)]
struct Statement {
    mainsnak: Snak,
    #[serde(default = "normal_rank")]
    rank: String,
}

fn normal_rank() -> String {
    "normal".to_string()
}

#[derive(Deserialize)]
struct Snak {
    snaktype: String,
    #[serde(default)]
    datavalue: Option<DataValue>,
}

#[derive(Deserialize)]
struct DataValue {
    value: Value,
}

/// Wikidata writes an empty map as `[]`. Accept a map, or any array as an empty value.
fn map_or_empty_seq<'de, D, T>(d: D) -> Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de> + Default,
{
    struct V<T>(PhantomData<T>);
    impl<'de, T: Deserialize<'de> + Default> Visitor<'de> for V<T> {
        type Value = T;
        fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
            f.write_str("a map or an empty array")
        }
        fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<T, A::Error> {
            T::deserialize(de::value::MapAccessDeserializer::new(map))
        }
        fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<T, A::Error> {
            while seq.next_element::<IgnoredAny>()?.is_some() {}
            Ok(T::default())
        }
    }
    d.deserialize_any(V(PhantomData))
}

pub fn parse_qid(s: &str) -> Option<u32> {
    s.strip_prefix('Q')?.parse().ok()
}

fn usable(s: &Statement) -> bool {
    s.rank != "deprecated" && s.mainsnak.snaktype == "value" && s.mainsnak.datavalue.is_some()
}

/// Rank rule (spec 3.2): the first "preferred" value, else the first "normal" value.
fn select(stmts: &[Statement]) -> Option<&Value> {
    let pick = |rank: &str| stmts.iter().filter(|s| usable(s)).find(|s| s.rank == rank);
    pick("preferred")
        .or_else(|| pick("normal"))
        .and_then(|s| s.mainsnak.datavalue.as_ref())
        .map(|d| &d.value)
}

/// All non-deprecated item QIDs of a property (for P31 and P279).
fn entity_ids(stmts: &[Statement]) -> Vec<u32> {
    stmts
        .iter()
        .filter(|s| usable(s))
        .filter_map(|s| {
            let v = &s.mainsnak.datavalue.as_ref()?.value;
            if v.get("entity-type").and_then(Value::as_str).is_some_and(|t| t != "item") {
                return None;
            }
            match v.get("numeric-id").and_then(Value::as_u64) {
                Some(n) => u32::try_from(n).ok(),
                None => parse_qid(v.get("id")?.as_str()?),
            }
        })
        .collect()
}

/// A selected time value. A value without `time` or `precision` becomes an unusable value
/// (precision 255), so `dates::year_of` counts it as bad.
fn time_value(stmts: &[Statement]) -> Option<TimeValue> {
    let v = select(stmts)?;
    let time = v.get("time").and_then(Value::as_str);
    let precision = v.get("precision").and_then(Value::as_u64);
    Some(match (time, precision) {
        (Some(t), Some(p)) if p <= 14 => TimeValue { time: t.to_string(), precision: p as u8 },
        _ => TimeValue { time: String::new(), precision: u8::MAX },
    })
}

enum CoordCheck {
    Ok { lat: f64, lon: f64, globe: u32, clamped: bool },
    Bad,
}

/// Coordinate rules (spec 6.1, 4.5).
fn check_coord(v: &Value) -> CoordCheck {
    let lat = v.get("latitude").and_then(Value::as_f64);
    let lon = v.get("longitude").and_then(Value::as_f64);
    let (Some(lat), Some(lon)) = (lat, lon) else { return CoordCheck::Bad };
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=360.0).contains(&lon) {
        return CoordCheck::Bad;
    }
    let globe = match v.get("globe") {
        None | Some(Value::Null) => EARTH,
        Some(g) => match g.as_str().and_then(|s| s.rsplit('/').next()).and_then(parse_qid) {
            Some(q) => q,
            None => return CoordCheck::Bad,
        },
    };
    let lon = if lon > 180.0 { lon - 360.0 } else { lon };
    CoordCheck::Ok { lat: lat.clamp(-MAX_LAT, MAX_LAT), lon, globe, clamped: lat.abs() > MAX_LAT }
}

fn importance(sitelinks: &HashMap<String, Sitelink>) -> u16 {
    let n = sitelinks
        .keys()
        .filter(|k| k.ends_with("wiki") && !NON_WIKIPEDIA.contains(&k.as_str()))
        .count();
    n.min(u16::MAX as usize) as u16
}

fn build_item(qid: u32, ent: &Entity, counts: &mut Counts) -> Option<Item> {
    let title = ent.sitelinks.get("enwiki")?.title.clone();
    let Some(cv) = select(&ent.claims.p625) else {
        counts.no_coordinate += 1;
        return None;
    };
    let CoordCheck::Ok { lat, lon, globe, clamped } = check_coord(cv) else {
        counts.bad_coords += 1;
        return None;
    };
    if clamped {
        counts.polar_clamped += 1;
    }
    let c = &ent.claims;
    let dates = resolve(&DateClaims {
        p585: time_value(&c.p585),
        p571: time_value(&c.p571),
        p580: time_value(&c.p580),
        p1619: time_value(&c.p1619),
        p582: time_value(&c.p582),
        p576: time_value(&c.p576),
    });
    counts.bad_dates += u64::from(dates.bad_values);
    let label = ent.labels.en.as_ref().map(|l| l.value.clone()).unwrap_or_else(|| title.clone());
    Some(Item {
        qid,
        title,
        label,
        lat,
        lon,
        globe,
        start_year: dates.start,
        end_year: dates.end,
        p31: entity_ids(&c.p31),
        group: None,
        importance: importance(&ent.sitelinks),
    })
}

#[derive(Debug)]
pub struct LineResult {
    pub item: Option<Item>,
    /// (child, parent) pairs from P279.
    pub edges: Vec<(u32, u32)>,
    pub counts: Counts,
}

/// Processes one dump line (spec 3.1–3.5). Never fails: problems are counted.
pub fn process_line(raw: &str) -> LineResult {
    let mut r = LineResult {
        item: None,
        edges: Vec::new(),
        counts: Counts { lines_read: 1, ..Default::default() },
    };
    let line = raw.trim_end().trim_end_matches(',');
    let b = line.as_bytes();
    let item_candidate = memmem::find(b, b"\"P625\"").is_some() && memmem::find(b, b"\"enwiki\"").is_some();
    let class_candidate = memmem::find(b, b"\"P279\"").is_some();
    if !item_candidate && !class_candidate {
        return r;
    }
    r.counts.candidates = 1;
    let ent: Entity = match serde_json::from_str(line) {
        Ok(e) => e,
        Err(_) => {
            r.counts.bad_json = 1;
            return r;
        }
    };
    if ent.kind != "item" {
        return r;
    }
    let Some(qid) = parse_qid(&ent.id) else {
        r.counts.bad_json = 1;
        return r;
    };
    if class_candidate {
        r.edges = entity_ids(&ent.claims.p279).into_iter().map(|p| (qid, p)).collect();
    }
    if item_candidate {
        r.item = build_item(qid, &ent, &mut r.counts);
        if r.item.is_some() {
            r.counts.items_kept = 1;
        }
    }
    r
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `CARGO test entity`
Expected: `test result: ok. 11 passed`.
Then run `CARGO test` (all): all tests pass.

- [ ] **Step 6: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/src
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: parse dump lines into items and P279 edges

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Config files and type-group classification

**Files:**
- Create: `builder/groups.toml`, `builder/globes.toml`, `builder/src/config.rs`, `builder/src/classify.rs`
- Modify: `builder/src/lib.rs` (add `pub mod classify;` and `pub mod config;`)

**Interfaces:**
- Consumes: `builder::entity::parse_qid`, `builder::model::EARTH`.
- Produces:
  - `builder::config::GroupDef { pub id: String, pub name: String, pub color: String, pub roots: Vec<String> }` (`Debug, Clone, Deserialize, Serialize`)
  - `builder::config::Groups { pub defs: Vec<GroupDef>, pub root_index: HashMap<u32, u8>, pub other: u8, pub natural: u8, pub space: u8 }` with `Groups::load(&Path) -> anyhow::Result<Groups>` and `Groups::parse(&str) -> anyhow::Result<Groups>`
  - `builder::config::Globes` with `Globes::load(&Path)`, `Globes::parse(&str)`, `fn slug_and_name(&self, qid: u32) -> (String, String)`
  - `builder::classify::ClassGraph` with `from_edges(impl IntoIterator<Item = (u32, u32)>)`, `load(&Path) -> anyhow::Result<ClassGraph>`, `parents(&self, u32) -> &[u32]`
  - `builder::classify::encode_edges(&[(u32, u32)]) -> Vec<u8>` (little-endian u32 pairs)
  - `builder::classify::Classifier<'a>` with `new(&'a ClassGraph, &'a Groups)`, `classify(&mut self, p31: &[u32], globe: u32) -> u8`
  - `builder::classify::MAX_DEPTH: u8 = 10`

- [ ] **Step 1: Write the config files**

`builder/groups.toml` (the order is the group index used in the tiles: 0 = settlements … 10 = other). The comment after each `roots` line lists the English Wikidata label of each QID, in the same order; `scripts/verify-qids.mjs` (Task 4) checks them. The colours are first values; Plan C can change them.
```toml
# Type groups (spec 3.6). Order = group index in the tiles.
# Required ids: natural, space, other.

[[group]]
id = "settlements"
name = "Settlements"
color = "#E8DFC8"
roots = ["Q486972", "Q515", "Q3957", "Q532"]  # human settlement, city, town, village

[[group]]
id = "military"
name = "Battles & Military"
color = "#E34234"
roots = ["Q178561", "Q188055", "Q645883"]  # battle, siege, military operation

[[group]]
id = "buildings"
name = "Buildings & Monuments"
color = "#CC8E35"
roots = ["Q41176", "Q4989906", "Q57821", "Q23413"]  # building, monument, fortification, castle

[[group]]
id = "archaeology"
name = "Archaeological Sites"
color = "#C8577A"
roots = ["Q839954", "Q109607"]  # archaeological site, ruins

[[group]]
id = "natural"
name = "Natural Features"
color = "#3FA66B"
roots = ["Q8502", "Q4022", "Q23397", "Q23442", "Q8072", "Q55818"]  # mountain, river, lake, island, volcano, impact crater

[[group]]
id = "events"
name = "Events"
color = "#F2C230"
roots = ["Q1190554", "Q3839081", "Q852190"]  # occurrence, disaster, shipwreck

[[group]]
id = "transport"
name = "Transport"
color = "#43B3AE"
roots = ["Q55488", "Q1248784", "Q12280", "Q44782", "Q39715"]  # railway station, airport, bridge, port, lighthouse

[[group]]
id = "religion"
name = "Religion"
color = "#4F6FD9"
roots = ["Q1370598", "Q16970", "Q32815", "Q44539", "Q44613"]  # place of worship, church building, mosque, temple, monastery

[[group]]
id = "education"
name = "Education & Science"
color = "#9B7FD4"
roots = ["Q3914", "Q3918", "Q33506", "Q7075", "Q62832"]  # school, university, museum, library, observatory

[[group]]
id = "space"
name = "Space Features"
color = "#B8C4D6"
roots = ["Q1348589"]  # lunar crater

[[group]]
id = "other"
name = "Other"
color = "#8C8274"
roots = []
```

`builder/globes.toml` (`wikidata_label` is only for `verify-qids.mjs`, when the Wikidata label is different from `name`):
```toml
# Globe QID → file slug and display name (spec 4.1).

[[globe]]
qid = "Q2"
slug = "earth"
name = "Earth"

[[globe]]
qid = "Q405"
slug = "moon"
name = "Moon"

[[globe]]
qid = "Q111"
slug = "mars"
name = "Mars"

[[globe]]
qid = "Q308"
slug = "mercury"
name = "Mercury"

[[globe]]
qid = "Q313"
slug = "venus"
name = "Venus"

[[globe]]
qid = "Q3123"
slug = "io"
name = "Io"

[[globe]]
qid = "Q3143"
slug = "europa"
name = "Europa"

[[globe]]
qid = "Q3169"
slug = "ganymede"
name = "Ganymede"

[[globe]]
qid = "Q3134"
slug = "callisto"
name = "Callisto"

[[globe]]
qid = "Q2565"
slug = "titan"
name = "Titan"

[[globe]]
qid = "Q3303"
slug = "enceladus"
name = "Enceladus"

[[globe]]
qid = "Q339"
slug = "pluto"
name = "Pluto"

[[globe]]
qid = "Q596"
slug = "ceres"
name = "Ceres"

[[globe]]
qid = "Q3030"
slug = "vesta"
name = "Vesta"
wikidata_label = "4 Vesta"
```

- [ ] **Step 2: Write the failing tests**

`builder/src/config.rs`:
```rust
//! groups.toml and globes.toml.

#[cfg(test)]
mod tests {
    use super::*;

    const SMALL: &str = r##"
[[group]]
id = "a"
name = "A"
color = "#000000"
roots = ["Q10"]
[[group]]
id = "natural"
name = "Natural"
color = "#000000"
roots = ["Q20", "Q21"]
[[group]]
id = "space"
name = "Space"
color = "#000000"
roots = ["Q30"]
[[group]]
id = "other"
name = "Other"
color = "#000000"
"##;

    #[test]
    fn parses_groups_and_indexes_roots() {
        let g = Groups::parse(SMALL).unwrap();
        assert_eq!(g.defs.len(), 4);
        assert_eq!(g.root_index.get(&10), Some(&0));
        assert_eq!(g.root_index.get(&21), Some(&1));
        assert_eq!((g.natural, g.space, g.other), (1, 2, 3));
    }

    #[test]
    fn missing_required_group_is_an_error() {
        let text = SMALL.replace("id = \"space\"", "id = \"cosmos\"");
        let err = Groups::parse(&text).unwrap_err().to_string();
        assert!(err.contains("space"), "{err}");
    }

    #[test]
    fn duplicate_root_is_an_error() {
        let text = SMALL.replace("roots = [\"Q30\"]", "roots = [\"Q10\"]");
        let err = Groups::parse(&text).unwrap_err().to_string();
        assert!(err.contains("Q10"), "{err}");
    }

    #[test]
    fn repository_files_load() {
        let g = Groups::parse(include_str!("../groups.toml")).unwrap();
        assert_eq!(g.defs.len(), 11);
        assert_eq!(g.defs[0].id, "settlements");
        assert_eq!(g.defs[g.other as usize].id, "other");
        let globes = Globes::parse(include_str!("../globes.toml")).unwrap();
        assert_eq!(globes.slug_and_name(2), ("earth".to_string(), "Earth".to_string()));
        assert_eq!(globes.slug_and_name(111), ("mars".to_string(), "Mars".to_string()));
    }

    #[test]
    fn unknown_globe_gets_fallback_slug() {
        let globes = Globes::parse(include_str!("../globes.toml")).unwrap();
        assert_eq!(globes.slug_and_name(123456), ("q123456".to_string(), "Q123456".to_string()));
    }
}
```

`builder/src/classify.rs`:
```rust
//! P279 graph and type-group classification (spec 3.6).

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Groups;

    const GROUPS: &str = r##"
[[group]]
id = "first"
name = "First"
color = "#000000"
roots = ["Q100"]
[[group]]
id = "second"
name = "Second"
color = "#000000"
roots = ["Q200"]
[[group]]
id = "natural"
name = "Natural"
color = "#000000"
roots = ["Q300"]
[[group]]
id = "space"
name = "Space"
color = "#000000"
roots = ["Q400"]
[[group]]
id = "other"
name = "Other"
color = "#000000"
"##;

    fn groups() -> Groups {
        Groups::parse(GROUPS).unwrap()
    }

    #[test]
    fn root_itself_is_depth_zero() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[200], EARTH), 1);
    }

    #[test]
    fn smallest_depth_wins_over_group_order() {
        // 1 → 100 (depth 2 via 2); 1 → 200 (depth 1)
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 2), (2, 100), (1, 200)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), 1);
    }

    #[test]
    fn equal_depth_uses_group_order() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 200), (1, 100)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), 0);
    }

    #[test]
    fn best_of_several_p31_values() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 5), (5, 100), (2, 200)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1, 2], EARTH), 1); // depth 1 beats depth 2
    }

    #[test]
    fn cycles_terminate() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 2), (2, 1)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), g.other);
    }

    #[test]
    fn depth_limit_is_ten() {
        let g = groups();
        // chain 1000 → 1001 → … → 1010 → 100: root at depth 11
        let mut edges: Vec<(u32, u32)> = (1000..1010).map(|i| (i, i + 1)).collect();
        edges.push((1010, 100));
        let graph = ClassGraph::from_edges(edges.clone());
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1000], EARTH), g.other);
        // chain one step shorter: root at depth 10
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1001], EARTH), 0);
    }

    #[test]
    fn no_p31_is_other() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[], EARTH), g.other);
    }

    #[test]
    fn globe_rule() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[300], 405), g.space); // natural on the Moon → space
        assert_eq!(c.classify(&[300], EARTH), g.natural);
        assert_eq!(c.classify(&[400], EARTH), g.natural); // never space on Earth
        assert_eq!(c.classify(&[100], 111), 0); // other groups keep their group
    }

    #[test]
    fn edge_file_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("p279.bin");
        std::fs::write(&path, encode_edges(&[(1, 2), (3, 4), (1, 5)])).unwrap();
        let graph = ClassGraph::load(&path).unwrap();
        assert_eq!(graph.parents(1), &[2, 5]);
        assert_eq!(graph.parents(3), &[4]);
        assert!(graph.parents(9).is_empty());
        std::fs::write(&path, [0u8; 7]).unwrap();
        assert!(ClassGraph::load(&path).is_err());
    }
}
```

Add to `builder/src/lib.rs` (keep the list sorted):
```rust
pub mod classify;
pub mod config;
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `CARGO test config classify`
Note: cargo accepts one filter only. Run `CARGO test config` and then `CARGO test classify`.
Expected: compile errors (`cannot find type Groups`, `cannot find type ClassGraph`).

- [ ] **Step 4: Write the implementation above the test modules**

`builder/src/config.rs`:
```rust
use std::collections::HashMap;
use std::path::Path;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};

use crate::entity::parse_qid;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct GroupDef {
    pub id: String,
    pub name: String,
    pub color: String,
    #[serde(default)]
    pub roots: Vec<String>,
}

#[derive(Deserialize)]
struct GroupsFile {
    group: Vec<GroupDef>,
}

#[derive(Debug, Clone)]
pub struct Groups {
    pub defs: Vec<GroupDef>,
    /// Root class QID → group index.
    pub root_index: HashMap<u32, u8>,
    pub other: u8,
    pub natural: u8,
    pub space: u8,
}

impl Groups {
    pub fn load(path: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
        Self::parse(&text).with_context(|| format!("parse {}", path.display()))
    }

    pub fn parse(text: &str) -> Result<Self> {
        let f: GroupsFile = toml::from_str(text)?;
        if f.group.len() > usize::from(u8::MAX) {
            bail!("too many groups ({})", f.group.len());
        }
        let mut root_index = HashMap::new();
        for (i, g) in f.group.iter().enumerate() {
            for r in &g.roots {
                let q = parse_qid(r).with_context(|| format!("group {}: bad QID {r}", g.id))?;
                if let Some(prev) = root_index.insert(q, i as u8) {
                    bail!("root {r} is in group {} and in group {}", f.group[prev as usize].id, g.id);
                }
            }
        }
        let find = |id: &str| {
            f.group
                .iter()
                .position(|g| g.id == id)
                .map(|p| p as u8)
                .with_context(|| format!("groups.toml needs a group with id \"{id}\""))
        };
        let (other, natural, space) = (find("other")?, find("natural")?, find("space")?);
        Ok(Groups { defs: f.group, root_index, other, natural, space })
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct GlobeDef {
    pub qid: String,
    pub slug: String,
    pub name: String,
}

#[derive(Deserialize)]
struct GlobesFile {
    globe: Vec<GlobeDef>,
}

#[derive(Debug, Clone)]
pub struct Globes {
    by_qid: HashMap<u32, GlobeDef>,
}

impl Globes {
    pub fn load(path: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
        Self::parse(&text).with_context(|| format!("parse {}", path.display()))
    }

    pub fn parse(text: &str) -> Result<Self> {
        let f: GlobesFile = toml::from_str(text)?;
        let mut by_qid = HashMap::new();
        for g in f.globe {
            let q = parse_qid(&g.qid).with_context(|| format!("globe {}: bad QID {}", g.slug, g.qid))?;
            by_qid.insert(q, g);
        }
        Ok(Globes { by_qid })
    }

    /// Slug and name. An unknown globe gets `q<qid>` and `Q<qid>` (spec 4.1).
    pub fn slug_and_name(&self, qid: u32) -> (String, String) {
        match self.by_qid.get(&qid) {
            Some(g) => (g.slug.clone(), g.name.clone()),
            None => (format!("q{qid}"), format!("Q{qid}")),
        }
    }
}
```

`builder/src/classify.rs`:
```rust
use std::collections::{HashMap, HashSet};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use crate::config::Groups;
use crate::model::EARTH;

pub const MAX_DEPTH: u8 = 10;

/// "subclass of" graph: class → parent classes.
#[derive(Debug, Default)]
pub struct ClassGraph {
    parents: HashMap<u32, Vec<u32>>,
}

impl ClassGraph {
    pub fn from_edges<I: IntoIterator<Item = (u32, u32)>>(edges: I) -> Self {
        let mut parents: HashMap<u32, Vec<u32>> = HashMap::new();
        for (child, parent) in edges {
            parents.entry(child).or_default().push(parent);
        }
        ClassGraph { parents }
    }

    /// Reads `p279.bin`: little-endian u32 pairs (child, parent).
    pub fn load(path: &Path) -> Result<Self> {
        let bytes = std::fs::read(path).with_context(|| format!("read {}", path.display()))?;
        ensure!(bytes.len() % 8 == 0, "{} length is not a multiple of 8", path.display());
        let u = |b: &[u8]| u32::from_le_bytes([b[0], b[1], b[2], b[3]]);
        Ok(Self::from_edges(bytes.chunks_exact(8).map(|c| (u(&c[0..4]), u(&c[4..8])))))
    }

    pub fn parents(&self, class: u32) -> &[u32] {
        self.parents.get(&class).map(Vec::as_slice).unwrap_or(&[])
    }
}

/// Encodes edges for `p279.bin`.
pub fn encode_edges(edges: &[(u32, u32)]) -> Vec<u8> {
    let mut out = Vec::with_capacity(edges.len() * 8);
    for (c, p) in edges {
        out.extend_from_slice(&c.to_le_bytes());
        out.extend_from_slice(&p.to_le_bytes());
    }
    out
}

pub struct Classifier<'a> {
    graph: &'a ClassGraph,
    groups: &'a Groups,
    /// class → best (depth, group), memoized.
    cache: HashMap<u32, Option<(u8, u8)>>,
}

impl<'a> Classifier<'a> {
    pub fn new(graph: &'a ClassGraph, groups: &'a Groups) -> Self {
        Classifier { graph, groups, cache: HashMap::new() }
    }

    /// Breadth-first search up the graph. Stops at the first depth that has a root.
    /// At equal depth the smaller group index (earlier in groups.toml) wins.
    fn class_best(&mut self, class: u32) -> Option<(u8, u8)> {
        if let Some(r) = self.cache.get(&class) {
            return *r;
        }
        let mut seen = HashSet::from([class]);
        let mut frontier = vec![class];
        let mut result = None;
        for depth in 0..=MAX_DEPTH {
            if let Some(g) = frontier.iter().filter_map(|c| self.groups.root_index.get(c)).min() {
                result = Some((depth, *g));
                break;
            }
            let mut next = Vec::new();
            for c in &frontier {
                for p in self.graph.parents(*c) {
                    if seen.insert(*p) {
                        next.push(*p);
                    }
                }
            }
            if next.is_empty() {
                break;
            }
            frontier = next;
        }
        self.cache.insert(class, result);
        result
    }

    /// Group index of an item (spec 3.6, including the globe rule).
    pub fn classify(&mut self, p31: &[u32], globe: u32) -> u8 {
        let best = p31.iter().filter_map(|c| self.class_best(*c)).min();
        let g = best.map_or(self.groups.other, |(_, g)| g);
        if globe != EARTH && g == self.groups.natural {
            self.groups.space
        } else if globe == EARTH && g == self.groups.space {
            self.groups.natural
        } else {
            g
        }
    }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `CARGO test config` → `5 passed`. Run: `CARGO test classify` → `9 passed`. Run: `CARGO test` → all pass.

- [ ] **Step 6: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/groups.toml builder/globes.toml builder/src
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: config files and type-group classification

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Verify the QIDs in groups.toml and globes.toml

The QIDs in Task 3 come from memory. This task checks each one against Wikidata and corrects the wrong ones.

**Files:**
- Create: `scripts/verify-qids.mjs`
- Modify (only if the script finds a mismatch): `builder/groups.toml`, `builder/globes.toml`

**Interfaces:**
- Consumes: the comment format of `groups.toml` (`roots = [...]  # label, label, …`) and the `qid`/`name`/`wikidata_label` keys of `globes.toml`.
- Produces: `node scripts/verify-qids.mjs` exits with code 0 when every QID has the expected English label.

- [ ] **Step 1: Write the script**

`scripts/verify-qids.mjs`:
```js
// Checks that each QID in builder/groups.toml and builder/globes.toml has the expected
// English label on Wikidata. Exit code 1 if a QID is wrong.
import { readFileSync } from 'node:fs';

const UA = 'histmap-builder/0.1 (verify-qids script)';

function groupExpectations(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^roots\s*=\s*\[(.*)\]\s*(?:#\s*(.*))?$/);
    if (!m) continue;
    const ids = [...m[1].matchAll(/"(Q\d+)"/g)].map((x) => x[1]);
    if (ids.length === 0) continue;
    const labels = (m[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (labels.length !== ids.length) {
      throw new Error(`groups.toml: ${ids.length} QIDs but ${labels.length} labels in: ${line}`);
    }
    ids.forEach((id, i) => out.push({ file: 'groups.toml', id, expected: labels[i] }));
  }
  return out;
}

function globeExpectations(text) {
  const out = [];
  for (const block of text.split('[[globe]]').slice(1)) {
    const get = (k) => block.match(new RegExp(`^${k}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];
    out.push({ file: 'globes.toml', id: get('qid'), expected: get('wikidata_label') ?? get('name') });
  }
  return out;
}

async function labels(ids) {
  const result = {};
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50).join('|');
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch}&props=labels&languages=en&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const json = await res.json();
    for (const [id, e] of Object.entries(json.entities)) result[id] = e.labels?.en?.value ?? null;
  }
  return result;
}

const expectations = [
  ...groupExpectations(readFileSync('builder/groups.toml', 'utf8')),
  ...globeExpectations(readFileSync('builder/globes.toml', 'utf8')),
];
const actual = await labels([...new Set(expectations.map((e) => e.id))]);
let bad = 0;
for (const e of expectations) {
  const got = actual[e.id];
  const ok = got != null && got.toLowerCase() === e.expected.toLowerCase();
  if (!ok) bad++;
  console.log(`${ok ? 'OK      ' : 'MISMATCH'} ${e.file.padEnd(12)} ${e.id.padEnd(9)} expected "${e.expected}", Wikidata "${got}"`);
}
console.log(`${expectations.length} checked, ${bad} mismatch(es)`);
process.exit(bad === 0 ? 0 : 1);
```

- [ ] **Step 2: Run the script**

Run (Windows, in `C:\Users\Jerem\Projects\histmap`): `node scripts/verify-qids.mjs`
Expected: a table of `OK`/`MISMATCH` lines and a summary.

- [ ] **Step 3: Correct each mismatch**

For each `MISMATCH` line, decide which case it is:
- **The QID is correct, and only the label text changed on Wikidata** (for example "place of worship" became a different wording for the same concept). Open `https://www.wikidata.org/wiki/<QID>` and check that the item is the intended concept. Then change only the comment label (groups) or add/replace `wikidata_label` (globes).
- **The QID is wrong** (the label shows a different concept). Search `https://www.wikidata.org/w/index.php?search=<expected label>` for the correct item. For a group root, the correct item is the class that the expected label names (for example "lunar crater" is a class with many craters as instances). For a globe, the correct item is the astronomical body. Replace the QID.

Run Step 2 again until the summary says `0 mismatch(es)` and the exit code is 0.

- [ ] **Step 4: Run the Rust tests again**

Run: `CARGO test config`
Expected: `5 passed` (the repository files still load; no duplicate roots).

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add scripts/verify-qids.mjs builder/groups.toml builder/globes.toml
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: verify group and globe QIDs against Wikidata

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Parquet storage

**Files:**
- Create: `builder/src/store.rs`
- Modify: `builder/src/lib.rs` (add `pub mod store;`)

**Interfaces:**
- Consumes: `builder::model::Item`.
- Produces:
  - `builder::store::Stage { Part, Final }` (`Clone, Copy, Debug, PartialEq`)
  - `builder::store::write_items(path: &Path, stage: Stage, items: &[Item]) -> anyhow::Result<()>` — writes `<path>.tmp` then renames. `Part` schema has `p31` (list of u32) and no `group`; `Final` has `group` (u8, required) and no `p31`.
  - `builder::store::read_items(path: &Path) -> anyhow::Result<Vec<Item>>` — reads both schemas. Missing `p31` → empty vector; missing `group` → `None`.

- [ ] **Step 1: Write the failing tests in `builder/src/store.rs`**

```rust
//! items.parquet and the Stage A part files.

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Vec<Item> {
        vec![
            Item {
                qid: 1002, title: "Osaka Test Castle".into(), label: "Ōsaka Testcastle".into(),
                lat: 34.687, lon: 135.526, globe: 2, start_year: Some(1200), end_year: None,
                p31: vec![9001, 23413], group: None, importance: 1,
            },
            Item {
                qid: 1003, title: "Testcrater".into(), label: "Testcrater".into(),
                lat: -85.0, lon: 12.5, globe: 405, start_year: None, end_year: None,
                p31: vec![], group: None, importance: 1,
            },
            Item {
                qid: 1001, title: "Battle of Testmarathon".into(), label: "Battle of Testmarathon".into(),
                lat: 38.118, lon: 23.978, globe: 2, start_year: Some(-489), end_year: Some(-489),
                p31: vec![178561], group: None, importance: 3,
            },
        ]
    }

    #[test]
    fn roundtrip_part_and_final() {
        let dir = tempfile::tempdir().unwrap();
        let part = dir.path().join("items-0000.parquet");
        write_items(&part, Stage::Part, &sample()).unwrap();
        assert_eq!(read_items(&part).unwrap(), sample());
        assert!(!dir.path().join("items-0000.parquet.tmp").exists());

        let mut fin = sample();
        for (i, it) in fin.iter_mut().enumerate() {
            it.group = Some(i as u8);
            it.p31 = Vec::new();
        }
        let path = dir.path().join("items.parquet");
        write_items(&path, Stage::Final, &fin).unwrap();
        assert_eq!(read_items(&path).unwrap(), fin);
    }

    #[test]
    fn empty_file_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("empty.parquet");
        write_items(&path, Stage::Part, &[]).unwrap();
        assert!(read_items(&path).unwrap().is_empty());
    }

    #[test]
    fn final_without_group_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let err = write_items(&dir.path().join("x.parquet"), Stage::Final, &sample()).unwrap_err();
        assert!(err.to_string().contains("group"), "{err}");
    }

    #[test]
    fn many_rows_cross_batch_boundary() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("big.parquet");
        let base = sample()[0].clone();
        let items: Vec<Item> = (0..(BATCH_ROWS as u32 + 5)).map(|q| Item { qid: q, ..base.clone() }).collect();
        write_items(&path, Stage::Part, &items).unwrap();
        let back = read_items(&path).unwrap();
        assert_eq!(back.len(), items.len());
        assert_eq!(back.last().unwrap().qid, BATCH_ROWS as u32 + 4);
    }
}
```

Add `pub mod store;` to `builder/src/lib.rs`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `CARGO test store`
Expected: compile errors (`cannot find function write_items`).

- [ ] **Step 3: Write the implementation above the test module**

```rust
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::{Context, Result};
use arrow::array::{
    Array, ArrayRef, AsArray, Float64Array, Int32Array, ListBuilder, StringArray, UInt8Array, UInt16Array,
    UInt32Array, UInt32Builder,
};
use arrow::datatypes::{DataType, Field, Float64Type, Int32Type, Schema, UInt8Type, UInt16Type, UInt32Type};
use arrow::record_batch::RecordBatch;
use parquet::arrow::ArrowWriter;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use parquet::basic::{Compression, ZstdLevel};
use parquet::file::properties::WriterProperties;

use crate::model::Item;

pub const BATCH_ROWS: usize = 100_000;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Stage {
    /// Stage A part: has `p31`, no `group`.
    Part,
    /// Final items.parquet: has `group`, no `p31`.
    Final,
}

fn schema(stage: Stage) -> Arc<Schema> {
    let mut fields = vec![
        Field::new("qid", DataType::UInt32, false),
        Field::new("title", DataType::Utf8, false),
        Field::new("label", DataType::Utf8, false),
        Field::new("lat", DataType::Float64, false),
        Field::new("lon", DataType::Float64, false),
        Field::new("globe", DataType::UInt32, false),
        Field::new("start_year", DataType::Int32, true),
        Field::new("end_year", DataType::Int32, true),
        Field::new("importance", DataType::UInt16, false),
    ];
    match stage {
        Stage::Part => fields.push(Field::new(
            "p31",
            DataType::List(Arc::new(Field::new("item", DataType::UInt32, true))),
            false,
        )),
        Stage::Final => fields.push(Field::new("group", DataType::UInt8, false)),
    }
    Arc::new(Schema::new(fields))
}

fn to_batch(stage: Stage, items: &[Item]) -> Result<RecordBatch> {
    let mut cols: Vec<ArrayRef> = vec![
        Arc::new(UInt32Array::from_iter_values(items.iter().map(|i| i.qid))),
        Arc::new(StringArray::from_iter_values(items.iter().map(|i| i.title.as_str()))),
        Arc::new(StringArray::from_iter_values(items.iter().map(|i| i.label.as_str()))),
        Arc::new(Float64Array::from_iter_values(items.iter().map(|i| i.lat))),
        Arc::new(Float64Array::from_iter_values(items.iter().map(|i| i.lon))),
        Arc::new(UInt32Array::from_iter_values(items.iter().map(|i| i.globe))),
        Arc::new(Int32Array::from(items.iter().map(|i| i.start_year).collect::<Vec<_>>())),
        Arc::new(Int32Array::from(items.iter().map(|i| i.end_year).collect::<Vec<_>>())),
        Arc::new(UInt16Array::from_iter_values(items.iter().map(|i| i.importance))),
    ];
    match stage {
        Stage::Part => {
            let mut b = ListBuilder::new(UInt32Builder::new());
            for i in items {
                b.values().append_slice(&i.p31);
                b.append(true);
            }
            cols.push(Arc::new(b.finish()));
        }
        Stage::Final => {
            let groups = items
                .iter()
                .map(|i| i.group.with_context(|| format!("item Q{} has no group", i.qid)))
                .collect::<Result<Vec<u8>>>()?;
            cols.push(Arc::new(UInt8Array::from(groups)));
        }
    }
    Ok(RecordBatch::try_new(schema(stage), cols)?)
}

fn tmp_path(path: &Path) -> PathBuf {
    let mut s = path.as_os_str().to_owned();
    s.push(".tmp");
    PathBuf::from(s)
}

/// Writes items to `<path>.tmp`, then renames it to `path`.
pub fn write_items(path: &Path, stage: Stage, items: &[Item]) -> Result<()> {
    let tmp = tmp_path(path);
    let file = File::create(&tmp).with_context(|| format!("create {}", tmp.display()))?;
    let props = WriterProperties::builder()
        .set_compression(Compression::ZSTD(ZstdLevel::try_new(3)?))
        .build();
    let mut w = ArrowWriter::try_new(file, schema(stage), Some(props))?;
    for chunk in items.chunks(BATCH_ROWS) {
        w.write(&to_batch(stage, chunk)?)?;
    }
    w.close()?;
    std::fs::rename(&tmp, path).with_context(|| format!("rename to {}", path.display()))?;
    Ok(())
}

/// Reads a part file or a final file.
pub fn read_items(path: &Path) -> Result<Vec<Item>> {
    let file = File::open(path).with_context(|| format!("open {}", path.display()))?;
    let reader = ParquetRecordBatchReaderBuilder::try_new(file)?.with_batch_size(BATCH_ROWS).build()?;
    let mut out = Vec::new();
    for batch in reader {
        let b = batch?;
        let col = |name: &str| {
            b.column_by_name(name)
                .with_context(|| format!("column {name} is missing in {}", path.display()))
        };
        let qid = col("qid")?.as_primitive::<UInt32Type>();
        let title = col("title")?.as_string::<i32>();
        let label = col("label")?.as_string::<i32>();
        let lat = col("lat")?.as_primitive::<Float64Type>();
        let lon = col("lon")?.as_primitive::<Float64Type>();
        let globe = col("globe")?.as_primitive::<UInt32Type>();
        let start = col("start_year")?.as_primitive::<Int32Type>();
        let end = col("end_year")?.as_primitive::<Int32Type>();
        let importance = col("importance")?.as_primitive::<UInt16Type>();
        let p31 = b.column_by_name("p31").map(|c| c.as_list::<i32>());
        let group = b.column_by_name("group").map(|c| c.as_primitive::<UInt8Type>());
        for r in 0..b.num_rows() {
            out.push(Item {
                qid: qid.value(r),
                title: title.value(r).to_string(),
                label: label.value(r).to_string(),
                lat: lat.value(r),
                lon: lon.value(r),
                globe: globe.value(r),
                start_year: start.is_valid(r).then(|| start.value(r)),
                end_year: end.is_valid(r).then(|| end.value(r)),
                p31: p31
                    .map(|l| l.value(r).as_primitive::<UInt32Type>().values().to_vec())
                    .unwrap_or_default(),
                group: group.map(|g| g.value(r)),
                importance: importance.value(r),
            });
        }
    }
    Ok(out)
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `CARGO test store`
Expected: `4 passed`. If the compiler reports an unused import, remove only that import.

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/src
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: parquet storage for parts and final items

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Extract pipeline (Stage A, resume, Stage B, report, CLI)

**Files:**
- Create: `builder/src/extract.rs`, `builder/tests/extract.rs`
- Modify: `builder/src/lib.rs` (add `pub mod extract;`), `builder/src/main.rs` (replace)

**Interfaces:**
- Consumes: `entity::process_line`, `store::{write_items, read_items, Stage}`, `classify::{ClassGraph, Classifier, encode_edges}`, `config::{Groups, Globes}`, `model::{Counts, Item}`, `testutil::write_synthetic_dump`.
- Produces:
  - `builder::extract::ExtractOptions { pub dump: PathBuf, pub out: PathBuf, pub groups: PathBuf, pub globes: PathBuf, pub part_lines: u64, pub resume: bool, pub classify_only: bool, pub stop_after_parts: Option<u32> }`
  - `builder::extract::Report { pub counts: Counts, pub per_globe: BTreeMap<String, u64>, pub per_group: BTreeMap<String, u64> }` (`Serialize, Deserialize, Debug, Clone, PartialEq`)
  - `builder::extract::Outcome { Stopped { parts: u32 }, Done(Report) }`
  - `builder::extract::run(o: &ExtractOptions) -> anyhow::Result<Outcome>`
  - `builder::extract::work_dir(out: &Path) -> PathBuf` (= `<out>.work`), `report_path(out: &Path) -> PathBuf` (= `<out stem>.report.json`)
  - `builder::extract::BATCH_LINES: u64 = 10_000`
  - CLI: `builder extract --dump <path> --out <path> [--groups groups.toml] [--globes globes.toml] [--part-lines 5000000] [--resume] [--classify-only]`

- [ ] **Step 1: Write the failing integration test `builder/tests/extract.rs`**

Expected results for the synthetic dump (15 lines, see `testutil::synthetic_dump_lines`). Group indexes from `groups.toml`: 1 military, 2 buildings, 9 space, 10 other.

```rust
use std::path::{Path, PathBuf};

use builder::extract::{self, ExtractOptions, Outcome};
use builder::model::Counts;
use builder::store;
use builder::testutil::write_synthetic_dump;

fn manifest(file: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(file)
}

fn options(dump: &Path, out: &Path) -> ExtractOptions {
    ExtractOptions {
        dump: dump.to_path_buf(),
        out: out.to_path_buf(),
        groups: manifest("groups.toml"),
        globes: manifest("globes.toml"),
        part_lines: 4,
        resume: false,
        classify_only: false,
        stop_after_parts: None,
    }
}

fn expected_counts() -> Counts {
    Counts {
        lines_read: 15,
        candidates: 13,
        bad_json: 1,
        items_kept: 7,
        no_coordinate: 1,
        bad_coords: 0,
        polar_clamped: 1,
        bad_dates: 1,
    }
}

#[test]
fn extract_synthetic_dump() {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let out = dir.path().join("items.parquet");
    let Outcome::Done(report) = extract::run(&options(&dump, &out)).unwrap() else {
        panic!("expected Done");
    };
    assert_eq!(report.counts, expected_counts());
    assert_eq!(report.per_globe.get("earth"), Some(&5));
    assert_eq!(report.per_globe.get("moon"), Some(&1));
    assert_eq!(report.per_globe.get("mars"), Some(&1));
    assert!(extract::report_path(&out).exists());

    let items = store::read_items(&out).unwrap();
    let qids: Vec<u32> = items.iter().map(|i| i.qid).collect();
    assert_eq!(qids, vec![1001, 1002, 1003, 1004, 1007, 1008, 1009]); // sorted by qid
    let by = |q: u32| items.iter().find(|i| i.qid == q).unwrap();
    // (group, start, end)
    assert_eq!((by(1001).group, by(1001).start_year, by(1001).end_year), (Some(1), Some(-489), Some(-489)));
    assert_eq!((by(1002).group, by(1002).start_year, by(1002).end_year), (Some(2), Some(1200), None));
    assert_eq!((by(1003).group, by(1003).lat, by(1003).globe), (Some(9), -85.0, 405));
    assert_eq!((by(1004).group, by(1004).lon, by(1004).globe), (Some(9), -10.0, 111));
    assert_eq!((by(1007).group, by(1007).label.as_str()), (Some(10), "Unknown Thing"));
    assert_eq!((by(1008).group, by(1008).end_year), (Some(2), Some(1900)));
    assert_eq!((by(1009).group, by(1009).start_year, by(1009).end_year), (Some(2), Some(1850), Some(1995)));
    assert_eq!(by(1002).label, "Ōsaka Testcastle");
    assert!(items.iter().all(|i| i.p31.is_empty()));
}

#[test]
fn resume_gives_same_output() {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());

    let full_out = dir.path().join("full.parquet");
    let Outcome::Done(full_report) = extract::run(&options(&dump, &full_out)).unwrap() else { panic!() };

    let out = dir.path().join("items.parquet");
    let mut o = options(&dump, &out);
    o.stop_after_parts = Some(2);
    assert_eq!(extract::run(&o).unwrap(), Outcome::Stopped { parts: 2 });
    assert!(!out.exists());

    o.stop_after_parts = None;
    o.resume = true;
    let Outcome::Done(report) = extract::run(&o).unwrap() else { panic!() };
    assert_eq!(report, full_report);
    assert_eq!(store::read_items(&out).unwrap(), store::read_items(&full_out).unwrap());
}

#[test]
fn second_fresh_run_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let out = dir.path().join("items.parquet");
    extract::run(&options(&dump, &out)).unwrap();
    let err = extract::run(&options(&dump, &out)).unwrap_err().to_string();
    assert!(err.contains("--resume"), "{err}");
}

#[test]
fn classify_only_repeats_stage_b() {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let out = dir.path().join("items.parquet");
    let Outcome::Done(first) = extract::run(&options(&dump, &out)).unwrap() else { panic!() };
    let before = store::read_items(&out).unwrap();
    std::fs::remove_file(&out).unwrap();
    let mut o = options(Path::new("unused"), &out);
    o.classify_only = true;
    let Outcome::Done(second) = extract::run(&o).unwrap() else { panic!() };
    assert_eq!(first, second);
    assert_eq!(store::read_items(&out).unwrap(), before);
}

#[test]
fn gzip_dump_gives_same_items() {
    use std::io::Write;
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let gz = dir.path().join("dump.json.gz");
    let mut enc = flate2::write::GzEncoder::new(std::fs::File::create(&gz).unwrap(), flate2::Compression::fast());
    enc.write_all(&std::fs::read(&dump).unwrap()).unwrap();
    enc.finish().unwrap();
    let a = dir.path().join("a.parquet");
    let b = dir.path().join("b.parquet");
    extract::run(&options(&dump, &a)).unwrap();
    extract::run(&options(&gz, &b)).unwrap();
    assert_eq!(store::read_items(&a).unwrap(), store::read_items(&b).unwrap());
}

#[test]
fn bad_part_lines_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let mut o = options(&dump, &dir.path().join("x.parquet"));
    o.part_lines = 15_000;
    assert!(extract::run(&o).is_err());
    o.part_lines = 0;
    assert!(extract::run(&o).is_err());
}
```

Add `flate2` to the test's dependencies: it is already a normal dependency, so integration tests can use it.

Add `pub mod extract;` to `builder/src/lib.rs`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `CARGO test --test extract`
Expected: compile errors (`could not find extract in builder`).

- [ ] **Step 3: Write `builder/src/extract.rs`**

```rust
//! `builder extract`: Stage A (stream pass with parts and resume) and Stage B (classify).

use std::collections::BTreeMap;
use std::fs::{self, File, OpenOptions};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::sync_channel;
use std::thread;

use anyhow::{Context, Result, anyhow, bail};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};

use crate::classify::{ClassGraph, Classifier, encode_edges};
use crate::config::{Globes, Groups};
use crate::entity::{LineResult, process_line};
use crate::model::{Counts, Item};
use crate::store::{self, Stage};

pub const BATCH_LINES: u64 = 10_000;

pub struct ExtractOptions {
    pub dump: PathBuf,
    pub out: PathBuf,
    pub groups: PathBuf,
    pub globes: PathBuf,
    pub part_lines: u64,
    pub resume: bool,
    pub classify_only: bool,
    /// For tests: stop after this many parts in this run (simulates a crash).
    pub stop_after_parts: Option<u32>,
}

#[derive(Serialize, Deserialize, Default, Debug, Clone, PartialEq)]
struct Progress {
    lines_done: u64,
    parts: u32,
    p279_bytes: u64,
    complete: bool,
    counts: Counts,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Report {
    pub counts: Counts,
    pub per_globe: BTreeMap<String, u64>,
    pub per_group: BTreeMap<String, u64>,
}

#[derive(Debug, PartialEq)]
pub enum Outcome {
    Stopped { parts: u32 },
    Done(Report),
}

pub fn work_dir(out: &Path) -> PathBuf {
    let mut s = out.as_os_str().to_owned();
    s.push(".work");
    PathBuf::from(s)
}

pub fn report_path(out: &Path) -> PathBuf {
    out.with_extension("report.json")
}

fn part_path(work: &Path, i: u32) -> PathBuf {
    work.join(format!("items-{i:04}.parquet"))
}

fn progress_path(work: &Path) -> PathBuf {
    work.join("progress.json")
}

fn edges_path(work: &Path) -> PathBuf {
    work.join("p279.bin")
}

fn load_progress(work: &Path) -> Result<Progress> {
    let path = progress_path(work);
    let bytes = fs::read(&path).with_context(|| format!("read {}", path.display()))?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn save_progress(work: &Path, p: &Progress) -> Result<()> {
    let tmp = work.join("progress.json.tmp");
    fs::write(&tmp, serde_json::to_vec_pretty(p)?)?;
    fs::rename(&tmp, progress_path(work))?;
    Ok(())
}

/// Opens the dump. A `.gz` file is decompressed as a stream.
fn open_dump(path: &Path) -> Result<Box<dyn BufRead + Send>> {
    let f = File::open(path).with_context(|| format!("open {}", path.display()))?;
    let gz = path.extension().is_some_and(|e| e == "gz");
    Ok(if gz {
        let dec = flate2::read::MultiGzDecoder::new(BufReader::with_capacity(1 << 20, f));
        Box::new(BufReader::with_capacity(1 << 20, dec))
    } else {
        Box::new(BufReader::with_capacity(1 << 20, f))
    })
}

/// Deletes part files with index >= `from` (left by a stopped run).
fn remove_parts_from(work: &Path, from: u32) -> Result<()> {
    for entry in fs::read_dir(work)? {
        let name = entry?.file_name().to_string_lossy().into_owned();
        let index = name
            .strip_prefix("items-")
            .and_then(|s| s.strip_suffix(".parquet").or_else(|| s.strip_suffix(".parquet.tmp")))
            .and_then(|s| s.parse::<u32>().ok());
        if index.is_some_and(|i| i >= from) {
            fs::remove_file(work.join(&name))?;
        }
    }
    Ok(())
}

#[derive(Default)]
struct PartBuf {
    items: Vec<Item>,
    edges: Vec<(u32, u32)>,
    counts: Counts,
    lines: u64,
}

fn flush_part(work: &Path, progress: &mut Progress, edges_file: &mut BufWriter<File>, buf: &mut PartBuf) -> Result<()> {
    store::write_items(&part_path(work, progress.parts), Stage::Part, &buf.items)?;
    edges_file.write_all(&encode_edges(&buf.edges))?;
    edges_file.flush()?;
    edges_file.get_ref().sync_all()?;
    progress.p279_bytes += (buf.edges.len() * 8) as u64;
    progress.lines_done += buf.lines;
    progress.parts += 1;
    progress.counts.add(&buf.counts);
    save_progress(work, progress)?;
    eprintln!(
        "part {}: {} lines total, {} items kept total",
        progress.parts, progress.lines_done, progress.counts.items_kept
    );
    *buf = PartBuf::default();
    Ok(())
}

/// Returns `Some(parts)` if the run stopped early (`stop_after_parts`), else `None`.
fn stage_a(o: &ExtractOptions, work: &Path) -> Result<Option<u32>> {
    let batch = o.part_lines.min(BATCH_LINES);
    if o.part_lines == 0 || o.part_lines % batch != 0 {
        bail!("--part-lines must be 1..={BATCH_LINES} or a multiple of {BATCH_LINES}");
    }
    let mut progress = if o.resume {
        let p = load_progress(work).context("--resume needs an earlier run")?;
        if p.complete {
            return Ok(None);
        }
        OpenOptions::new().write(true).open(edges_path(work))?.set_len(p.p279_bytes)?;
        remove_parts_from(work, p.parts)?;
        p
    } else {
        if progress_path(work).exists() {
            bail!("{} has an earlier run. Use --resume, or delete the directory.", work.display());
        }
        fs::create_dir_all(work)?;
        File::create(edges_path(work))?;
        let p = Progress::default();
        save_progress(work, &p)?;
        p
    };

    let (tx, rx) = sync_channel::<Vec<String>>(8);
    let dump = o.dump.clone();
    let skip = progress.lines_done;
    let reader = thread::spawn(move || -> Result<()> {
        let mut lines = open_dump(&dump)?.lines();
        for _ in 0..skip {
            if lines.next().transpose()?.is_none() {
                return Ok(());
            }
        }
        let mut buf = Vec::with_capacity(batch as usize);
        for line in lines {
            buf.push(line?);
            if buf.len() as u64 == batch {
                let full = std::mem::replace(&mut buf, Vec::with_capacity(batch as usize));
                if tx.send(full).is_err() {
                    return Ok(()); // the consumer stopped
                }
            }
        }
        if !buf.is_empty() {
            let _ = tx.send(buf);
        }
        Ok(())
    });

    let mut edges_file = BufWriter::new(OpenOptions::new().append(true).open(edges_path(work))?);
    let mut buf = PartBuf::default();
    let mut parts_this_run = 0u32;
    let mut stopped = false;
    for lines in rx.iter() {
        let results: Vec<LineResult> = lines.par_iter().map(|l| process_line(l)).collect();
        buf.lines += lines.len() as u64;
        for r in results {
            buf.counts.add(&r.counts);
            buf.edges.extend(r.edges);
            if let Some(item) = r.item {
                buf.items.push(item);
            }
        }
        if buf.lines >= o.part_lines {
            flush_part(work, &mut progress, &mut edges_file, &mut buf)?;
            parts_this_run += 1;
            if o.stop_after_parts == Some(parts_this_run) {
                stopped = true;
                break;
            }
        }
    }
    drop(rx);
    reader.join().map_err(|_| anyhow!("dump reader thread panicked"))??;
    if stopped {
        return Ok(Some(progress.parts));
    }
    if buf.lines > 0 {
        flush_part(work, &mut progress, &mut edges_file, &mut buf)?;
    }
    progress.complete = true;
    save_progress(work, &progress)?;
    Ok(None)
}

fn stage_b(o: &ExtractOptions, work: &Path) -> Result<Report> {
    let progress = load_progress(work).context("no extract run found")?;
    if !progress.complete {
        bail!("Stage A is not complete. Run extract again with --resume.");
    }
    let groups = Groups::load(&o.groups)?;
    let globes = Globes::load(&o.globes)?;
    let graph = ClassGraph::load(&edges_path(work))?;
    let mut classifier = Classifier::new(&graph, &groups);
    let mut all = Vec::new();
    for i in 0..progress.parts {
        let mut part = store::read_items(&part_path(work, i))?;
        for it in &mut part {
            it.group = Some(classifier.classify(&it.p31, it.globe));
            it.p31 = Vec::new();
        }
        all.append(&mut part);
    }
    all.sort_by_key(|i| i.qid);
    store::write_items(&o.out, Stage::Final, &all)?;

    let mut per_globe = BTreeMap::new();
    let mut per_group = BTreeMap::new();
    for it in &all {
        *per_globe.entry(globes.slug_and_name(it.globe).0).or_insert(0) += 1;
        let g = it.group.expect("group set above") as usize;
        *per_group.entry(groups.defs[g].id.clone()).or_insert(0) += 1;
    }
    let report = Report { counts: progress.counts, per_globe, per_group };
    fs::write(report_path(&o.out), serde_json::to_vec_pretty(&report)?)?;
    Ok(report)
}

pub fn run(o: &ExtractOptions) -> Result<Outcome> {
    let work = work_dir(&o.out);
    if !o.classify_only {
        if let Some(parts) = stage_a(o, &work)? {
            return Ok(Outcome::Stopped { parts });
        }
    }
    Ok(Outcome::Done(stage_b(o, &work)?))
}
```

- [ ] **Step 4: Replace `builder/src/main.rs` with the CLI**

```rust
use std::path::PathBuf;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};

use builder::extract::{self, ExtractOptions, Outcome};

#[derive(Parser)]
#[command(name = "builder", about = "histmap data builder")]
struct Cli {
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Read the Wikidata dump and write items.parquet (spec section 3).
    Extract {
        /// Wikidata JSON dump (.json or .json.gz). Not needed with --classify-only.
        #[arg(long)]
        dump: Option<PathBuf>,
        #[arg(long)]
        out: PathBuf,
        #[arg(long, default_value = "groups.toml")]
        groups: PathBuf,
        #[arg(long, default_value = "globes.toml")]
        globes: PathBuf,
        #[arg(long, default_value_t = 5_000_000)]
        part_lines: u64,
        /// Continue a stopped run.
        #[arg(long)]
        resume: bool,
        /// Run Stage B only (for example after a change to groups.toml).
        #[arg(long)]
        classify_only: bool,
        #[arg(long, hide = true)]
        stop_after_parts: Option<u32>,
    },
}

fn main() -> Result<()> {
    match Cli::parse().cmd {
        Cmd::Extract { dump, out, groups, globes, part_lines, resume, classify_only, stop_after_parts } => {
            if dump.is_none() && !classify_only {
                bail!("--dump is required (except with --classify-only)");
            }
            let o = ExtractOptions {
                dump: dump.unwrap_or_default(),
                out,
                groups,
                globes,
                part_lines,
                resume,
                classify_only,
                stop_after_parts,
            };
            match extract::run(&o)? {
                Outcome::Stopped { parts } => eprintln!("stopped after part {parts}; run again with --resume"),
                Outcome::Done(report) => println!("{}", serde_json::to_string_pretty(&report)?),
            }
        }
    }
    Ok(())
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `CARGO test --test extract`
Expected: `6 passed`.
Run: `CARGO test` → all pass.

- [ ] **Step 6: Check the CLI help**

Run: `CARGO run -q -- extract --help`
Expected: the help text lists `--dump`, `--out`, `--groups`, `--globes`, `--part-lines`, `--resume`, `--classify-only` (not `--stop-after-parts`).

- [ ] **Step 7: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/src builder/tests
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: extract pipeline with parts, resume and classification

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Eras, projection, and thinning

**Files:**
- Create: `builder/src/eras.rs`, `builder/src/project.rs`, `builder/src/thin.rs`
- Modify: `builder/src/lib.rs` (add `pub mod eras;`, `pub mod project;`, `pub mod thin;`)

**Interfaces:**
- Consumes: `model::MAX_LAT`.
- Produces:
  - `builder::eras::ERA_COUNT: usize = 9`; `era_mask(start: Option<i32>, end: Option<i32>, current_year: i32) -> u16` (bit 0 = undated, bits 1–8 = eras 1–8 of spec 4.3); `current_year() -> i32`
  - `builder::project::mercator(lon: f64, lat: f64) -> (f64, f64)` (both in [0, 1)); `tile_of(x: f64, y: f64, z: u8) -> (u32, u32)`; `pixel_in_tile(x: f64, y: f64, z: u8, tx: u32, ty: u32, extent: u32) -> (i32, i32)`
  - `builder::thin::ThinInput { pub x: f64, pub y: f64, pub importance: u16, pub qid: u32, pub eras: u16 }`; `min_zooms(items: &[ThinInput], max_zoom: u8, limit: u32) -> Vec<u8>`

- [ ] **Step 1: Write the failing tests**

`builder/src/eras.rs`:
```rust
//! Eras for thinning (spec 4.3).

#[cfg(test)]
mod tests {
    use super::*;

    fn bits(m: u16) -> Vec<usize> {
        (0..ERA_COUNT).filter(|i| m & (1 << i) != 0).collect()
    }

    #[test]
    fn undated_is_bit_zero() {
        assert_eq!(bits(era_mask(None, None, 2026)), vec![0]);
    }

    #[test]
    fn single_years() {
        assert_eq!(bits(era_mask(Some(-3000), Some(-3000), 2026)), vec![1]);
        assert_eq!(bits(era_mask(Some(-500), Some(-500), 2026)), vec![1]);
        assert_eq!(bits(era_mask(Some(-499), Some(-499), 2026)), vec![2]);
        assert_eq!(bits(era_mask(Some(-489), Some(-489), 2026)), vec![2]);
        assert_eq!(bits(era_mask(Some(1949), Some(1950), 2026)), vec![7, 8]);
    }

    #[test]
    fn open_end_continues_to_current_year() {
        assert_eq!(bits(era_mask(Some(1200), None, 2026)), vec![4, 5, 6, 7, 8]);
        assert_eq!(bits(era_mask(Some(2030), None, 2026)), vec![8]);
    }

    #[test]
    fn current_year_is_plausible() {
        let y = current_year();
        assert!((2026..2100).contains(&y), "{y}");
    }
}
```

`builder/src/project.rs`:
```rust
//! Web Mercator projection and tile coordinates.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn center_and_edges() {
        let (x, y) = mercator(0.0, 0.0);
        assert!((x - 0.5).abs() < 1e-12 && (y - 0.5).abs() < 1e-12);
        let (x, _) = mercator(180.0, 0.0);
        assert!(x < 1.0);
        let (x, _) = mercator(-180.0, 0.0);
        assert_eq!(x, 0.0);
        let (_, y) = mercator(0.0, 85.0);
        assert!(y > 0.0 && y < 0.01, "{y}");
        let (_, y) = mercator(0.0, -90.0); // clamped to −85
        assert!(y < 1.0 && y > 0.99, "{y}");
    }

    #[test]
    fn tiles_and_pixels() {
        assert_eq!(tile_of(0.5, 0.5, 0), (0, 0));
        assert_eq!(tile_of(0.5, 0.5, 1), (1, 1));
        assert_eq!(tile_of(0.2, 0.7, 2), (0, 2));
        assert_eq!(pixel_in_tile(0.5, 0.5, 1, 1, 1, 4096), (0, 0));
        assert_eq!(pixel_in_tile(0.75, 0.25, 1, 1, 0, 4096), (2048, 2048));
    }
}
```

`builder/src/thin.rs`:
```rust
//! Minimum zoom for each item: per-tile, per-era limit (spec 4.3).

#[cfg(test)]
mod tests {
    use super::*;

    const UNDATED: u16 = 1;
    const ERA8: u16 = 1 << 8;
    const ERA7_8: u16 = (1 << 7) | (1 << 8);

    fn it(x: f64, y: f64, importance: u16, qid: u32, eras: u16) -> ThinInput {
        ThinInput { x, y, importance, qid, eras }
    }

    #[test]
    fn higher_importance_wins_until_items_separate() {
        let items = [it(0.1, 0.1, 1, 1, UNDATED), it(0.9, 0.9, 5, 2, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![1, 0]);
    }

    #[test]
    fn eras_have_separate_limits() {
        let items = [it(0.1, 0.1, 9, 1, UNDATED), it(0.2, 0.2, 1, 2, ERA8)];
        assert_eq!(min_zooms(&items, 12, 1), vec![0, 0]);
    }

    #[test]
    fn items_that_never_fit_get_max_zoom() {
        let items = [it(0.3, 0.3, 9, 1, UNDATED), it(0.3, 0.3, 1, 2, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![0, 12]);
    }

    #[test]
    fn inherited_items_count_first() {
        // limit 2. At z0: N (50) and Q (40) fill era 8; P (30) does not fit; M (5) fits by era 7.
        // At z1, tile (0,0) inherits N and M (era 8 count = 2), so P still does not fit,
        // although P is more important than M. P fits at z2, where it is alone.
        let n = it(0.10, 0.10, 50, 1, ERA8);
        let q = it(0.90, 0.90, 40, 2, ERA8);
        let p = it(0.30, 0.30, 30, 3, ERA8);
        let m = it(0.10, 0.11, 5, 4, ERA7_8);
        assert_eq!(min_zooms(&[n, q, p, m], 12, 2), vec![0, 0, 2, 0]);
    }

    #[test]
    fn equal_importance_uses_qid_order() {
        let items = [it(0.3, 0.3, 5, 20, UNDATED), it(0.3, 0.3, 5, 10, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![12, 0]);
    }
}
```

Add the three modules to `builder/src/lib.rs`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `CARGO test eras`, `CARGO test project`, `CARGO test thin`
Expected: compile errors.

- [ ] **Step 3: Write the implementations above the test modules**

`builder/src/eras.rs`:
```rust
use std::time::{SystemTime, UNIX_EPOCH};

/// Bit 0 = undated, bits 1..=8 = eras 1..=8.
pub const ERA_COUNT: usize = 9;

/// Inclusive year ranges of eras 1..=8 (astronomical years).
const ERAS: [(i32, i32); 8] = [
    (i32::MIN, -500), // before 500 BCE
    (-499, 499),
    (500, 999),
    (1000, 1499),
    (1500, 1799),
    (1800, 1899),
    (1900, 1949),
    (1950, i32::MAX),
];

/// The eras that the date range touches. An open end continues to `current_year`.
pub fn era_mask(start: Option<i32>, end: Option<i32>, current_year: i32) -> u16 {
    let Some(s) = start else { return 1 };
    let e = end.unwrap_or(current_year.max(s));
    let (lo, hi) = (s.min(e), s.max(e));
    let mut mask = 0;
    for (i, (a, b)) in ERAS.iter().enumerate() {
        if lo <= *b && hi >= *a {
            mask |= 1 << (i + 1);
        }
    }
    mask
}

pub fn current_year() -> i32 {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    1970 + (secs / 31_556_952) as i32
}
```

`builder/src/project.rs`:
```rust
use std::f64::consts::PI;

use crate::model::MAX_LAT;

const BELOW_ONE: f64 = 1.0 - 1e-12;

/// Longitude/latitude → Web Mercator unit square, x and y in [0, 1). y = 0 is north.
pub fn mercator(lon: f64, lat: f64) -> (f64, f64) {
    let phi = lat.clamp(-MAX_LAT, MAX_LAT).to_radians();
    let x = (lon + 180.0) / 360.0;
    let y = (1.0 - (phi.tan() + 1.0 / phi.cos()).ln() / PI) / 2.0;
    (x.clamp(0.0, BELOW_ONE), y.clamp(0.0, BELOW_ONE))
}

pub fn tile_of(x: f64, y: f64, z: u8) -> (u32, u32) {
    let n = (1u64 << z) as f64;
    ((x * n) as u32, (y * n) as u32)
}

/// Position inside tile (tx, ty) in tile units (0..extent).
pub fn pixel_in_tile(x: f64, y: f64, z: u8, tx: u32, ty: u32, extent: u32) -> (i32, i32) {
    let n = (1u64 << z) as f64;
    let e = f64::from(extent);
    (((x * n - f64::from(tx)) * e).floor() as i32, ((y * n - f64::from(ty)) * e).floor() as i32)
}
```

`builder/src/thin.rs`:
```rust
use std::collections::HashMap;

use crate::eras::ERA_COUNT;
use crate::project::tile_of;

#[derive(Debug, Clone, Copy)]
pub struct ThinInput {
    pub x: f64,
    pub y: f64,
    pub importance: u16,
    pub qid: u32,
    /// Era bit mask from `eras::era_mask`.
    pub eras: u16,
}

fn eras_of(mask: u16) -> impl Iterator<Item = u8> {
    (0..ERA_COUNT as u8).filter(move |e| mask & (1 << e) != 0)
}

/// For each item, the lowest zoom where its tile keeps it. At `max_zoom` all items are kept.
///
/// Zoom by zoom: items kept at the zoom before count toward the limit first (they are kept
/// again). Then, in order of importance (then QID), a new item is kept if at least one of its
/// eras is below `limit` in its tile. A kept item increments the count of all its eras.
pub fn min_zooms(items: &[ThinInput], max_zoom: u8, limit: u32) -> Vec<u8> {
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by(|&a, &b| {
        items[b].importance.cmp(&items[a].importance).then(items[a].qid.cmp(&items[b].qid))
    });
    let mut min_zoom = vec![max_zoom; items.len()];
    let mut kept = vec![false; items.len()];
    for z in 0..max_zoom {
        let mut counts: HashMap<(u32, u32, u8), u32> = HashMap::new();
        let tile = |i: usize| tile_of(items[i].x, items[i].y, z);
        for &i in &order {
            if kept[i] {
                let (tx, ty) = tile(i);
                for e in eras_of(items[i].eras) {
                    *counts.entry((tx, ty, e)).or_default() += 1;
                }
            }
        }
        for &i in &order {
            if kept[i] {
                continue;
            }
            let (tx, ty) = tile(i);
            let fits = eras_of(items[i].eras).any(|e| counts.get(&(tx, ty, e)).copied().unwrap_or(0) < limit);
            if fits {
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `CARGO test eras` → `4 passed`; `CARGO test project` → `2 passed`; `CARGO test thin` → `5 passed`.

- [ ] **Step 5: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/src
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: eras, mercator projection and per-era thinning

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Tiles (MVT + PMTiles, globes.json, groups.json, CLI)

**Files:**
- Create: `builder/src/tiles.rs`, `builder/tests/common/mod.rs`, `builder/tests/tiles.rs`
- Modify: `builder/src/lib.rs` (add `pub mod tiles;`), `builder/src/main.rs` (add the `tiles` subcommand)

**Interfaces:**
- Consumes: `store::read_items`, `config::{Groups, Globes}`, `eras::{era_mask, current_year}`, `project::{mercator, tile_of, pixel_in_tile}`, `thin::{ThinInput, min_zooms}`, `model::{Item, MAX_LAT}`.
- Produces:
  - `builder::tiles::TilesOptions { pub items: PathBuf, pub out_dir: PathBuf, pub groups: PathBuf, pub globes: PathBuf, pub max_zoom: u8, pub limit: u32, pub current_year: i32 }`
  - `builder::tiles::GlobeEntry { pub qid: u32, pub slug: String, pub name: String, pub count: u64, pub file: String }` (the `globes.json` schema of spec 4.1)
  - `builder::tiles::GroupEntry { pub index: u8, pub id: String, pub name: String, pub color: String }` (`groups.json`, for Plan B)
  - `builder::tiles::run(o: &TilesOptions) -> anyhow::Result<Vec<GlobeEntry>>`
  - `builder::tiles::EXTENT: u32 = 4096`
  - CLI: `builder tiles --items <path> --out <dir> [--groups groups.toml] [--globes globes.toml] [--max-zoom 12] [--limit 200] [--current-year <year>]`

- [ ] **Step 1: Write the test helpers `builder/tests/common/mod.rs`**

```rust
//! Test helpers: read a tile from a PMTiles file and decode MVT.
#![allow(dead_code)]

use std::collections::HashMap;
use std::path::Path;

use prost::Message;

#[derive(Clone, PartialEq, Message)]
pub struct VtTile {
    #[prost(message, repeated, tag = "3")]
    pub layers: Vec<VtLayer>,
}

#[derive(Clone, PartialEq, Message)]
pub struct VtLayer {
    #[prost(string, tag = "1")]
    pub name: String,
    #[prost(message, repeated, tag = "2")]
    pub features: Vec<VtFeature>,
    #[prost(string, repeated, tag = "3")]
    pub keys: Vec<String>,
    #[prost(message, repeated, tag = "4")]
    pub values: Vec<VtValue>,
    #[prost(uint32, tag = "5")]
    pub extent: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct VtFeature {
    #[prost(uint64, tag = "1")]
    pub id: u64,
    #[prost(uint32, repeated, tag = "2")]
    pub tags: Vec<u32>,
    #[prost(int32, tag = "3")]
    pub geom_type: i32,
    #[prost(uint32, repeated, tag = "4")]
    pub geometry: Vec<u32>,
}

#[derive(Clone, PartialEq, Message)]
pub struct VtValue {
    #[prost(string, optional, tag = "1")]
    pub string_value: Option<String>,
    #[prost(double, optional, tag = "3")]
    pub double_value: Option<f64>,
    #[prost(int64, optional, tag = "4")]
    pub int_value: Option<i64>,
    #[prost(uint64, optional, tag = "5")]
    pub uint_value: Option<u64>,
    #[prost(sint64, optional, tag = "6")]
    pub sint_value: Option<i64>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Prop {
    Str(String),
    Int(i64),
}

/// Decoded feature: properties by key.
pub type Props = HashMap<String, Prop>;

pub fn decode(bytes: &[u8]) -> Vec<(String, Vec<Props>)> {
    let tile = VtTile::decode(bytes).expect("valid MVT");
    tile.layers
        .into_iter()
        .map(|l| {
            let feats = l
                .features
                .iter()
                .map(|f| {
                    f.tags
                        .chunks(2)
                        .map(|kv| {
                            let v = &l.values[kv[1] as usize];
                            let p = if let Some(s) = &v.string_value {
                                Prop::Str(s.clone())
                            } else if let Some(i) = v.sint_value.or(v.int_value) {
                                Prop::Int(i)
                            } else if let Some(u) = v.uint_value {
                                Prop::Int(u as i64)
                            } else {
                                panic!("unexpected MVT value type {v:?}")
                            };
                            (l.keys[kv[0] as usize].clone(), p)
                        })
                        .collect()
                })
                .collect();
            (l.name, feats)
        })
        .collect()
}

/// Reads and decompresses one tile. `None` if the tile does not exist.
pub fn read_tile(path: &Path, z: u8, x: u32, y: u32) -> Option<Vec<u8>> {
    let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
    rt.block_on(async {
        let backend = pmtiles::MmapBackend::try_from(path).await.unwrap();
        let reader = pmtiles::AsyncPmTilesReader::try_from_source(backend).await.unwrap();
        reader
            .get_tile_decompressed(pmtiles::TileCoord::new(z, x, y).unwrap())
            .await
            .unwrap()
            .map(|b| b.to_vec())
    })
}

pub fn int(p: &Props, k: &str) -> Option<i64> {
    match p.get(k) {
        Some(Prop::Int(i)) => Some(*i),
        _ => None,
    }
}

pub fn string(p: &Props, k: &str) -> Option<String> {
    match p.get(k) {
        Some(Prop::Str(s)) => Some(s.clone()),
        _ => None,
    }
}
```

- [ ] **Step 2: Write the failing integration test `builder/tests/tiles.rs`**

```rust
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
    })
    .unwrap_err()
    .to_string();
    assert!(err.contains("group"), "{err}");
}
```

Add `pub mod tiles;` to `builder/src/lib.rs`.

- [ ] **Step 3: Run the test to verify it fails**

Run: `CARGO test --test tiles`
Expected: compile errors (`could not find tiles in builder`).

- [ ] **Step 4: Write `builder/src/tiles.rs`**

```rust
//! `builder tiles`: one PMTiles file per globe, plus globes.json and groups.json (spec 4).

use std::collections::{BTreeMap, HashMap};
use std::fs::{self, File};
use std::io::BufWriter;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use mvt::{GeomEncoder, GeomType, Tile};
use pmtiles::{Compression, PmTilesWriter, TileCoord, TileId, TileType};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};

use crate::config::{Globes, Groups};
use crate::eras::era_mask;
use crate::model::{Item, MAX_LAT};
use crate::project::{mercator, pixel_in_tile, tile_of};
use crate::store;
use crate::thin::{ThinInput, min_zooms};

pub const EXTENT: u32 = 4096;

pub struct TilesOptions {
    pub items: PathBuf,
    pub out_dir: PathBuf,
    pub groups: PathBuf,
    pub globes: PathBuf,
    pub max_zoom: u8,
    pub limit: u32,
    pub current_year: i32,
}

/// One row of globes.json (spec 4.1).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct GlobeEntry {
    pub qid: u32,
    pub slug: String,
    pub name: String,
    pub count: u64,
    pub file: String,
}

/// One row of groups.json: the meaning of the tile property `g`.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct GroupEntry {
    pub index: u8,
    pub id: String,
    pub name: String,
    pub color: String,
}

fn metadata_json(slug: &str, max_zoom: u8) -> String {
    serde_json::json!({
        "name": format!("histmap {slug}"),
        "format": "pbf",
        "attribution": "Wikidata (CC0)",
        "vector_layers": [{
            "id": "items",
            "minzoom": 0,
            "maxzoom": max_zoom,
            "fields": {
                "qid": "Number", "title": "String", "label": "String", "s": "Number",
                "e": "Number", "g": "Number", "i": "Number", "u": "Number"
            }
        }]
    })
    .to_string()
}

/// Encodes one tile. `idx` is already in importance order.
fn encode_tile(items: &[Item], xy: &[(f64, f64)], idx: &[usize], z: u8, tx: u32, ty: u32) -> Result<Vec<u8>> {
    let mut tile = Tile::new(EXTENT);
    let mut layer = tile.create_layer("items");
    for &i in idx {
        let it = &items[i];
        let (px, py) = pixel_in_tile(xy[i].0, xy[i].1, z, tx, ty, EXTENT);
        let geom = GeomEncoder::new(GeomType::Point).point(f64::from(px), f64::from(py))?.encode()?;
        let mut f = layer.into_feature(geom);
        f.set_id(u64::from(it.qid));
        f.add_tag_uint("qid", u64::from(it.qid));
        f.add_tag_string("title", &it.title);
        if it.label != it.title {
            f.add_tag_string("label", &it.label);
        }
        match it.start_year {
            Some(s) => {
                f.add_tag_sint("s", i64::from(s));
                if let Some(e) = it.end_year {
                    f.add_tag_sint("e", i64::from(e));
                }
            }
            None => f.add_tag_uint("u", 1),
        }
        let g = it.group.with_context(|| format!("item Q{} has no group", it.qid))?;
        f.add_tag_uint("g", u64::from(g));
        f.add_tag_uint("i", u64::from(it.importance));
        layer = f.into_layer();
    }
    tile.add_layer(layer)?;
    Ok(tile.to_bytes()?)
}

fn write_globe(items: &[Item], path: &Path, slug: &str, o: &TilesOptions) -> Result<()> {
    let xy: Vec<(f64, f64)> = items.iter().map(|i| mercator(i.lon, i.lat)).collect();
    let thin: Vec<ThinInput> = items
        .iter()
        .zip(&xy)
        .map(|(i, &(x, y))| ThinInput {
            x,
            y,
            importance: i.importance,
            qid: i.qid,
            eras: era_mask(i.start_year, i.end_year, o.current_year),
        })
        .collect();
    let min_zoom = min_zooms(&thin, o.max_zoom, o.limit);

    let file = File::create(path).with_context(|| format!("create {}", path.display()))?;
    let mut w = PmTilesWriter::new(TileType::Mvt)
        .tile_compression(Compression::Gzip)
        .min_zoom(0)
        .max_zoom(o.max_zoom)
        .bounds(-180.0, -MAX_LAT, 180.0, MAX_LAT)
        .center(0.0, 0.0)
        .center_zoom(0)
        .metadata(&metadata_json(slug, o.max_zoom))
        .create(BufWriter::new(file))?;

    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by(|&a, &b| items[b].importance.cmp(&items[a].importance).then(items[a].qid.cmp(&items[b].qid)));

    for z in 0..=o.max_zoom {
        let mut by_tile: HashMap<(u32, u32), Vec<usize>> = HashMap::new();
        for &i in &order {
            if min_zoom[i] <= z {
                by_tile.entry(tile_of(xy[i].0, xy[i].1, z)).or_default().push(i);
            }
        }
        let mut tiles = by_tile
            .into_iter()
            .map(|((x, y), v)| {
                let c = TileCoord::new(z, x, y)?;
                Ok((TileId::from(c).value(), c, v))
            })
            .collect::<Result<Vec<_>>>()?;
        tiles.sort_by_key(|t| t.0); // PMTiles wants increasing tile IDs
        let encoded = tiles
            .par_iter()
            .map(|(_, c, v)| encode_tile(items, &xy, v, c.z(), c.x(), c.y()))
            .collect::<Result<Vec<_>>>()?;
        for ((_, c, _), bytes) in tiles.iter().zip(encoded) {
            w.add_tile(*c, &bytes)?;
        }
    }
    w.finalize()?;
    Ok(())
}

pub fn run(o: &TilesOptions) -> Result<Vec<GlobeEntry>> {
    let items = store::read_items(&o.items)?;
    if items.iter().any(|i| i.group.is_none()) {
        bail!("{} is not a final items file (it has no group column)", o.items.display());
    }
    let groups = Groups::load(&o.groups)?;
    let globes = Globes::load(&o.globes)?;
    fs::create_dir_all(&o.out_dir)?;

    let mut by_globe: BTreeMap<u32, Vec<Item>> = BTreeMap::new();
    for it in items {
        by_globe.entry(it.globe).or_default().push(it);
    }
    let mut entries = Vec::new();
    for (qid, list) in &by_globe {
        let (slug, name) = globes.slug_and_name(*qid);
        let file = format!("{slug}.pmtiles");
        eprintln!("{slug}: {} items", list.len());
        write_globe(list, &o.out_dir.join(&file), &slug, o)?;
        entries.push(GlobeEntry { qid: *qid, slug, name, count: list.len() as u64, file });
    }
    entries.sort_by(|a, b| b.count.cmp(&a.count).then(a.qid.cmp(&b.qid)));
    fs::write(o.out_dir.join("globes.json"), serde_json::to_vec_pretty(&entries)?)?;

    let group_rows: Vec<GroupEntry> = groups
        .defs
        .iter()
        .enumerate()
        .map(|(i, d)| GroupEntry { index: i as u8, id: d.id.clone(), name: d.name.clone(), color: d.color.clone() })
        .collect();
    fs::write(o.out_dir.join("groups.json"), serde_json::to_vec_pretty(&group_rows)?)?;
    Ok(entries)
}
```

- [ ] **Step 5: Add the `tiles` subcommand to `builder/src/main.rs`**

Add to the `use` lines:
```rust
use builder::eras::current_year;
use builder::tiles::{self, TilesOptions};
```

Add this variant to `enum Cmd`:
```rust
    /// Write one PMTiles file per globe, globes.json and groups.json (spec section 4).
    Tiles {
        #[arg(long)]
        items: PathBuf,
        /// Output directory.
        #[arg(long)]
        out: PathBuf,
        #[arg(long, default_value = "groups.toml")]
        groups: PathBuf,
        #[arg(long, default_value = "globes.toml")]
        globes: PathBuf,
        #[arg(long, default_value_t = 12)]
        max_zoom: u8,
        /// Items for each era for each tile below max zoom.
        #[arg(long, default_value_t = 200)]
        limit: u32,
        /// Year used for "open" end dates. Default: the current year.
        #[arg(long)]
        current_year: Option<i32>,
    },
```

Add this arm to the `match` in `main`:
```rust
        Cmd::Tiles { items, out, groups, globes, max_zoom, limit, current_year: year } => {
            let entries = tiles::run(&TilesOptions {
                items,
                out_dir: out,
                groups,
                globes,
                max_zoom,
                limit,
                current_year: year.unwrap_or_else(current_year),
            })?;
            println!("{}", serde_json::to_string_pretty(&entries)?);
        }
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `CARGO test --test tiles`
Expected: `5 passed`.
Run: `CARGO test` → all pass.

- [ ] **Step 7: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add builder/src builder/tests
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: MVT/PMTiles output with globes.json and groups.json

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 9: Real sample fixture, smoke test, and runbook

**Files:**
- Create: `scripts/make-sample-fixture.mjs`, `builder/tests/fixtures/sample-dump.json` (generated), `builder/tests/sample.rs`, `builder/README.md`

**Interfaces:**
- Consumes: `extract::run`, `tiles::run`, `store::read_items`.
- Produces: a committed fixture of ~60 real, trimmed Wikidata items (Earth BCE battles, castles with inception, undated cities, Moon and Mars features) in the dump line format; a smoke test; the full-run runbook. Plan B uses `builder tiles` output of this fixture as its sample tiles.

- [ ] **Step 1: Write `scripts/make-sample-fixture.mjs`**

```js
// Makes builder/tests/fixtures/sample-dump.json: real Wikidata items, trimmed to the fields
// the builder reads, in the dump layout ("[", one entity per line with ",", "]").
import { writeFileSync } from 'node:fs';

const UA = 'histmap-builder/0.1 (make-sample-fixture script)';
const KEEP_CLAIMS = ['P625', 'P31', 'P279', 'P585', 'P571', 'P580', 'P1619', 'P582', 'P576'];
const ENWIKI = '?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.';

const QUERIES = {
  bce_battles: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q178561; wdt:P625 ?c; wdt:P585 ?d. ${ENWIKI} FILTER(YEAR(?d) < 0) } ORDER BY ?item LIMIT 15`,
  castles: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q23413; wdt:P625 ?c; wdt:P571 ?d. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
  undated_cities: `SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q515; wdt:P625 ?c. ${ENWIKI} FILTER NOT EXISTS { ?item wdt:P571 ?x } } ORDER BY ?item LIMIT 15`,
  moon: `SELECT DISTINCT ?item WHERE { ?item p:P625/psv:P625/wikibase:geoGlobe wd:Q405. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
  mars: `SELECT DISTINCT ?item WHERE { ?item p:P625/psv:P625/wikibase:geoGlobe wd:Q111. ${ENWIKI} } ORDER BY ?item LIMIT 10`,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sparql(query) {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' } });
  if (!res.ok) throw new Error(`SPARQL HTTP ${res.status}`);
  const json = await res.json();
  return json.results.bindings.map((b) => b.item.value.split('/').pop());
}

async function entity(qid) {
  const res = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`EntityData ${qid}: HTTP ${res.status}`);
  const json = await res.json();
  return Object.values(json.entities)[0];
}

function trim(e) {
  const claims = {};
  for (const p of KEEP_CLAIMS) if (e.claims?.[p]) claims[p] = e.claims[p];
  const sitelinks = {};
  for (const [k, v] of Object.entries(e.sitelinks ?? {})) sitelinks[k] = { site: k, title: v.title, badges: [] };
  const en = e.labels?.en;
  return {
    type: e.type,
    id: e.id,
    labels: en ? { en } : [],
    claims: Object.keys(claims).length ? claims : [],
    sitelinks: Object.keys(sitelinks).length ? sitelinks : [],
  };
}

const ids = [];
for (const [name, q] of Object.entries(QUERIES)) {
  const found = await sparql(q);
  console.log(`${name}: ${found.length} items`);
  ids.push(...found);
  await sleep(1000);
}
const lines = [];
for (const qid of [...new Set(ids)]) {
  const e = trim(await entity(qid));
  console.log(`${qid}  ${e.labels.en?.value ?? '(no label)'}`);
  lines.push(JSON.stringify(e));
  await sleep(200);
}
writeFileSync('builder/tests/fixtures/sample-dump.json', `[\n${lines.join(',\n')}\n]\n`);
console.log(`wrote ${lines.length} entities`);
```

- [ ] **Step 2: Run the script and check the output**

Run (Windows, in the repository): `node scripts/make-sample-fixture.mjs`
Expected: five lines `<name>: N items` (each N > 0), one line per entity, and `wrote <about 60> entities`. The file `builder/tests/fixtures/sample-dump.json` exists. If a query returns 0 items or the service answers with an error, run the script again after one minute (WDQS is sometimes busy).

- [ ] **Step 3: Write the smoke test `builder/tests/sample.rs`**

```rust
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
    })
    .unwrap();
    assert_eq!(entries[0].slug, "earth");
    assert!(entries.iter().all(|e| dir.path().join("tiles").join(&e.file).exists()));
}
```

- [ ] **Step 4: Run the smoke test**

Run: `CARGO test --test sample`
Expected: `1 passed`.
Run: `CARGO test` → all pass.

- [ ] **Step 5: Write `builder/README.md` (runbook)**

````markdown
# histmap builder

Rust tool that makes the histmap marker tiles from the Wikidata JSON dump.
Design: `docs/superpowers/specs/2026-09-28-histmap-design.md`.

Rust is installed in WSL (Ubuntu) only. Run all commands in WSL.

## Build and test

```bash
cd /mnt/c/Users/Jerem/Projects/histmap/builder
export CARGO_TARGET_DIR=$HOME/.cache/histmap-target
cargo test
cargo build --release
```

The binary is `$CARGO_TARGET_DIR/release/builder`.

## Full run

1. Download the dump (about 155 GB) into the WSL file system, not into `/mnt/c`:

   ```bash
   mkdir -p ~/histmap-data && cd ~/histmap-data
   wget -c https://dumps.wikimedia.org/wikidatawiki/entities/latest-all.json.gz
   ```

2. Extract (some hours). The run writes `items.parquet.work/` with parts and a progress file.

   ```bash
   B=$CARGO_TARGET_DIR/release/builder
   cd /mnt/c/Users/Jerem/Projects/histmap/builder
   $B extract --dump ~/histmap-data/latest-all.json.gz --out ~/histmap-data/items.parquet
   ```

   If the run stops, run the same command with `--resume` added.
   After a change to `groups.toml`, run it with `--classify-only` (minutes).
   The report is `~/histmap-data/items.report.json`.

3. Tiles (minutes):

   ```bash
   $B tiles --items ~/histmap-data/items.parquet --out ~/histmap-data/tiles
   ```

   Output: `<globe>.pmtiles` for each globe, `globes.json`, `groups.json`.

## Checks

- `node scripts/verify-qids.mjs` (from Windows, in the repository root) checks the QIDs in
  `groups.toml` and `globes.toml`.
- `node scripts/make-sample-fixture.mjs` makes `tests/fixtures/sample-dump.json` again.
````

- [ ] **Step 6: Commit**

```bash
git -C /c/Users/Jerem/Projects/histmap add scripts/make-sample-fixture.mjs builder/tests builder/README.md
git -C /c/Users/Jerem/Projects/histmap commit -m "builder: real sample fixture, smoke test and runbook

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

## After this plan

- The full run on the real dump (README "Full run") downloads about 155 GB and runs for hours. **Ask the user before you start the download.**
- Plan B (web site) uses `globes.json`, `groups.json`, and the PMTiles files. For its tests, it uses `builder tiles` output from `tests/fixtures/sample-dump.json`.
