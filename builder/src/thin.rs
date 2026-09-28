//! Minimum zoom for each item: per-tile, per-era limit (spec 4.3).

use std::collections::HashMap;

use crate::eras::ERA_COUNT;
use crate::project::tile_of;

#[derive(Debug, Clone, Copy)]
pub struct ThinInput {
    pub x: f64,
    pub y: f64,
    pub importance: u16,
    pub qid: u32,
    /// Era bit mask from `eras::era_mask`.
    pub eras: u16,
}

fn eras_of(mask: u16) -> impl Iterator<Item = u8> {
    (0..ERA_COUNT as u8).filter(move |e| mask & (1 << e) != 0)
}

/// For each item, the lowest zoom where its tile keeps it. At `max_zoom` all items are kept.
///
/// Zoom by zoom: items kept at the zoom before count toward the limit first (they are kept
/// again). Then, in order of importance (then QID), a new item is kept if at least one of its
/// eras is below `limit` in its tile. A kept item increments the count of all its eras.
pub fn min_zooms(items: &[ThinInput], max_zoom: u8, limit: u32) -> Vec<u8> {
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by(|&a, &b| {
        items[b].importance.cmp(&items[a].importance).then(items[a].qid.cmp(&items[b].qid))
    });
    let mut min_zoom = vec![max_zoom; items.len()];
    let mut kept = vec![false; items.len()];
    for z in 0..max_zoom {
        let mut counts: HashMap<(u32, u32, u8), u32> = HashMap::new();
        let tile = |i: usize| tile_of(items[i].x, items[i].y, z);
        for &i in &order {
            if kept[i] {
                let (tx, ty) = tile(i);
                for e in eras_of(items[i].eras) {
                    *counts.entry((tx, ty, e)).or_default() += 1;
                }
            }
        }
        for &i in &order {
            if kept[i] {
                continue;
            }
            let (tx, ty) = tile(i);
            let fits = eras_of(items[i].eras).any(|e| counts.get(&(tx, ty, e)).copied().unwrap_or(0) < limit);
            if fits {
                kept[i] = true;
                min_zoom[i] = z;
                for e in eras_of(items[i].eras) {
                    *counts.entry((tx, ty, e)).or_default() += 1;
                }
            }
        }
    }
    min_zoom
}

#[cfg(test)]
mod tests {
    use super::*;

    const UNDATED: u16 = 1;
    const ERA8: u16 = 1 << 8;
    const ERA7_8: u16 = (1 << 7) | (1 << 8);

    fn it(x: f64, y: f64, importance: u16, qid: u32, eras: u16) -> ThinInput {
        ThinInput { x, y, importance, qid, eras }
    }

    #[test]
    fn higher_importance_wins_until_items_separate() {
        let items = [it(0.1, 0.1, 1, 1, UNDATED), it(0.9, 0.9, 5, 2, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![1, 0]);
    }

    #[test]
    fn eras_have_separate_limits() {
        let items = [it(0.1, 0.1, 9, 1, UNDATED), it(0.2, 0.2, 1, 2, ERA8)];
        assert_eq!(min_zooms(&items, 12, 1), vec![0, 0]);
    }

    #[test]
    fn items_that_never_fit_get_max_zoom() {
        let items = [it(0.3, 0.3, 9, 1, UNDATED), it(0.3, 0.3, 1, 2, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![0, 12]);
    }

    #[test]
    fn inherited_items_count_first() {
        // limit 2. At z0: N (50) and Q (40) fill era 8; P (30) does not fit; M (5) fits by era 7.
        // At z1, tile (0,0) inherits N and M (era 8 count = 2), so P still does not fit,
        // although P is more important than M. P fits at z2, where it is alone.
        let n = it(0.10, 0.10, 50, 1, ERA8);
        let q = it(0.90, 0.90, 40, 2, ERA8);
        let p = it(0.30, 0.30, 30, 3, ERA8);
        let m = it(0.10, 0.11, 5, 4, ERA7_8);
        assert_eq!(min_zooms(&[n, q, p, m], 12, 2), vec![0, 0, 2, 0]);
    }

    #[test]
    fn equal_importance_uses_qid_order() {
        let items = [it(0.3, 0.3, 5, 20, UNDATED), it(0.3, 0.3, 5, 10, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![12, 0]);
    }
}
