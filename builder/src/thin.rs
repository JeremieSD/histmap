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
    pub eras: u32,
}

fn eras_of(mask: u32) -> impl Iterator<Item = u8> {
    (0..ERA_COUNT as u8).filter(move |e| mask & (1 << e) != 0)
}

/// For each item, the lowest zoom where it is in the `limit` most important items of its tile and one of its
/// eras. At `max_zoom` all items are kept.
///
/// This is the optimal solution of `proofs/Histmap/Premise.lean`: the result keeps the top `limit` of each tile and
/// era, and no smaller set does. All items count, also the ones that are not kept, and no item gets its place from a
/// parent tile. An item that is in a top list at a zoom is in one at each higher zoom (`optimal_monotone`), thus
/// the first zoom is the only value to store.
pub fn min_zooms(items: &[ThinInput], max_zoom: u8, limit: u32) -> Vec<u8> {
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by(|&a, &b| {
        items[b].importance.cmp(&items[a].importance).then(items[a].qid.cmp(&items[b].qid))
    });
    let mut min_zoom = vec![max_zoom; items.len()];
    for z in 0..max_zoom {
        let mut counts: HashMap<(u32, u32, u8), u32> = HashMap::new();
        for &i in &order {
            let (tx, ty) = tile_of(items[i].x, items[i].y, z);
            let mut fits = false;
            for e in eras_of(items[i].eras) {
                // why: a count that reached the limit does not change the result, so it stops there
                let count = counts.entry((tx, ty, e)).or_default();
                if *count < limit {
                    *count += 1;
                    fits = true;
                }
            }
            if fits && min_zoom[i] == max_zoom {
                min_zoom[i] = z;
            }
        }
    }
    min_zoom
}

#[cfg(test)]
mod tests {
    use super::*;

    const UNDATED: u32 = 1;
    const ERA8: u32 = 1 << 8;
    const ERA7_8: u32 = (1 << 7) | (1 << 8);

    fn it(x: f64, y: f64, importance: u16, qid: u32, eras: u32) -> ThinInput {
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
    fn the_top_of_each_tile_is_kept_without_inheritance() {
        // limit 2. At z0: N (50) and Q (40) are the top of era 8; M (5) is the top of era 7; P (30) is third.
        // At z1, tile (0,0) has N, P, M in era 8. The top 2 are N and P, so P shows at z1, before M would push it out.
        // The earlier rule counted M first and kept P back to z2 (`old_rule_breaks_promise` in Premise.lean).
        let n = it(0.10, 0.10, 50, 1, ERA8);
        let q = it(0.90, 0.90, 40, 2, ERA8);
        let p = it(0.30, 0.30, 30, 3, ERA8);
        let m = it(0.10, 0.11, 5, 4, ERA7_8);
        assert_eq!(min_zooms(&[n, q, p, m], 12, 2), vec![0, 0, 1, 0]);
    }

    #[test]
    fn a_kept_item_is_in_a_top_list_at_each_higher_zoom() {
        // An item that is third at z0 and alone in its quarter at z2.
        let a = it(0.10, 0.10, 9, 1, ERA8);
        let b = it(0.11, 0.11, 8, 2, ERA8);
        let c = it(0.40, 0.40, 7, 3, ERA8);
        assert_eq!(min_zooms(&[a, b, c], 12, 2), vec![0, 0, 2]);
    }

    #[test]
    fn equal_importance_uses_qid_order() {
        let items = [it(0.3, 0.3, 5, 20, UNDATED), it(0.3, 0.3, 5, 10, UNDATED)];
        assert_eq!(min_zooms(&items, 12, 1), vec![12, 0]);
    }
}
