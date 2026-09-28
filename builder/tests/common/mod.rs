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
