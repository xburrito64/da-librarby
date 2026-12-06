//! Saving an AniList match, fixing matches by hand, and tidying saved descriptions.

use super::*;

/// Artwork saved for a match, by AniList id.
#[derive(Default)]
pub struct SavedArt {
    pub covers: HashMap<i64, SavedCover>,
    pub banner: Option<String>,
}

pub fn save_show_match(
    conn: &mut Connection,
    title_id: i64,
    input: &ShowInput,
    m: &ShowMatch,
    art: &SavedArt,
) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let now = now();
    let cover = |id: i64| art.covers.get(&id);

    let root = m.root.as_ref();
    let root_cover = root.and_then(|r| cover(r.id));
    tx.execute(
        "INSERT OR REPLACE INTO title_meta
           (title_id, provider, provider_id, locked, name, description, year, genres, score, status, studio,
            color, cover, thumb, banner, updated_at)
         VALUES (?1, 'anilist', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            title_id,
            root.map(|r| r.id.to_string()),
            input.locked_root.is_some(),
            root.map(Media::display_title),
            root.and_then(Media::plain_description),
            root.and_then(Media::year),
            root.map(|r| serde_json::to_string(&r.genres).unwrap_or_default()),
            root.and_then(|r| r.average_score),
            root.and_then(|r| r.status.clone()),
            root.and_then(|r| r.studios.as_ref()).and_then(|s| s.nodes.first()).map(|s| s.name.clone()),
            root.and_then(|r| r.cover_image.as_ref()).and_then(|c| c.color.clone()),
            root_cover.map(|c| c.cover.clone()),
            root_cover.map(|c| c.thumb.clone()),
            art.banner,
            now,
        ],
    )?;

    for season in &m.seasons {
        let first = season.entries.first();
        let ids: Vec<i64> = season.entries.iter().map(|e| e.id).collect();
        let c = first.and_then(|f| cover(f.id));
        tx.execute(
            "INSERT OR REPLACE INTO season_meta
               (season_id, provider_ids, locked, name, description, year, score, cover, thumb, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                season.season_id,
                serde_json::to_string(&ids).unwrap_or_else(|_| "[]".into()),
                season.locked,
                first.map(Media::display_title),
                first.and_then(Media::plain_description),
                first.and_then(Media::year),
                first.and_then(|f| f.average_score),
                c.map(|c| c.cover.clone()),
                c.map(|c| c.thumb.clone()),
                now,
            ],
        )?;
    }

    for ep in &m.episodes {
        tx.execute(
            "INSERT INTO file_meta (file_id, provider_id, provider_episode, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (file_id) DO UPDATE SET provider_id = ?2, provider_episode = ?3, updated_at = ?4
             WHERE locked = 0",
            params![ep.file_id, ep.media_id.map(|id| id.to_string()), ep.episode, now],
        )?;
    }

    for movie in &m.movies {
        let media = movie.media.as_ref();
        let c = media.and_then(|x| cover(x.id));
        tx.execute(
            "INSERT OR REPLACE INTO file_meta
               (file_id, provider_id, locked, name, description, year, cover, thumb, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                movie.file_id,
                media.map(|x| x.id.to_string()),
                movie.locked,
                media.map(Media::display_title),
                media.and_then(Media::plain_description),
                media.and_then(Media::year),
                c.map(|c| c.cover.clone()),
                c.map(|c| c.thumb.clone()),
                now,
            ],
        )?;
    }

    tx.commit()
}


/// "auto" clears the hand-made choice, "none" says there's no match, "pick" uses `id` (on AniList for
/// an anime, TMDB otherwise), "pick-tmdb" an anime movie's `id` on TMDB.
pub fn set_title_choice(conn: &Connection, title_id: i64, mode: &str, id: Option<i64>) -> rusqlite::Result<()> {
    let anime = title_kind(conn, title_id)?.as_deref() == Some("anime");
    let provider = if anime && mode != "pick-tmdb" { "anilist" } else { "tmdb" };
    clear_unlocked_children(conn, title_id)?;
    match mode {
        "auto" => {
            conn.execute("DELETE FROM title_meta WHERE title_id = ?1", [title_id])?;
        }
        _ => {
            let id = if mode.starts_with("pick") { id.map(|i| i.to_string()) } else { None };
            conn.execute(
                "INSERT OR REPLACE INTO title_meta (title_id, provider, provider_id, locked, updated_at)
                 VALUES (?1, ?2, ?3, 1, ?4)",
                params![title_id, provider, id, now()],
            )?;
        }
    }
    Ok(())
}

/// Empty `ids` goes back to automatic matching for the season.
pub fn set_season_choice(conn: &Connection, season_id: i64, ids: &[i64]) -> rusqlite::Result<i64> {
    let title_id: i64 = conn.query_row("SELECT title_id FROM seasons WHERE id = ?1", [season_id], |r| r.get(0))?;
    if ids.is_empty() {
        conn.execute("DELETE FROM season_meta WHERE season_id = ?1", [season_id])?;
    } else {
        conn.execute(
            "INSERT OR REPLACE INTO season_meta (season_id, provider_ids, locked, updated_at) VALUES (?1, ?2, 1, ?3)",
            params![season_id, serde_json::to_string(ids).unwrap_or_default(), now()],
        )?;
    }
    conn.execute(
        "DELETE FROM file_meta WHERE locked = 0 AND file_id IN (SELECT id FROM files WHERE season_id = ?1)",
        [season_id],
    )?;
    Ok(title_id)
}

pub(super) fn clear_unlocked_children(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    conn.execute(
        "DELETE FROM season_meta WHERE locked = 0 AND season_id IN (SELECT id FROM seasons WHERE title_id = ?1)",
        [title_id],
    )?;
    conn.execute(
        "DELETE FROM file_meta WHERE locked = 0 AND file_id IN (SELECT id FROM files WHERE title_id = ?1)",
        [title_id],
    )?;
    Ok(())
}

/// One-time tidy-up of descriptions saved before editor notes were stripped.
pub fn clean_saved_descriptions(conn: &mut Connection) -> rusqlite::Result<()> {
    if setting(conn, "descriptions_cleaned")?.is_some() {
        return Ok(());
    }
    let tx = conn.transaction()?;
    for (table, key) in [("title_meta", "title_id"), ("season_meta", "season_id"), ("file_meta", "file_id")] {
        let rows: Vec<(i64, String)> = {
            let mut stmt = tx.prepare(&format!("SELECT {key}, description FROM {table} WHERE description IS NOT NULL"))?;
            let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
            rows
        };
        for (id, text) in rows {
            let cleaned = crate::metadata::anilist::strip_editor_notes(&text);
            tx.execute(&format!("UPDATE {table} SET description = ?2 WHERE {key} = ?1"), params![id, cleaned])?;
        }
    }
    set_setting(&tx, "descriptions_cleaned", Some("1"))?;
    tx.commit()
}
