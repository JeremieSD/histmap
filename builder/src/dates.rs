//! Wikidata time values → years in astronomical numbering (year 0 = 1 BCE).

/// A Wikidata time value: the `time` string and the `precision` number.
#[derive(Debug, Clone, PartialEq)]
pub struct TimeValue {
    pub time: String,
    pub precision: u8,
}

/// The result of reading one time value.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum YearOf {
    Year(i32),
    /// Precision coarser than millennium (< 6). Ignored, not an error.
    TooCoarse,
    /// The value cannot be used: bad string, year 0, precision > 14, or out of i32 range.
    Bad,
}

/// Historical year (no year 0) → astronomical year (year 0 = 1 BCE).
pub fn to_astronomical(h: i64) -> i64 {
    if h < 0 { h + 1 } else { h }
}

/// Reads the signed year at the start of a time string. Same as the regex `^([+-]\d+)-`.
/// A date library is not used, because month and day can be `00`.
pub fn parse_hist_year(time: &str) -> Option<i64> {
    let sign = match time.as_bytes().first()? {
        b'+' => 1,
        b'-' => -1,
        _ => return None,
    };
    let rest = &time[1..];
    let end = rest.find('-')?;
    let digits = &rest[..end];
    if digits.is_empty() || !digits.bytes().all(|c| c.is_ascii_digit()) {
        return None;
    }
    Some(sign * digits.parse::<i64>().ok()?)
}

/// Year of one time value (spec 3.5), in astronomical numbering.
/// Decade, century and millennium precision give the middle year of the period.
pub fn year_of(v: &TimeValue) -> YearOf {
    if v.precision > 14 {
        return YearOf::Bad;
    }
    if v.precision < 6 {
        return YearOf::TooCoarse;
    }
    let Some(h) = parse_hist_year(&v.time) else { return YearOf::Bad };
    if h == 0 {
        return YearOf::Bad;
    }
    // why: a year this large is out of range for i32 anyway; the arithmetic below would overflow i64 (`middle_overflows_i64`)
    if h.unsigned_abs() > u64::from(u32::MAX) {
        return YearOf::Bad;
    }
    let a = h.abs();
    let m = match v.precision {
        8 => a / 10 * 10 + 5,
        7 => (a - 1) / 100 * 100 + 50,
        6 => (a - 1) / 1000 * 1000 + 500,
        _ => a,
    };
    match i32::try_from(to_astronomical(h.signum() * m)) {
        Ok(y) => YearOf::Year(y),
        Err(_) => YearOf::Bad,
    }
}

/// The date values of one item, already chosen by rank. `None` = the property is absent.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DateClaims {
    pub p585: Option<TimeValue>,
    pub p571: Option<TimeValue>,
    pub p580: Option<TimeValue>,
    pub p1619: Option<TimeValue>,
    pub p582: Option<TimeValue>,
    pub p576: Option<TimeValue>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Dates {
    pub start: Option<i32>,
    /// `None` with a start year means "open" (still exists).
    pub end: Option<i32>,
    /// Number of date values that could not be used, plus 1 if the end was before the start.
    pub bad_values: u32,
}

/// Returns the index and year of the first usable value.
fn first_year(vals: &[Option<&TimeValue>], bad: &mut u32) -> Option<(usize, i32)> {
    for (i, v) in vals.iter().enumerate() {
        if let Some(v) = v {
            match year_of(v) {
                YearOf::Year(y) => return Some((i, y)),
                YearOf::Bad => *bad += 1,
                YearOf::TooCoarse => {}
            }
        }
    }
    None
}

/// Start and end year of an item (spec 3.5).
pub fn resolve(c: &DateClaims) -> Dates {
    let mut bad = 0;
    let start = first_year(&[c.p585.as_ref(), c.p571.as_ref(), c.p580.as_ref(), c.p1619.as_ref()], &mut bad);
    let end = first_year(&[c.p582.as_ref(), c.p576.as_ref()], &mut bad).map(|(_, y)| y);
    let Some((source, s)) = start else {
        return Dates { start: None, end: None, bad_values: bad };
    };
    let mut e = match end {
        Some(e) => Some(e),
        None if source == 0 => Some(s), // P585 (point in time): end = start
        None => None,
    };
    if let Some(ev) = e {
        if ev < s {
            e = Some(s);
            bad += 1;
        }
    }
    Dates { start: Some(s), end: e, bad_values: bad }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tv(time: &str, precision: u8) -> TimeValue {
        TimeValue { time: time.to_string(), precision }
    }

    #[test]
    fn historical_to_astronomical() {
        assert_eq!(to_astronomical(-490), -489);
        assert_eq!(to_astronomical(-1), 0);
        assert_eq!(to_astronomical(1), 1);
        assert_eq!(to_astronomical(1850), 1850);
    }

    #[test]
    fn parses_signed_year_prefix() {
        assert_eq!(parse_hist_year("-0490-00-00T00:00:00Z"), Some(-490));
        assert_eq!(parse_hist_year("+1850-00-00T00:00:00Z"), Some(1850));
        assert_eq!(parse_hist_year("+2001-12-31T00:00:00Z"), Some(2001));
        assert_eq!(parse_hist_year("1850-01-01"), None);
        assert_eq!(parse_hist_year("+-01"), None);
        assert_eq!(parse_hist_year(""), None);
    }

    #[test]
    fn year_precision_and_finer() {
        assert_eq!(year_of(&tv("-0490-00-00T00:00:00Z", 9)), YearOf::Year(-489));
        assert_eq!(year_of(&tv("-0001-00-00T00:00:00Z", 9)), YearOf::Year(0));
        assert_eq!(year_of(&tv("+0001-00-00T00:00:00Z", 9)), YearOf::Year(1));
        assert_eq!(year_of(&tv("+1850-00-00T00:00:00Z", 11)), YearOf::Year(1850));
    }

    #[test]
    fn middle_year_examples_from_spec() {
        assert_eq!(year_of(&tv("+1801-00-00T00:00:00Z", 7)), YearOf::Year(1850));
        assert_eq!(year_of(&tv("+1800-00-00T00:00:00Z", 7)), YearOf::Year(1750));
        assert_eq!(year_of(&tv("-0450-00-00T00:00:00Z", 7)), YearOf::Year(-449));
        assert_eq!(year_of(&tv("+1995-00-00T00:00:00Z", 8)), YearOf::Year(1995));
        assert_eq!(year_of(&tv("+2000-00-00T00:00:00Z", 6)), YearOf::Year(1500));
        assert_eq!(year_of(&tv("-0455-00-00T00:00:00Z", 8)), YearOf::Year(-454));
    }

    #[test]
    fn coarse_and_bad_values() {
        assert_eq!(year_of(&tv("-13798000000-00-00T00:00:00Z", 3)), YearOf::TooCoarse);
        assert_eq!(year_of(&tv("+0000-00-00T00:00:00Z", 9)), YearOf::Bad);
        assert_eq!(year_of(&tv("abc", 9)), YearOf::Bad);
        assert_eq!(year_of(&tv("+1850-00-00T00:00:00Z", 15)), YearOf::Bad);
        assert_eq!(year_of(&tv("-13798000000-00-00T00:00:00Z", 9)), YearOf::Bad);
    }

    #[test]
    fn point_in_time_gives_same_end() {
        let d = resolve(&DateClaims { p585: Some(tv("-0490-09-00T00:00:00Z", 10)), ..Default::default() });
        assert_eq!(d, Dates { start: Some(-489), end: Some(-489), bad_values: 0 });
    }

    #[test]
    fn inception_without_end_is_open() {
        let d = resolve(&DateClaims { p571: Some(tv("+1200-00-00T00:00:00Z", 9)), ..Default::default() });
        assert_eq!(d, Dates { start: Some(1200), end: None, bad_values: 0 });
    }

    #[test]
    fn start_and_end_from_properties() {
        let d = resolve(&DateClaims {
            p571: Some(tv("+1801-00-00T00:00:00Z", 7)),
            p582: Some(tv("+1995-00-00T00:00:00Z", 8)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1850), end: Some(1995), bad_values: 0 });
    }

    #[test]
    fn end_before_start_is_clamped() {
        let d = resolve(&DateClaims {
            p571: Some(tv("+1900-00-00T00:00:00Z", 9)),
            p576: Some(tv("+1800-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1900), end: Some(1900), bad_values: 1 });
    }

    #[test]
    fn end_without_start_is_undated() {
        let d = resolve(&DateClaims { p582: Some(tv("+1900-00-00T00:00:00Z", 9)), ..Default::default() });
        assert_eq!(d, Dates { start: None, end: None, bad_values: 0 });
    }

    #[test]
    fn bad_first_value_falls_through_to_next_property() {
        let d = resolve(&DateClaims {
            p585: Some(tv("garbage", 9)),
            p571: Some(tv("+1500-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1500), end: None, bad_values: 1 });
    }

    #[test]
    fn coarse_point_in_time_is_skipped_without_error() {
        let d = resolve(&DateClaims {
            p585: Some(tv("-5000000-00-00T00:00:00Z", 3)),
            p571: Some(tv("+1500-00-00T00:00:00Z", 9)),
            ..Default::default()
        });
        assert_eq!(d, Dates { start: Some(1500), end: None, bad_values: 0 });
    }
}
