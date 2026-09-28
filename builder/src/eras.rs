//! Eras for thinning (spec 4.3).

use std::time::{SystemTime, UNIX_EPOCH};

/// Bit 0 = undated, bits 1..=8 = eras 1..=8.
pub const ERA_COUNT: usize = 9;

/// Inclusive year ranges of eras 1..=8 (astronomical years).
const ERAS: [(i32, i32); 8] = [
    (i32::MIN, -500), // before 500 BCE
    (-499, 499),
    (500, 999),
    (1000, 1499),
    (1500, 1799),
    (1800, 1899),
    (1900, 1949),
    (1950, i32::MAX),
];

/// The eras that the date range touches. An open end continues to `current_year`.
pub fn era_mask(start: Option<i32>, end: Option<i32>, current_year: i32) -> u16 {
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

pub fn current_year() -> i32 {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    1970 + (secs / 31_556_952) as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bits(m: u16) -> Vec<usize> {
        (0..ERA_COUNT).filter(|i| m & (1 << i) != 0).collect()
    }

    #[test]
    fn undated_is_bit_zero() {
        assert_eq!(bits(era_mask(None, None, 2026)), vec![0]);
    }

    #[test]
    fn single_years() {
        assert_eq!(bits(era_mask(Some(-3000), Some(-3000), 2026)), vec![1]);
        assert_eq!(bits(era_mask(Some(-500), Some(-500), 2026)), vec![1]);
        assert_eq!(bits(era_mask(Some(-499), Some(-499), 2026)), vec![2]);
        assert_eq!(bits(era_mask(Some(-489), Some(-489), 2026)), vec![2]);
        assert_eq!(bits(era_mask(Some(1949), Some(1950), 2026)), vec![7, 8]);
    }

    #[test]
    fn open_end_continues_to_current_year() {
        assert_eq!(bits(era_mask(Some(1200), None, 2026)), vec![4, 5, 6, 7, 8]);
        assert_eq!(bits(era_mask(Some(2030), None, 2026)), vec![8]);
    }

    #[test]
    fn current_year_is_plausible() {
        let y = current_year();
        assert!((2026..2100).contains(&y), "{y}");
    }
}
