//! groups.toml and globes.toml.

use std::collections::HashMap;
use std::path::Path;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};

use crate::entity::parse_qid;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct GroupDef {
    pub id: String,
    pub name: String,
    pub color: String,
    #[serde(default)]
    pub roots: Vec<String>,
}

#[derive(Deserialize)]
struct GroupsFile {
    group: Vec<GroupDef>,
}

#[derive(Debug, Clone)]
pub struct Groups {
    pub defs: Vec<GroupDef>,
    /// Root class QID → group index.
    pub root_index: HashMap<u32, u8>,
    pub other: u8,
    pub natural: u8,
    pub space: u8,
}

impl Groups {
    pub fn load(path: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
        Self::parse(&text).with_context(|| format!("parse {}", path.display()))
    }

    pub fn parse(text: &str) -> Result<Self> {
        let f: GroupsFile = toml::from_str(text)?;
        if f.group.len() > usize::from(u8::MAX) {
            bail!("too many groups ({})", f.group.len());
        }
        let mut root_index = HashMap::new();
        for (i, g) in f.group.iter().enumerate() {
            for r in &g.roots {
                let q = parse_qid(r).with_context(|| format!("group {}: bad QID {r}", g.id))?;
                if let Some(prev) = root_index.insert(q, i as u8) {
                    bail!("root {r} is in group {} and in group {}", f.group[prev as usize].id, g.id);
                }
            }
        }
        let find = |id: &str| {
            f.group
                .iter()
                .position(|g| g.id == id)
                .map(|p| p as u8)
                .with_context(|| format!("groups.toml needs a group with id \"{id}\""))
        };
        let (other, natural, space) = (find("other")?, find("natural")?, find("space")?);
        Ok(Groups { defs: f.group, root_index, other, natural, space })
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct GlobeDef {
    pub qid: String,
    pub slug: String,
    pub name: String,
}

#[derive(Deserialize)]
struct GlobesFile {
    globe: Vec<GlobeDef>,
}

#[derive(Debug, Clone)]
pub struct Globes {
    by_qid: HashMap<u32, GlobeDef>,
}

impl Globes {
    pub fn load(path: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
        Self::parse(&text).with_context(|| format!("parse {}", path.display()))
    }

    pub fn parse(text: &str) -> Result<Self> {
        let f: GlobesFile = toml::from_str(text)?;
        let mut by_qid = HashMap::new();
        for g in f.globe {
            let q = parse_qid(&g.qid).with_context(|| format!("globe {}: bad QID {}", g.slug, g.qid))?;
            by_qid.insert(q, g);
        }
        Ok(Globes { by_qid })
    }

    /// Slug and name. An unknown globe gets `q<qid>` and `Q<qid>` (spec 4.1).
    pub fn slug_and_name(&self, qid: u32) -> (String, String) {
        match self.by_qid.get(&qid) {
            Some(g) => (g.slug.clone(), g.name.clone()),
            None => (format!("q{qid}"), format!("Q{qid}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SMALL: &str = r##"
[[group]]
id = "a"
name = "A"
color = "#000000"
roots = ["Q10"]
[[group]]
id = "natural"
name = "Natural"
color = "#000000"
roots = ["Q20", "Q21"]
[[group]]
id = "space"
name = "Space"
color = "#000000"
roots = ["Q30"]
[[group]]
id = "other"
name = "Other"
color = "#000000"
"##;

    #[test]
    fn parses_groups_and_indexes_roots() {
        let g = Groups::parse(SMALL).unwrap();
        assert_eq!(g.defs.len(), 4);
        assert_eq!(g.root_index.get(&10), Some(&0));
        assert_eq!(g.root_index.get(&21), Some(&1));
        assert_eq!((g.natural, g.space, g.other), (1, 2, 3));
    }

    #[test]
    fn missing_required_group_is_an_error() {
        let text = SMALL.replace("id = \"space\"", "id = \"cosmos\"");
        let err = Groups::parse(&text).unwrap_err().to_string();
        assert!(err.contains("space"), "{err}");
    }

    #[test]
    fn duplicate_root_is_an_error() {
        let text = SMALL.replace("roots = [\"Q30\"]", "roots = [\"Q10\"]");
        let err = Groups::parse(&text).unwrap_err().to_string();
        assert!(err.contains("Q10"), "{err}");
    }

    #[test]
    fn repository_files_load() {
        let g = Groups::parse(include_str!("../groups.toml")).unwrap();
        assert_eq!(g.defs.len(), 11);
        assert_eq!(g.defs[0].id, "settlements");
        assert_eq!(g.defs[g.other as usize].id, "other");
        // Roots added after the full-dump analysis (2026-10-01).
        let group_of = |q: u32| g.root_index.get(&q).map(|i| g.defs[*i as usize].id.as_str());
        assert_eq!(group_of(15284), Some("settlements")); // municipality
        assert_eq!(group_of(618123), Some("natural")); // geographical feature
        assert_eq!(group_of(34442), Some("transport")); // road
        assert_eq!(group_of(811979), Some("buildings")); // built structure
        assert_eq!(group_of(4671277), Some("education")); // academic institution
        assert_eq!(group_of(245016), Some("military")); // military base
        let globes = Globes::parse(include_str!("../globes.toml")).unwrap();
        assert_eq!(globes.slug_and_name(2), ("earth".to_string(), "Earth".to_string()));
        assert_eq!(globes.slug_and_name(111), ("mars".to_string(), "Mars".to_string()));
        assert_eq!(globes.slug_and_name(6604), ("charon".to_string(), "Charon".to_string()));
        assert_eq!(globes.slug_and_name(107556), ("lutetia".to_string(), "21 Lutetia".to_string()));
    }

    #[test]
    fn unknown_globe_gets_fallback_slug() {
        let globes = Globes::parse(include_str!("../globes.toml")).unwrap();
        assert_eq!(globes.slug_and_name(123456), ("q123456".to_string(), "Q123456".to_string()));
    }
}
