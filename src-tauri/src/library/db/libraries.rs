//! The library folders: adding, setting aside, and whether their drive is connected.

use super::*;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    pub id: i64,
    pub path: String,
    pub kind: LibraryKind,
    pub online: bool,
    pub last_scan: Option<i64>,
    pub title_count: i64,
    /// The drive it's on, by its own number rather than its letter.
    #[serde(skip)]
    pub volume: Option<String>,
}

/// What hangs on a folder: said before it's removed, and before it's forgotten for good.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FolderHistory {
    pub id: i64,
    pub path: String,
    pub kind: LibraryKind,
    pub titles: i64,
    /// Episodes and movies watched, and seconds spent watching.
    pub watched: i64,
    pub seconds: f64,
    pub ratings: i64,
    pub listed: i64,
    /// When it was set aside.
    pub removed_at: Option<i64>,
}

pub fn libraries(conn: &Connection) -> rusqlite::Result<Vec<Library>> {
    let mut stmt = conn.prepare(
        "SELECT l.id, l.path, l.kind, l.online, l.last_scan,
                (SELECT COUNT(*) FROM titles t WHERE t.library_id = l.id AND t.present = 1), l.volume
         FROM libraries l WHERE l.removed_at IS NULL ORDER BY l.path",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Library {
            id: r.get(0)?,
            path: r.get(1)?,
            kind: LibraryKind::parse(&r.get::<_, String>(2)?).unwrap_or(LibraryKind::Shows),
            online: r.get(3)?,
            last_scan: r.get(4)?,
            title_count: r.get(5)?,
            volume: r.get(6)?,
        })
    })?;
    rows.collect()
}

pub fn library(conn: &Connection, id: i64) -> rusqlite::Result<Option<Library>> {
    Ok(libraries(conn)?.into_iter().find(|l| l.id == id))
}

/// Adds a folder, or takes back one that was set aside (its next scan brings everything back).
pub fn add_library(conn: &Connection, path: &str, kind: LibraryKind) -> rusqlite::Result<i64> {
    let aside: Option<i64> = conn
        .query_row("SELECT id FROM libraries WHERE removed_at IS NOT NULL AND LOWER(path) = LOWER(?1)", [path], |r| r.get(0))
        .optional()?;
    if let Some(id) = aside {
        conn.execute(
            "UPDATE libraries SET removed_at = NULL, volume = NULL, online = 1, path = ?2, kind = ?3 WHERE id = ?1",
            params![id, path, kind.as_str()],
        )?;
        return Ok(id);
    }
    conn.execute("INSERT INTO libraries (path, kind) VALUES (?1, ?2)", params![path, kind.as_str()])?;
    Ok(conn.last_insert_rowid())
}

/// Sets a folder aside: nothing of it shows any more, but nothing is lost either.
pub fn set_library_aside(conn: &mut Connection, id: i64) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    tx.execute("UPDATE libraries SET removed_at = ?2 WHERE id = ?1", params![id, now()])?;
    tx.execute("UPDATE titles SET present = 0 WHERE library_id = ?1", [id])?;
    tx.execute("UPDATE files SET present = 0 WHERE library_id = ?1", [id])?;
    tx.commit()
}

/// Forgets a folder that was set aside, with all its history.
pub fn forget_library(conn: &mut Connection, id: i64) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM libraries WHERE id = ?1 AND removed_at IS NOT NULL", [id])?;
    for table in ["ratings", "rating_dismissed"] {
        tx.execute(
            &format!(
                "DELETE FROM {table} WHERE kind = 'title' AND item_id NOT IN (SELECT id FROM titles)
                    OR kind = 'season' AND item_id NOT IN (SELECT id FROM seasons)
                    OR kind = 'file' AND item_id NOT IN (SELECT id FROM files)"
            ),
            [],
        )?;
    }
    tx.commit()
}

/// What hangs on each folder: the ones in use (`aside` = false) or the ones set aside.
pub fn folder_history(conn: &Connection, aside: bool) -> rusqlite::Result<Vec<FolderHistory>> {
    let mut stmt = conn.prepare(
        "SELECT l.id, l.path, l.kind, l.removed_at,
                (SELECT COUNT(DISTINCT f.title_id) FROM files f WHERE f.library_id = l.id AND (l.removed_at IS NOT NULL OR f.present = 1)),
                (SELECT COUNT(*) FROM watch w JOIN files f ON f.id = w.file_id
                  WHERE f.library_id = l.id AND w.watched = 1 AND f.role IN ('episode', 'movie')),
                (SELECT COALESCE(SUM(g.seconds), 0) FROM watch_log g JOIN files f ON f.id = g.file_id WHERE f.library_id = l.id),
                (SELECT COUNT(*) FROM ratings r WHERE r.kind = 'title' AND r.item_id IN (SELECT id FROM titles WHERE library_id = l.id)
                     OR r.kind = 'season' AND r.item_id IN (SELECT s.id FROM seasons s JOIN titles t ON t.id = s.title_id WHERE t.library_id = l.id)
                     OR r.kind = 'file' AND r.item_id IN (SELECT id FROM files WHERE library_id = l.id)),
                (SELECT COUNT(*) FROM my_list m JOIN titles t ON t.id = m.title_id WHERE t.library_id = l.id)
         FROM libraries l WHERE (l.removed_at IS NOT NULL) = ?1 ORDER BY l.path",
    )?;
    let rows = stmt.query_map([aside], |r| {
        Ok(FolderHistory {
            id: r.get(0)?,
            path: r.get(1)?,
            kind: LibraryKind::parse(&r.get::<_, String>(2)?).unwrap_or(LibraryKind::Shows),
            removed_at: r.get(3)?,
            titles: r.get(4)?,
            watched: r.get(5)?,
            seconds: r.get(6)?,
            ratings: r.get(7)?,
            listed: r.get(8)?,
        })
    })?;
    rows.collect()
}

pub fn set_online(conn: &Connection, id: i64, online: bool) -> rusqlite::Result<()> {
    conn.execute("UPDATE libraries SET online = ?2 WHERE id = ?1", params![id, online])?;
    Ok(())
}

pub fn set_volume(conn: &Connection, id: i64, volume: Option<&str>) -> rusqlite::Result<()> {
    conn.execute("UPDATE libraries SET volume = ?2 WHERE id = ?1", params![id, volume])?;
    Ok(())
}

/// The folder's drive came back under another letter: everything in it is where it was, on that letter.
/// False (and nothing changed) when another folder of the library is there already.
pub fn move_library(conn: &mut Connection, id: i64, path: &str) -> rusqlite::Result<bool> {
    let tx = conn.transaction()?;
    let old: String = tx.query_row("SELECT path FROM libraries WHERE id = ?1", [id], |r| r.get(0))?;
    let taken: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM libraries WHERE id <> ?1 AND LOWER(path) = LOWER(?2))
             OR EXISTS (SELECT 1 FROM files f JOIN files g ON g.path = ?2 || SUBSTR(f.path, LENGTH(?3) + 1) AND g.library_id <> ?1
                        WHERE f.library_id = ?1)",
        params![id, path, old],
        |r| r.get(0),
    )?;
    if taken {
        return Ok(false);
    }
    tx.execute("UPDATE libraries SET path = ?2 WHERE id = ?1", params![id, path])?;
    tx.execute(
        "UPDATE OR IGNORE promoted_specials SET path = ?2 || SUBSTR(path, LENGTH(?3) + 1)
         WHERE path IN (SELECT path FROM files WHERE library_id = ?1)",
        params![id, path, old],
    )?;
    tx.execute("UPDATE files SET path = ?2 || SUBSTR(path, LENGTH(?3) + 1) WHERE library_id = ?1", params![id, path, old])?;
    tx.execute("UPDATE titles SET folder = ?2 || SUBSTR(folder, LENGTH(?3) + 1) WHERE library_id = ?1", params![id, path, old])?;
    tx.commit()?;
    Ok(true)
}

/// Whether a scan found anything this library had: a drive that only got the same letter has none of it.
pub fn knows_any(conn: &Connection, id: i64, titles: &[ScannedTitle]) -> rusqlite::Result<bool> {
    let known: HashSet<String> = {
        let mut stmt = conn.prepare("SELECT path FROM files WHERE library_id = ?1 AND present = 1")?;
        let rows = stmt.query_map([id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        rows
    };
    Ok(known.is_empty() || titles.iter().flat_map(|t| &t.files).any(|f| known.contains(f.path.to_string_lossy().as_ref())))
}
