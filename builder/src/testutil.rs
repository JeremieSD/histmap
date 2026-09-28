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
/// the extract integration test.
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
