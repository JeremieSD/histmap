//! P279 graph and type-group classification (spec 3.6).

use std::collections::{HashMap, HashSet};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use crate::config::Groups;
use crate::model::EARTH;

pub const MAX_DEPTH: u8 = 10;

/// "subclass of" graph: class → parent classes.
#[derive(Debug, Default)]
pub struct ClassGraph {
    parents: HashMap<u32, Vec<u32>>,
}

impl ClassGraph {
    pub fn from_edges<I: IntoIterator<Item = (u32, u32)>>(edges: I) -> Self {
        let mut parents: HashMap<u32, Vec<u32>> = HashMap::new();
        for (child, parent) in edges {
            parents.entry(child).or_default().push(parent);
        }
        ClassGraph { parents }
    }

    /// Reads `p279.bin`: little-endian u32 pairs (child, parent).
    pub fn load(path: &Path) -> Result<Self> {
        let bytes = std::fs::read(path).with_context(|| format!("read {}", path.display()))?;
        ensure!(bytes.len() % 8 == 0, "{} length is not a multiple of 8", path.display());
        let u = |b: &[u8]| u32::from_le_bytes([b[0], b[1], b[2], b[3]]);
        Ok(Self::from_edges(bytes.chunks_exact(8).map(|c| (u(&c[0..4]), u(&c[4..8])))))
    }

    pub fn parents(&self, class: u32) -> &[u32] {
        self.parents.get(&class).map(Vec::as_slice).unwrap_or(&[])
    }
}

/// Encodes edges for `p279.bin`.
pub fn encode_edges(edges: &[(u32, u32)]) -> Vec<u8> {
    let mut out = Vec::with_capacity(edges.len() * 8);
    for (c, p) in edges {
        out.extend_from_slice(&c.to_le_bytes());
        out.extend_from_slice(&p.to_le_bytes());
    }
    out
}

pub struct Classifier<'a> {
    graph: &'a ClassGraph,
    groups: &'a Groups,
    /// class → best (depth, group), memoized.
    cache: HashMap<u32, Option<(u8, u8)>>,
}

impl<'a> Classifier<'a> {
    pub fn new(graph: &'a ClassGraph, groups: &'a Groups) -> Self {
        Classifier { graph, groups, cache: HashMap::new() }
    }

    /// Breadth-first search up the graph. Stops at the first depth that has a root.
    /// At equal depth the smaller group index (earlier in groups.toml) wins.
    fn class_best(&mut self, class: u32) -> Option<(u8, u8)> {
        if let Some(r) = self.cache.get(&class) {
            return *r;
        }
        let mut seen = HashSet::from([class]);
        let mut frontier = vec![class];
        let mut result = None;
        for depth in 0..=MAX_DEPTH {
            if let Some(g) = frontier.iter().filter_map(|c| self.groups.root_index.get(c)).min() {
                result = Some((depth, *g));
                break;
            }
            let mut next = Vec::new();
            for c in &frontier {
                for p in self.graph.parents(*c) {
                    if seen.insert(*p) {
                        next.push(*p);
                    }
                }
            }
            if next.is_empty() {
                break;
            }
            frontier = next;
        }
        self.cache.insert(class, result);
        result
    }

    /// Group index of an item (spec 3.6, including the globe rule).
    pub fn classify(&mut self, p31: &[u32], globe: u32) -> u8 {
        let best = p31.iter().filter_map(|c| self.class_best(*c)).min();
        let g = best.map_or(self.groups.other, |(_, g)| g);
        if globe != EARTH && g == self.groups.natural {
            self.groups.space
        } else if globe == EARTH && g == self.groups.space {
            self.groups.natural
        } else {
            g
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Groups;

    const GROUPS: &str = r##"
[[group]]
id = "first"
name = "First"
color = "#000000"
roots = ["Q100"]
[[group]]
id = "second"
name = "Second"
color = "#000000"
roots = ["Q200"]
[[group]]
id = "natural"
name = "Natural"
color = "#000000"
roots = ["Q300"]
[[group]]
id = "space"
name = "Space"
color = "#000000"
roots = ["Q400"]
[[group]]
id = "other"
name = "Other"
color = "#000000"
"##;

    fn groups() -> Groups {
        Groups::parse(GROUPS).unwrap()
    }

    #[test]
    fn root_itself_is_depth_zero() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[200], EARTH), 1);
    }

    #[test]
    fn smallest_depth_wins_over_group_order() {
        // 1 → 100 (depth 2 via 2); 1 → 200 (depth 1)
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 2), (2, 100), (1, 200)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), 1);
    }

    #[test]
    fn equal_depth_uses_group_order() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 200), (1, 100)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), 0);
    }

    #[test]
    fn best_of_several_p31_values() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 5), (5, 100), (2, 200)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1, 2], EARTH), 1); // depth 1 beats depth 2
    }

    #[test]
    fn cycles_terminate() {
        let g = groups();
        let graph = ClassGraph::from_edges([(1, 2), (2, 1)]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1], EARTH), g.other);
    }

    #[test]
    fn depth_limit_is_ten() {
        let g = groups();
        // chain 1000 → 1001 → … → 1010 → 100: root at depth 11
        let mut edges: Vec<(u32, u32)> = (1000..1010).map(|i| (i, i + 1)).collect();
        edges.push((1010, 100));
        let graph = ClassGraph::from_edges(edges.clone());
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1000], EARTH), g.other);
        // chain one step shorter: root at depth 10
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[1001], EARTH), 0);
    }

    #[test]
    fn no_p31_is_other() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[], EARTH), g.other);
    }

    #[test]
    fn globe_rule() {
        let g = groups();
        let graph = ClassGraph::from_edges([]);
        let mut c = Classifier::new(&graph, &g);
        assert_eq!(c.classify(&[300], 405), g.space); // natural on the Moon → space
        assert_eq!(c.classify(&[300], EARTH), g.natural);
        assert_eq!(c.classify(&[400], EARTH), g.natural); // never space on Earth
        assert_eq!(c.classify(&[100], 111), 0); // other groups keep their group
    }

    #[test]
    fn edge_file_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("p279.bin");
        std::fs::write(&path, encode_edges(&[(1, 2), (3, 4), (1, 5)])).unwrap();
        let graph = ClassGraph::load(&path).unwrap();
        assert_eq!(graph.parents(1), &[2, 5]);
        assert_eq!(graph.parents(3), &[4]);
        assert!(graph.parents(9).is_empty());
        std::fs::write(&path, [0u8; 7]).unwrap();
        assert!(ClassGraph::load(&path).is_err());
    }
}
