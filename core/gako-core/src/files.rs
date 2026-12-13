// Gako: a workspace app for reviewing and supervising coding agents across many repositories.
// Copyright (C) 2026 João Sena Ribeiro
//
// This program is free software: you can redistribute it and/or modify it under the terms of the
// GNU Affero General Public License as published by the Free Software Foundation, either version 3
// of the License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
// even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License along with this program.
// If not, see <https://www.gnu.org/licenses/>.

//! The file explorer's side of the core: listing a folder, reading a file, opening a file in the
//! user's editor. Everything is limited to the workspace's folders.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use anyhow::{Result, bail};
use serde::Serialize;

use crate::git::FileContent;

/// Entries listed per folder; the rest are counted.
pub const MAX_ENTRIES: usize = 5000;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Dir,
    File,
    Symlink,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub path: PathBuf,
    pub kind: Kind,
    /// Excluded by `.gitignore` (or `.ignore`): shown dimmed.
    pub ignored: bool,
    /// A folder that is a repo of its own.
    pub repo: bool,
    /// With compact folders: the folders below this one while each holds a single folder and
    /// nothing else, outermost first. The tree shows them on this folder's row, which opens the
    /// last of them.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub chain: Vec<Link>,
}

/// A folder in an entry's chain.
#[derive(Debug, Serialize)]
pub struct Link {
    pub name: String,
    pub path: PathBuf,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    pub entries: Vec<Entry>,
    pub omitted: usize,
}

/// `path` made absolute with symlinks resolved, as `canonicalize` does, but without the `\\?\`
/// prefix it adds on Windows (`\\?\C:\dev` becomes `C:\dev`) when the plain form means the same:
/// paths are shown to the user and handed to editors and tools, which handle that prefix badly or
/// not at all.
pub fn canonical(path: &Path) -> std::io::Result<PathBuf> {
    let p = path.canonicalize()?;
    Ok(match p.to_str().and_then(plain) {
        Some(s) => PathBuf::from(s),
        None => p,
    })
}

/// The plain form of a Windows verbatim path (`\\?\C:\x`, `\\?\UNC\server\share\x`), if it
/// has one: not too long for the plain form, and with no name Windows would read differently
/// without the prefix (`NUL`, `COM1`, a trailing dot or space).
fn plain(p: &str) -> Option<String> {
    let s = if let Some(rest) = p.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else {
        let rest = p.strip_prefix(r"\\?\")?;
        let b = rest.as_bytes();
        if !(b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && b[2] == b'\\') {
            return None;
        }
        rest.to_string()
    };
    const RESERVED: &[&str] = &["CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"];
    let bad = |name: &str| {
        let stem = name
            .split('.')
            .next()
            .unwrap_or(name)
            .trim_end()
            .to_ascii_uppercase();
        let numbered = stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit();
        name.ends_with('.') || name.ends_with(' ') || RESERVED.contains(&stem.as_str()) || numbered
    };
    (s.len() < 260 && !s.split('\\').skip(1).any(|n| !n.is_empty() && bad(n))).then_some(s)
}

/// The canonical form of `path`, if it lies inside one of `roots` (also canonical).
pub fn inside(roots: &[PathBuf], path: &Path) -> Result<PathBuf> {
    let p = canonical(path)?;
    if roots.iter().any(|r| p.starts_with(r)) {
        Ok(p)
    } else {
        bail!("{} is outside the workspace", path.display())
    }
}

/// What the ignore rules keep one level down in `dir`.
fn kept(dir: &Path) -> HashSet<PathBuf> {
    ignore::WalkBuilder::new(dir)
        .max_depth(Some(1))
        .hidden(false)
        .parents(true)
        .git_ignore(true)
        .git_exclude(true)
        .git_global(true)
        .ignore(true)
        .require_git(true)
        .follow_links(false)
        .build()
        .flatten()
        .filter(|e| e.depth() == 1)
        .map(|e| e.into_path())
        .collect()
}

/// The folder `dir` holds if that's all it holds (`.git` aside, as in a listing).
fn only_folder(dir: &Path) -> Option<PathBuf> {
    let mut only = None;
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        if e.file_name() == ".git" {
            continue;
        }
        if only.is_some() || !e.file_type().ok()?.is_dir() {
            return None;
        }
        only = Some(e.path());
    }
    only
}

/// The folders below `entry` that the tree shows on its row (see `Entry::chain`). A chain stops
/// before a repo of its own and before a folder ignored differently, so the row's icon and dimming
/// hold for all of it.
fn chain(entry: &Entry) -> Vec<Link> {
    // Deep enough for any real layout; a bound in case of a pathological one.
    const MAX: usize = 64;
    let mut links = Vec::new();
    let mut dir = entry.path.clone();
    while links.len() < MAX {
        let Some(next) = only_folder(&dir) else { break };
        if next.join(".git").exists() {
            break;
        }
        // Inside an ignored folder everything is ignored: no need to ask the rules.
        if !entry.ignored && !kept(&dir).contains(&next) {
            break;
        }
        links.push(Link {
            name: next
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default(),
            path: next.clone(),
        });
        dir = next;
    }
    links
}

/// A folder's entries: folders first, then files, by name. Ignored entries are marked, not dropped;
/// `.git` is left out. Symlinks aren't followed. With `compact`, each folder carries its chain.
pub fn list(dir: &Path, compact: bool) -> Result<Listing> {
    let kept = kept(dir);
    let mut entries: Vec<Entry> = Vec::new();
    for e in std::fs::read_dir(dir)?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if name == ".git" {
            continue;
        }
        let ft = e.file_type()?;
        let path = e.path();
        let kind = if ft.is_symlink() {
            Kind::Symlink
        } else if ft.is_dir() {
            Kind::Dir
        } else {
            Kind::File
        };
        let repo = kind == Kind::Dir && path.join(".git").exists();
        entries.push(Entry {
            ignored: !kept.contains(&path),
            name,
            path,
            kind,
            repo,
            chain: Vec::new(),
        });
    }
    entries.sort_by(|a, b| {
        (a.kind != Kind::Dir)
            .cmp(&(b.kind != Kind::Dir))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    let omitted = entries.len().saturating_sub(MAX_ENTRIES);
    entries.truncate(MAX_ENTRIES);
    if compact {
        for e in entries.iter_mut().filter(|e| e.kind == Kind::Dir) {
            e.chain = chain(e);
        }
    }
    Ok(Listing { entries, omitted })
}

/// A file's content for the viewer; see `FileContent::new` for `limit` and `raw`.
pub async fn read(path: &Path, limit: usize, raw: bool) -> Result<FileContent> {
    Ok(FileContent::new_off_thread(tokio::fs::read(path).await?, limit, raw).await)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verbatim_windows_paths_lose_their_prefix_when_safe() {
        assert_eq!(
            plain(r"\\?\C:\dev\projects").as_deref(),
            Some(r"C:\dev\projects")
        );
        assert_eq!(
            plain(r"\\?\UNC\server\share\x").as_deref(),
            Some(r"\\server\share\x")
        );
        // Names the plain form would read differently, paths too long for it, other prefixes,
        // and paths that aren't verbatim at all stay as they are.
        assert_eq!(plain(r"\\?\C:\dev\nul.txt"), None);
        assert_eq!(plain(r"\\?\C:\dev\COM1"), None);
        assert_eq!(plain(r"\\?\C:\dev\trailing."), None);
        assert_eq!(plain(&format!(r"\\?\C:\{}", "a".repeat(300))), None);
        assert_eq!(plain(r"\\?\Volume{1234}\x"), None);
        assert_eq!(plain("/Users/me/dev"), None);
        assert_eq!(plain(r"C:\dev"), None);
    }

    fn git(dir: &Path, args: &[&str]) {
        let ok = std::process::Command::new("git")
            .args(args)
            .current_dir(dir)
            .output()
            .unwrap()
            .status
            .success();
        assert!(ok, "git {args:?}");
    }

    #[test]
    fn lists_with_ignored_marked_and_git_hidden() {
        let t = tempfile::tempdir().unwrap();
        let d = crate::files::canonical(&t.path()).unwrap();
        git(&d, &["init", "-q"]);
        std::fs::write(d.join(".gitignore"), "build/\n*.log\n").unwrap();
        std::fs::create_dir_all(d.join("build")).unwrap();
        std::fs::create_dir_all(d.join("src")).unwrap();
        std::fs::create_dir_all(d.join("nested/.git")).unwrap();
        std::fs::write(d.join("app.log"), "x").unwrap();
        std::fs::write(d.join("Main.rs"), "x").unwrap();
        std::fs::write(d.join(".editorconfig"), "x").unwrap();
        let l = list(&d, false).unwrap();
        let names: Vec<(&str, bool, bool)> = l
            .entries
            .iter()
            .map(|e| (e.name.as_str(), e.ignored, e.repo))
            .collect();
        assert_eq!(
            names,
            vec![
                ("build", true, false),
                ("nested", false, true),
                ("src", false, false),
                (".editorconfig", false, false),
                (".gitignore", false, false),
                ("app.log", true, false),
                ("Main.rs", false, false),
            ]
        );
    }

    #[test]
    fn compact_folders_follow_single_folders() {
        let t = tempfile::tempdir().unwrap();
        let d = crate::files::canonical(&t.path()).unwrap();
        git(&d, &["init", "-q"]);
        std::fs::write(d.join(".gitignore"), "out/\n").unwrap();
        // a/b/c holds a file: a's row is a/b/c.
        std::fs::create_dir_all(d.join("a/b/c")).unwrap();
        std::fs::write(d.join("a/b/c/f"), "x").unwrap();
        // p holds a folder and a file: no chain.
        std::fs::create_dir_all(d.join("p/q")).unwrap();
        std::fs::write(d.join("p/f"), "x").unwrap();
        // r's single folder is a repo: the chain stops before it.
        std::fs::create_dir_all(d.join("r/s/.git")).unwrap();
        // x's single folder is ignored and x isn't: the chain stops before it.
        std::fs::create_dir_all(d.join("x/out/y")).unwrap();
        // An empty folder at the end belongs to the chain.
        std::fs::create_dir_all(d.join("e/f")).unwrap();
        let l = list(&d, true).unwrap();
        let chains: Vec<(&str, Vec<&str>)> = l
            .entries
            .iter()
            .filter(|e| e.kind == Kind::Dir)
            .map(|e| {
                (
                    e.name.as_str(),
                    e.chain.iter().map(|c| c.name.as_str()).collect(),
                )
            })
            .collect();
        assert_eq!(
            chains,
            vec![
                ("a", vec!["b", "c"]),
                ("e", vec!["f"]),
                ("p", vec![]),
                ("r", vec![]),
                ("x", vec![]),
            ]
        );
        let a = &l.entries[0];
        assert_eq!(a.chain[1].path, d.join("a/b/c"));
        // Off, nothing is looked into.
        assert!(
            list(&d, false)
                .unwrap()
                .entries
                .iter()
                .all(|e| e.chain.is_empty())
        );
    }

    #[test]
    fn outside_the_workspace_is_refused() {
        let t = tempfile::tempdir().unwrap();
        let root = crate::files::canonical(&t.path()).unwrap();
        std::fs::create_dir(root.join("in")).unwrap();
        assert!(inside(&[root.join("in")], &root.join("in")).is_ok());
        assert!(inside(&[root.join("in")], &root.join("in/../")).is_err());
    }
}
