//! The library folders: adding, removing, and whether their drive is connected.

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
}

pub fn libraries(conn: &Connection) -> rusqlite::Result<Vec<Library>> {
    let mut stmt = conn.prepare(
        "SELECT l.id, l.path, l.kind, l.online, l.last_scan,
                (SELECT COUNT(*) FROM titles t WHERE t.library_id = l.id AND t.present = 1)
         FROM libraries l ORDER BY l.path",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Library {
            id: r.get(0)?,
            path: r.get(1)?,
            kind: LibraryKind::parse(&r.get::<_, String>(2)?).unwrap_or(LibraryKind::Shows),
            online: r.get(3)?,
            last_scan: r.get(4)?,
            title_count: r.get(5)?,
        })
    })?;
    rows.collect()
}

pub fn library(conn: &Connection, id: i64) -> rusqlite::Result<Option<Library>> {
    Ok(libraries(conn)?.into_iter().find(|l| l.id == id))
}

pub fn add_library(conn: &Connection, path: &str, kind: LibraryKind) -> rusqlite::Result<i64> {
    conn.execute("INSERT INTO libraries (path, kind) VALUES (?1, ?2)", params![path, kind.as_str()])?;
    Ok(conn.last_insert_rowid())
}

pub fn remove_library(conn: &Connection, id: i64) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM libraries WHERE id = ?1", [id])?;
    Ok(())
}

pub fn set_online(conn: &Connection, id: i64, online: bool) -> rusqlite::Result<()> {
    conn.execute("UPDATE libraries SET online = ?2 WHERE id = ?1", params![id, online])?;
    Ok(())
}
