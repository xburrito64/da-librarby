//! Applying a scan: what's on disk becomes titles, seasons and files (missing ones are marked
//! `present = 0`, never deleted).

use super::*;

#[derive(Debug, Default, Clone, Serialize)]
pub struct ScanStats {
    pub added: usize,
    pub updated: usize,
    pub removed: usize,
    /// Shows and movies found again somewhere else.
    #[serde(skip)]
    pub moved: Vec<Moved>,
}

impl ScanStats {
    pub fn changed(&self) -> bool {
        self.added + self.updated + self.removed + self.moved.len() > 0
    }
}

const FILE_COLUMNS: &str = "path, id, title_id, season_id, size, mtime, role, episode, episode_end, name, year, sort, present, extra_group, extra_movie";

fn existing_file(r: &rusqlite::Row) -> rusqlite::Result<(String, ExistingFile)> {
    Ok((
        r.get(0)?,
        ExistingFile {
            id: r.get(1)?,
            title_id: r.get(2)?,
            season_id: r.get(3)?,
            size: r.get(4)?,
            mtime: r.get(5)?,
            role: r.get(6)?,
            episode: r.get(7)?,
            episode_end: r.get(8)?,
            name: r.get(9)?,
            year: r.get(10)?,
            sort: r.get(11)?,
            present: r.get(12)?,
            extra_group: r.get(13)?,
            extra_movie: r.get(14)?,
        },
    ))
}

struct ExistingFile {
    id: i64,
    title_id: i64,
    season_id: Option<i64>,
    size: i64,
    mtime: i64,
    role: String,
    episode: Option<f64>,
    episode_end: Option<f64>,
    name: Option<String>,
    year: Option<i32>,
    sort: i64,
    present: bool,
    extra_group: Option<String>,
    extra_movie: bool,
}

/// Brings the database in line with a fresh scan of one library, touching only what changed.
pub fn apply_scan(conn: &mut Connection, library_id: i64, titles: &[ScannedTitle]) -> rusqlite::Result<ScanStats> {
    let tx = conn.transaction()?;
    let now = now();
    let mut stats = ScanStats::default();

    let existing_titles: HashMap<String, i64> = {
        let mut stmt = tx.prepare("SELECT key, id FROM titles WHERE library_id = ?1")?;
        let rows = stmt.query_map([library_id], |r| Ok((r.get(0)?, r.get(1)?)))?;
        rows.collect::<rusqlite::Result<_>>()?
    };
    let existing_files: HashMap<String, ExistingFile> = {
        let mut stmt = tx.prepare(&format!("SELECT {FILE_COLUMNS} FROM files WHERE library_id = ?1"))?;
        let rows = stmt.query_map([library_id], existing_file)?;
        rows.collect::<rusqlite::Result<_>>()?
    };

    // The same file, known to another library (one set aside, or whose folder was inside or around
    // this one): it's this library's now.
    let elsewhere = |path: &str| {
        tx.query_row(&format!("SELECT {FILE_COLUMNS} FROM files WHERE path = ?1"), [path], existing_file).optional()
    };
    // Titles whose files belong to another title now, with how many of each.
    let mut renamed: HashMap<(i64, i64), i64> = HashMap::new();

    let mut title_ids: HashMap<&str, i64> = HashMap::new();
    let mut seen_titles = HashSet::new();
    let mut seen_files = HashSet::new();

    for title in titles {
        let parent_id = title.parent_key.as_deref().and_then(|k| title_ids.get(k).copied());
        let folder = title.folder.to_string_lossy();
        let title_id = match existing_titles.get(&title.key) {
            Some(&id) => {
                tx.execute(
                    "UPDATE titles SET parent_id = ?2, is_movie = ?3, name = ?4, year = ?5, folder = ?6, kind = ?7,
                         present = 1
                     WHERE id = ?1",
                    params![id, parent_id, title.is_movie, title.name, title.year, folder, title.kind.as_str()],
                )?;
                id
            }
            None => {
                tx.execute(
                    "INSERT INTO titles (library_id, key, parent_id, is_movie, name, year, folder, kind, added_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![
                        library_id, title.key, parent_id, title.is_movie, title.name, title.year, folder,
                        title.kind.as_str(), now
                    ],
                )?;
                tx.last_insert_rowid()
            }
        };
        title_ids.insert(&title.key, title_id);
        seen_titles.insert(title_id);

        // Seasons, matched by their stable key.
        let mut season_ids = Vec::with_capacity(title.seasons.len());
        for season in &title.seasons {
            tx.execute(
                "INSERT INTO seasons (title_id, key, number, label, sort) VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT (title_id, key) DO UPDATE SET number = ?3, label = ?4, sort = ?5, present = 1",
                params![title_id, season.key, season.number, season.label, season.sort],
            )?;
            let id: i64 = tx.query_row(
                "SELECT id FROM seasons WHERE title_id = ?1 AND key = ?2",
                params![title_id, season.key],
                |r| r.get(0),
            )?;
            season_ids.push(id);
        }
        let keys: Vec<&str> = title.seasons.iter().map(|s| s.key.as_str()).collect();
        mark_missing_seasons(&tx, title_id, &keys)?;

        for file in &title.files {
            let path = file.path.to_string_lossy();
            let season_id = file.season.map(|i| season_ids[i]);
            let role = file.role.as_str();
            let extra_group = file.extra.as_ref().and_then(|g| g.label.clone());
            let extra_movie = file.extra.as_ref().is_some_and(|g| g.movie);
            let found = if existing_files.contains_key(path.as_ref()) { None } else { elsewhere(&path)?.map(|(_, f)| f) };
            match existing_files.get(path.as_ref()).or(found.as_ref()) {
                Some(old) => {
                    if old.title_id != title_id {
                        *renamed.entry((old.title_id, title_id)).or_default() += 1;
                    }
                    seen_files.insert(old.id);
                    let same = old.present
                        && old.title_id == title_id
                        && old.season_id == season_id
                        && old.size == file.size as i64
                        && old.mtime == file.mtime
                        && old.role == role
                        && old.episode == file.episode
                        && old.episode_end == file.episode_end
                        && old.name == file.name
                        && old.year == file.year
                        && old.sort == file.sort
                        && old.extra_group == extra_group
                        && old.extra_movie == extra_movie;
                    if !same {
                        // It became something else (a movie, part of another show or season, another
                        // episode): what was looked up for it no longer fits, so look it up again.
                        if old.title_id != title_id
                            || old.season_id != season_id
                            || old.role != role
                            || old.episode != file.episode
                            || old.episode_end != file.episode_end
                        {
                            tx.execute("DELETE FROM file_meta WHERE file_id = ?1 AND locked = 0", [old.id])?;
                        }
                        tx.execute(
                            "UPDATE files SET title_id = ?2, season_id = ?3, size = ?4, mtime = ?5, role = ?6,
                                 episode = ?7, episode_end = ?8, name = ?9, year = ?10, sort = ?11, present = 1,
                                 extra_group = ?12, extra_movie = ?13, library_id = ?14
                             WHERE id = ?1",
                            params![
                                old.id, title_id, season_id, file.size as i64, file.mtime, role,
                                file.episode, file.episode_end, file.name, file.year, file.sort, extra_group,
                                extra_movie, library_id
                            ],
                        )?;
                        if old.present { stats.updated += 1 } else { stats.added += 1 }
                    }
                }
                None => {
                    tx.execute(
                        "INSERT INTO files (library_id, title_id, season_id, path, size, mtime, role,
                                            episode, episode_end, name, year, sort, added_at, extra_group, extra_movie)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
                        params![
                            library_id, title_id, season_id, path, file.size as i64, file.mtime, role,
                            file.episode, file.episode_end, file.name, file.year, file.sort, now, extra_group,
                            extra_movie
                        ],
                    )?;
                    stats.added += 1;
                }
            }
        }
        if !existing_titles.contains_key(&title.key) {
            // A title made from files that were already here (a movie moved out of its show into
            // a title of its own) isn't new: it dates from its oldest file.
            tx.execute(
                "UPDATE titles SET added_at = COALESCE((SELECT MIN(added_at) FROM files WHERE title_id = ?1), added_at)
                 WHERE id = ?1",
                [title_id],
            )?;
        }
    }

    for old in existing_files.values() {
        if old.present && !seen_files.contains(&old.id) {
            tx.execute("UPDATE files SET present = 0 WHERE id = ?1", [old.id])?;
            stats.removed += 1;
        }
    }
    for &id in existing_titles.values() {
        if !seen_titles.contains(&id) {
            tx.execute("UPDATE titles SET present = 0 WHERE id = ?1", [id])?;
        }
    }
    tx.execute(
        "UPDATE libraries SET online = 1, last_scan = ?2, first_scan = COALESCE(first_scan, ?2) WHERE id = ?1",
        params![library_id, now],
    )?;
    stats.moved = carry_over(&tx, &renamed)?;
    tx.commit()?;
    Ok(stats)
}

fn mark_missing_seasons(conn: &Connection, title_id: i64, keep: &[&str]) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare("SELECT id, key FROM seasons WHERE title_id = ?1 AND present = 1")?;
    let rows: Vec<(i64, String)> =
        stmt.query_map([title_id], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
    for (id, key) in rows {
        if !keep.contains(&key.as_str()) {
            conn.execute("UPDATE seasons SET present = 0 WHERE id = ?1", [id])?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::scan::scan_library;
    use std::fs;
    use std::path::PathBuf;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("da-librarby-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn touch(path: &Path) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, b"x").unwrap();
    }

    fn rescan(conn: &mut Connection, id: i64, root: &Path) -> ScanStats {
        let titles = scan_library(root, LibraryKind::Anime).unwrap();
        apply_scan(conn, id, &titles).unwrap()
    }

    #[test]
    fn rescans_only_record_changes() {
        let root = temp_dir("rescan");
        let show = root.join("Show").join("Show S01");
        touch(&show.join("Show - S01E01 - One.mkv"));
        touch(&show.join("Show - S01E02 - Two.mkv"));

        let mut conn = open(&root.join("test.db")).unwrap();
        let id = add_library(&conn, &root.to_string_lossy(), LibraryKind::Anime).unwrap();

        let first = rescan(&mut conn, id, &root);
        assert_eq!((first.added, first.updated, first.removed), (2, 0, 0));

        let again = rescan(&mut conn, id, &root);
        assert!(!again.changed(), "unchanged folders must not touch the database");

        touch(&show.join("Show - S01E03 - Three.mkv"));
        let added = rescan(&mut conn, id, &root);
        assert_eq!(added.added, 1);

        fs::remove_file(show.join("Show - S01E01 - One.mkv")).unwrap();
        let removed = rescan(&mut conn, id, &root);
        assert_eq!(removed.removed, 1);
        let summary = &titles(&conn, &root).unwrap()[0];
        assert_eq!(summary.episodes, 2);

        // The row is kept (hidden), so it comes back with the same id if the file returns.
        let old_id: i64 = conn
            .query_row("SELECT id FROM files WHERE path LIKE '%E01%' AND present = 0", [], |r| r.get(0))
            .unwrap();
        touch(&show.join("Show - S01E01 - One.mkv"));
        rescan(&mut conn, id, &root);
        let new_id: i64 = conn
            .query_row("SELECT id FROM files WHERE path LIKE '%E01%' AND present = 1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(old_id, new_id);

        // A missing library folder (disconnected drive) can't be scanned at all.
        assert!(scan_library(&root.join("not-there"), LibraryKind::Anime).is_err());

        drop(conn);
        let _ = fs::remove_dir_all(&root);
    }
}

#[cfg(test)]
mod category_tests {
    use super::*;
    use crate::library::scan::scan_library;
    use std::fs;

    #[test]
    fn drive_with_category_folders() {
        let root = std::env::temp_dir().join(format!("da-librarby-test-drive-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        for path in [
            "Anime/Show/Show S01/Show - S01E01 - One.mkv",
            "Cartoons/Toon/Toon S01/Toon - S01E01 - Pilot.mkv",
            "Mobies/Film (2020)/Film (2020).mkv",
        ] {
            let p = root.join(path);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, b"x").unwrap();
        }
        let mut conn = open(&root.join("test.db")).unwrap();
        let id = add_library(&conn, &root.to_string_lossy(), LibraryKind::Shows).unwrap();
        let scanned = scan_library(&root, LibraryKind::Shows).unwrap();
        apply_scan(&mut conn, id, &scanned).unwrap();

        let mut kinds: Vec<(String, LibraryKind, bool)> =
            titles(&conn, &root).unwrap().into_iter().map(|t| (t.name, t.kind, t.is_movie)).collect();
        kinds.sort_by(|a, b| a.0.cmp(&b.0));
        assert_eq!(
            kinds,
            [
                ("Film".to_string(), LibraryKind::Movies, true),
                ("Show".to_string(), LibraryKind::Anime, false),
                ("Toon".to_string(), LibraryKind::Shows, false),
            ]
        );
        drop(conn);
        let _ = fs::remove_dir_all(&root);
    }
}
