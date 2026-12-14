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
use crate::eras::thin_mask;
use crate::model::{Item, MAX_LAT};
use crate::project::{mercator, pixel_in_tile, tile_of};
use crate::store;
use crate::thin::{ThinInput, min_zooms};

pub const EXTENT: u32 = 4096;
/// The items that each era holds in a tile, below the maximum zoom (spec 4.3). A tile has at most `ERA_COUNT` times this.
pub const DEFAULT_ERA_LIMIT: u32 = 60;

pub struct TilesOptions {
    pub items: PathBuf,
    pub out_dir: PathBuf,
    pub groups: PathBuf,
    pub globes: PathBuf,
    pub max_zoom: u8,
    pub limit: u32,
    pub current_year: i32,
    /// The executable `thin` of `proofs/`: the proved Lean code then computes the minimum zooms.
    pub verified_thin: Option<PathBuf>,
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

/// Fixed-point bits for `thin`. `floor(floor(x * 2^22) * 2^z / 2^22) = floor(x * 2^z)` for each zoom up to 22.
const THIN_BITS: u32 = 22;

/// The minimum zooms from the proved Lean executable.
fn verified_min_zooms(exe: &Path, items: &[ThinInput], max_zoom: u8, limit: u32) -> Result<Vec<u8>> {
    use std::io::Write;
    let dir = tempfile_dir()?;
    let (input, output) = (dir.join("thin-in.txt"), dir.join("thin-out.txt"));
    let mut w = BufWriter::new(File::create(&input)?);
    let scale = f64::from(1u32 << THIN_BITS);
    for i in items {
        writeln!(w, "{} {} {} {} {}", (i.x * scale) as u64, (i.y * scale) as u64, i.importance, i.qid, i.eras)?;
    }
    w.flush()?;
    drop(w);
    let status = std::process::Command::new(exe)
        .args([max_zoom.to_string(), limit.to_string(), THIN_BITS.to_string()])
        .arg(&input)
        .arg(&output)
        .status()
        .with_context(|| format!("run {}", exe.display()))?;
    if !status.success() {
        bail!("{} failed: {status}", exe.display());
    }
    let result: Vec<u8> = fs::read_to_string(&output)?.lines().map(str::parse).collect::<Result<_, _>>()?;
    fs::remove_dir_all(&dir)?;
    if result.len() != items.len() {
        bail!("{} gave {} results for {} items", exe.display(), result.len(), items.len());
    }
    Ok(result)
}

fn tempfile_dir() -> Result<PathBuf> {
    let dir = std::env::temp_dir().join(format!("histmap-thin-{}", std::process::id()));
    fs::create_dir_all(&dir)?;
    Ok(dir)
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
            eras: thin_mask(i.start_year, i.end_year, o.current_year),
        })
        .collect();
    let min_zoom = match &o.verified_thin {
        Some(exe) => verified_min_zooms(exe, &thin, o.max_zoom, o.limit)?,
        None => min_zooms(&thin, o.max_zoom, o.limit),
    };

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

/// Highest accepted `--max-zoom` (web maps do not use more; tile math is exact up to here).
pub const MAX_ZOOM_LIMIT: u8 = 22;

pub fn run(o: &TilesOptions) -> Result<Vec<GlobeEntry>> {
    if o.max_zoom > MAX_ZOOM_LIMIT {
        bail!("--max-zoom must be 0..={MAX_ZOOM_LIMIT} (got {})", o.max_zoom);
    }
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
