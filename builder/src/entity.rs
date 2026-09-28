//! One dump line → an item (if it is geotagged with an English article) and its P279 edges.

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
