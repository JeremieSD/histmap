use std::path::PathBuf;

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};

use builder::db::{self, DbOptions};
use builder::eras::current_year;
use builder::extract::{self, ExtractOptions, Outcome};
use builder::tiles::{self, TilesOptions};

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
        #[arg(long, default_value_t = tiles::DEFAULT_ERA_LIMIT)]
        limit: u32,
        /// Compute the minimum zooms with the proved Lean executable `thin` at this path.
        #[arg(long)]
        verified_thin: Option<PathBuf>,
        /// Year used for "open" end dates. Default: the current year.
        #[arg(long)]
        current_year: Option<i32>,
    },
    /// Write the search database as SQL files (schema, items, FTS).
    Db {
        #[arg(long)]
        items: PathBuf,
        /// Output directory.
        #[arg(long)]
        out: PathBuf,
        #[arg(long, default_value = "globes.toml")]
        globes: PathBuf,
        /// Rows for each INSERT statement.
        #[arg(long, default_value_t = 2000)]
        batch: usize,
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
        Cmd::Tiles { items, out, groups, globes, max_zoom, limit, verified_thin, current_year: year } => {
            let entries = tiles::run(&TilesOptions {
                items,
                out_dir: out,
                groups,
                globes,
                max_zoom,
                limit,
                verified_thin,
                current_year: year.unwrap_or_else(current_year),
            })?;
            println!("{}", serde_json::to_string_pretty(&entries)?);
        }
        Cmd::Db { items, out, globes, batch } => {
            let report = db::run(&DbOptions { items, out_dir: out, globes, batch })?;
            println!("{}", serde_json::to_string_pretty(&report)?);
        }
    }
    Ok(())
}
