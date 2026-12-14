//! Eras for thinning (spec 4.3).

use std::time::{SystemTime, UNIX_EPOCH};

/// Bit 0 = undated, bits 1..=24 = eras 1..=24.
/// Bit 25 = the future (`thin_mask`).
pub const ERA_COUNT: usize = 26;
pub const FUTURE_BIT: u32 = 25;

/// Inclusive year ranges of eras 1..=24 (astronomical years). Each slider tick and era button starts an era
/// (presets_aligned_new in `proofs/Histmap/Premise.lean`). The other cuts are the cheapest partition for the real
/// data (`builder/examples/window_audit.rs`, `docs/perf/2026-11-01-optimal-thinning.md`). A change here needs the
/// same change in `newEras` in `Premise.lean`.
const ERAS: [(i32, i32); 24] = [
    (i32::MIN, -1501),
    (-1500, -500),
    (-499, 499),
    (500, 999),
    (1000, 1149),
    (1150, 1329),
    (1330, 1499),
    (1500, 1619),
    (1620, 1729),
    (1730, 1799),
    (1800, 1829),
    (1830, 1849),
    (1850, 1866),
    (1867, 1884),
    (1885, 1899),
    (1900, 1919),
    (1920, 1934),
    (1935, 1949),
    (1950, 1962),
    (1963, 1974),
    (1975, 1987),
    (1988, 1999),
    (2000, 2011),
    (2012, i32::MAX),
];

/// The eras that the date range touches. An open end continues to `current_year`.
pub fn era_mask(start: Option<i32>, end: Option<i32>, current_year: i32) -> u32 {
    let Some(s) = start else { return 1 };
    let e = end.unwrap_or(current_year.max(s));
    let (lo, hi) = (s.min(e), s.max(e));
    let mut mask = 0;
    for (i, (a, b)) in ERAS.iter().enumerate() {
        if lo <= *b && hi >= *a {
            mask |= 1 << (i + 1);
        }
    }
    mask
}

/// The eras of an item for thinning. An item that starts after the current year has only its own bucket: it shows only
/// with the "future" option of the site, so it takes no place from the items that the slider can reach. The future bucket
/// is a window of whole buckets, so its top items are in the tiles (`window_top_k` in `proofs/Histmap/Premise.lean`).
pub fn thin_mask(start: Option<i32>, end: Option<i32>, current_year: i32) -> u32 {
    if start.is_some_and(|s| s > current_year) { 1 << FUTURE_BIT } else { era_mask(start, end, current_year) }
}

pub fn current_year() -> i32 {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    1970 + (secs / 31_556_952) as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bits(m: u32) -> Vec<usize> {
        (0..ERA_COUNT).filter(|i| m & (1 << i) != 0).collect()
    }

    #[test]
    fn undated_is_bit_zero() {
        assert_eq!(bits(era_mask(None, None, 2026)), vec![0]);
    }

    #[test]
    fn single_years() {
        assert_eq!(bits(era_mask(Some(-3000), Some(-3000), 2026)), vec![1]);
        assert_eq!(bits(era_mask(Some(-500), Some(-500), 2026)), vec![2]);
        assert_eq!(bits(era_mask(Some(-499), Some(-499), 2026)), vec![3]);
        assert_eq!(bits(era_mask(Some(1949), Some(1950), 2026)), vec![18, 19]);
        assert_eq!(bits(era_mask(Some(1999), Some(2000), 2026)), vec![22, 23]);
    }

    #[test]
    fn open_end_continues_to_current_year() {
        assert_eq!(bits(era_mask(Some(2005), None, 2026)), vec![23, 24]);
        assert_eq!(bits(era_mask(Some(2030), None, 2026)), vec![24]);
    }

    #[test]
    fn a_future_item_has_only_the_future_bucket() {
        assert_eq!(bits(thin_mask(Some(2048), Some(2048), 2026)), vec![25]);
        assert_eq!(bits(thin_mask(Some(2026), Some(2048), 2026)), vec![24]);
        assert_eq!(bits(thin_mask(None, None, 2026)), vec![0]);
    }

    #[test]
    fn eras_fill_the_time_scale() {
        assert_eq!(ERAS[0].0, i32::MIN);
        assert_eq!(ERAS[ERAS.len() - 1].1, i32::MAX);
        assert!(ERAS.windows(2).all(|w| w[0].1 + 1 == w[1].0));
    }

    #[test]
    fn each_tick_and_button_starts_an_era() {
        for y in [-499, 500, 1000, 1500, 1800, 1900, 1950, 2000] {
            assert!(ERAS.iter().any(|e| e.0 == y), "{y}");
        }
    }

    #[test]
    fn current_year_is_plausible() {
        let y = current_year();
        assert!((2026..2100).contains(&y), "{y}");
    }
}
