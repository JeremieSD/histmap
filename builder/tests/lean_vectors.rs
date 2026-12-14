//! Runs `min_zooms` on the inputs that the Lean model in `proofs/` made, and compares the results.
//! The proofs are about the model; this test ties the model to this code.

use builder::thin::{ThinInput, min_zooms};
use serde_json::Value;

#[test]
fn min_zooms_agrees_with_the_lean_model() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../proofs/vectors/thin.json");
    let cases: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    assert_eq!(cases.len(), 150);
    let mut kept_late = 0;
    for case in &cases {
        let scale = f64::from(1u32 << case["bits"].as_u64().unwrap());
        let items: Vec<ThinInput> = case["items"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| ThinInput {
                x: row[0].as_f64().unwrap() / scale,
                y: row[1].as_f64().unwrap() / scale,
                importance: row[2].as_u64().unwrap() as u16,
                qid: row[3].as_u64().unwrap() as u32,
                eras: row[4].as_u64().unwrap() as u32,
            })
            .collect();
        let expected: Vec<u8> =
            case["expected"].as_array().unwrap().iter().map(|z| z.as_u64().unwrap() as u8).collect();
        let max_zoom = case["maxZoom"].as_u64().unwrap() as u8;
        let limit = case["limit"].as_u64().unwrap() as u32;
        assert_eq!(min_zooms(&items, max_zoom, limit), expected, "case {case}");
        kept_late += expected.iter().filter(|&&z| z > 0).count();
    }
    assert!(kept_late > 100, "the vectors must exercise thinning, got {kept_late}");
}

#[test]
fn best_cuts_agrees_with_the_lean_model() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../proofs/vectors/partition.json");
    let cases: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
    assert!(cases.len() >= 100);
    for case in &cases {
        let n = case["n"].as_u64().unwrap() as usize;
        let m = case["m"].as_u64().unwrap() as usize;
        let table = &case["costs"];
        let required: Vec<usize> = case["required"].as_array().unwrap().iter().map(|r| r.as_u64().unwrap() as usize).collect();
        let cost = |a: usize, c: usize| table[a][c].as_u64().unwrap();
        let got = builder::partition::best_cuts(n, m, cost, &required).map(|r| r.0);
        assert_eq!(got, case["best"].as_u64(), "case {case}");
    }
}
