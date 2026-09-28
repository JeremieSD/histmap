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
