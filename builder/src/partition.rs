//! The cheapest partition of a time scale into buckets (`best` in `proofs/Histmap/Windows.lean`).
//! `builder/examples/window_audit.rs` used it to choose the eras of `eras.rs`.

/// The least total cost of `m` buckets that fill `0..n`, with the cuts. The bucket `[a, c)` costs `cost(a, c)`.
/// No bucket has a position of `required` strictly inside it. `None` if no such partition exists.
pub fn best_cuts(n: usize, m: usize, cost: impl Fn(usize, usize) -> u64, required: &[usize]) -> Option<(u64, Vec<usize>)> {
    let mut best = vec![vec![None::<u64>; n + 1]; m + 1];
    let mut from = vec![vec![0usize; n + 1]; m + 1];
    best[0][0] = Some(0);
    for j in 1..=m {
        for c in 1..=n {
            for a in (0..c).rev() {
                if let Some(v) = best[j - 1][a] {
                    let t = v + cost(a, c);
                    if best[j][c].is_none_or(|b| t < b) {
                        best[j][c] = Some(t);
                        from[j][c] = a;
                    }
                }
                if required.contains(&a) {
                    break;
                }
            }
        }
    }
    let total = best[m][n]?;
    let mut cuts = vec![];
    let mut c = n;
    for j in (1..=m).rev() {
        c = from[j][c];
        if c > 0 {
            cuts.push(c);
        }
    }
    cuts.reverse();
    Some((total, cuts))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_the_expensive_part() {
        let cost = |a: usize, c: usize| ((c - a) * (c - a)) as u64;
        assert_eq!(best_cuts(4, 2, cost, &[]), Some((8, vec![2])));
    }

    #[test]
    fn a_required_cut_is_kept() {
        let cost = |a: usize, c: usize| ((c - a) * (c - a)) as u64;
        assert_eq!(best_cuts(4, 2, cost, &[1]), Some((10, vec![1])));
    }

    #[test]
    fn too_few_buckets_has_no_result() {
        assert_eq!(best_cuts(4, 1, |_, _| 1, &[2]), None);
        assert_eq!(best_cuts(2, 3, |_, _| 1, &[]), None);
    }
}
