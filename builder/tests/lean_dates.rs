//! Runs the real date code on the values of the Lean model in `proofs/Histmap/Dates.lean`, and compares the results.
//! The proofs are about the model; this test ties the model to this code.

use builder::dates::{DateClaims, TimeValue, YearOf, resolve, year_of};
use builder::eras::era_mask;
use serde_json::Value;

fn vectors() -> Value {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../proofs/vectors/dates.json");
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

#[test]
fn year_of_agrees_with_the_lean_model() {
    let v = vectors();
    let cases = v["yearOf"].as_array().unwrap();
    assert_eq!(cases.len(), (37 + 12) * 16);
    for case in cases {
        let time = case[0].as_str().unwrap().to_string();
        let precision = case[1].as_u64().unwrap() as u8;
        // why: `year_of` panics here in a debug build; see the test `bug_middle_overflows_i64`
        if time.starts_with("-9223372036854775807") && precision == 7 {
            continue;
        }
        let expected = match &case[2] {
            Value::String(s) if s.as_str() == "coarse" => YearOf::TooCoarse,
            Value::String(_) => YearOf::Bad,
            n => YearOf::Year(n.as_i64().unwrap() as i32),
        };
        assert_eq!(year_of(&TimeValue { time: time.clone(), precision }), expected, "{time} p{precision}");
    }
}

fn claim(i: usize) -> Option<TimeValue> {
    let tv = |time: &str, precision| Some(TimeValue { time: time.to_string(), precision });
    match i {
        0 => None,
        1 => tv("-5000000-00-00T00:00:00Z", 3),
        2 => tv("garbage", 9),
        3 => tv("+1500-00-00T00:00:00Z", 9),
        _ => tv("+1900-00-00T00:00:00Z", 9),
    }
}

#[test]
fn resolve_agrees_with_the_lean_model_and_keeps_the_order() {
    let v = vectors();
    let cases = v["resolve"].as_array().unwrap();
    assert_eq!(cases.len(), 3125);
    let mut at = 0;
    for a in 0..5 {
        for b in 0..5 {
            for d in 0..5 {
                for x in 0..5 {
                    for y in 0..5 {
                        let r = resolve(&DateClaims {
                            p585: claim(a),
                            p571: claim(b),
                            p580: None,
                            p1619: claim(d),
                            p582: claim(x),
                            p576: claim(y),
                        });
                        let case = &cases[at];
                        at += 1;
                        assert_eq!(r.start.map(i64::from), case[0].as_i64());
                        assert_eq!(r.end.map(i64::from), case[1].as_i64());
                        assert_eq!(u64::from(r.bad_values), case[2].as_u64().unwrap());
                        // `resolve_ordered`
                        if let (Some(s), Some(e)) = (r.start, r.end) {
                            assert!(s <= e);
                        }
                    }
                }
            }
        }
    }
}

#[test]
fn era_mask_agrees_with_the_lean_model() {
    let v = vectors();
    let years: Vec<i32> = v["maskYears"].as_array().unwrap().iter().map(|y| y.as_i64().unwrap() as i32).collect();
    let masks = v["mask"].as_array().unwrap();
    let opts: Vec<Option<i32>> = std::iter::once(None).chain(years.iter().copied().map(Some)).collect();
    let mut at = 0;
    for current in [2026, 2100] {
        for s in &opts {
            for e in &opts {
                let expected = masks[at].as_u64().unwrap();
                assert_eq!(u64::from(era_mask(*s, *e, current)), expected, "{s:?} {e:?} {current}");
                at += 1;
            }
        }
    }
    assert_eq!(at, masks.len());
}

/// Fails on purpose in a debug build: `middle_overflows_i64` in the Lean file. The parser accepts this year, and
/// `(a - 1) / 100 * 100 + 50` overflows `i64`. The result must be `Bad`, with no panic.
#[test]
fn bug_middle_overflows_i64() {
    let v = TimeValue { time: "-9223372036854775807-00-00T00:00:00Z".to_string(), precision: 7 };
    assert_eq!(year_of(&v), YearOf::Bad);
}
