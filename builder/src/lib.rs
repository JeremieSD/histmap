//! histmap builder: Wikidata dump → items.parquet → PMTiles.

pub mod classify;
pub mod config;
pub mod db;
pub mod dates;
pub mod entity;
pub mod eras;
pub mod extract;
pub mod model;
pub mod partition;
pub mod project;
pub mod store;
pub mod testutil;
pub mod thin;
pub mod tiles;
