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

#[test]
fn resume_after_crash_removes_leftovers() {
    use std::io::Write;
    let dir = tempfile::tempdir().unwrap();
    let dump = write_synthetic_dump(dir.path());
    let full_out = dir.path().join("full.parquet");
    let Outcome::Done(full_report) = extract::run(&options(&dump, &full_out)).unwrap() else { panic!() };

    let out = dir.path().join("items.parquet");
    let mut o = options(&dump, &out);
    o.stop_after_parts = Some(2);
    assert_eq!(extract::run(&o).unwrap(), Outcome::Stopped { parts: 2 });

    // Simulate a kill after more work was written but before progress.json was saved.
    let work = extract::work_dir(&out);
    let mut edges = std::fs::OpenOptions::new().append(true).open(work.join("p279.bin")).unwrap();
    edges.write_all(&[1, 2, 3, 4, 5]).unwrap();
    std::fs::copy(work.join("items-0000.parquet"), work.join("items-0002.parquet")).unwrap();
    std::fs::write(work.join("items-0003.parquet.tmp"), b"partial").unwrap();

    o.stop_after_parts = None;
    o.resume = true;
    let Outcome::Done(report) = extract::run(&o).unwrap() else { panic!() };
    assert_eq!(report, full_report);
    assert_eq!(store::read_items(&out).unwrap(), store::read_items(&full_out).unwrap());
    assert!(!work.join("items-0003.parquet.tmp").exists());
}
