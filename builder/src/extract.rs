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
