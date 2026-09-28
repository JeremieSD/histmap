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
