//! Reading and writing metadata in the library database. Here: what still needs looking up, the
//! AniList answers kept, and settings; the rest is in the parts below (saving matches, version
//! markers, TMDB, One Pace).

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension};

use super::anilist::Media;
use super::anime_match::{EpisodeInput, Locked, MovieInput, SeasonInput, ShowInput, ShowMatch};
use super::images::SavedCover;
use super::onepace;
use super::tmdb::{year_of, CollectionPart, Episode, Movie, Named};
use super::tmdb_match::TvMatch;
use crate::library::db::now;

mod saving;
mod versions;
mod tmdb_info;
mod one_pace;

pub use saving::*;
pub use versions::*;
pub use tmdb_info::*;
pub use one_pace::*;

/// Anime titles with something not yet looked up: a new show, a new season, a new episode or movie.
pub fn anime_titles_needing_work(conn: &Connection) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare(
        "SELECT t.id FROM titles t JOIN libraries l ON l.id = t.library_id
         WHERE t.present = 1 AND COALESCE(t.kind, l.kind) = 'anime' AND (
             NOT EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id)
             OR EXISTS (SELECT 1 FROM seasons s WHERE s.title_id = t.id AND s.present = 1
                        AND NOT EXISTS (SELECT 1 FROM season_meta sm WHERE sm.season_id = s.id))
             OR EXISTS (SELECT 1 FROM files f WHERE f.title_id = t.id AND f.present = 1
                        AND f.role IN ('episode', 'movie')
                        AND NOT EXISTS (SELECT 1 FROM file_meta fm WHERE fm.file_id = f.id))
             -- Matched on TMDB while AniList was down: on AniList again once it's back.
             OR EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id AND m.fallback = 1))
         ORDER BY t.name",
    )?;
    let ids = stmt.query_map([], |r| r.get(0))?.collect();
    ids
}

/// Where an anime movie's info comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MovieSource {
    /// AniList (matched there, not looked up yet, or "no match" chosen); TMDB adds its cast and facts.
    AniList,
    /// TMDB, as AniList doesn't have it (Attack on Titan: THE LAST ATTACK).
    Tmdb,
    /// TMDB, picked by hand.
    TmdbPicked,
}

pub fn anime_movie_source(conn: &Connection, title_id: i64) -> rusqlite::Result<MovieSource> {
    let row: Option<(String, Option<String>, bool)> = conn
        .query_row("SELECT provider, provider_id, locked FROM title_meta WHERE title_id = ?1", [title_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })
        .optional()?;
    Ok(match row {
        Some((provider, _, locked)) if provider == "tmdb" => if locked { MovieSource::TmdbPicked } else { MovieSource::Tmdb },
        Some((_, None, false)) => MovieSource::Tmdb,
        _ => MovieSource::AniList,
    })
}

/// Whether an anime was matched on TMDB while AniList was down (see `mark_fallback`).
pub fn is_fallback(conn: &Connection, title_id: i64) -> rusqlite::Result<bool> {
    conn.query_row("SELECT fallback FROM title_meta WHERE title_id = ?1", [title_id], |r| r.get(0))
        .optional()
        .map(|v| v.unwrap_or(false))
}

/// Notes that an anime's info came from TMDB because AniList was down: it's matched on AniList again
/// once AniList is back.
pub fn mark_fallback(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    conn.execute("UPDATE title_meta SET fallback = 1 WHERE title_id = ?1", [title_id])?;
    Ok(())
}

/// AniList is back: an anime matched on TMDB meanwhile forgets that match (not what was chosen by
/// hand), to be matched on AniList like a new one.
pub fn forget_fallback(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    if !is_fallback(conn, title_id)? {
        return Ok(());
    }
    conn.execute("DELETE FROM title_meta WHERE title_id = ?1 AND locked = 0", [title_id])?;
    conn.execute("UPDATE title_meta SET fallback = 0 WHERE title_id = ?1", [title_id])?;
    clear_unlocked_children(conn, title_id)
}

pub fn is_anime(conn: &Connection, title_id: i64) -> rusqlite::Result<bool> {
    conn.query_row(
        "SELECT COALESCE(t.kind, l.kind) = 'anime' FROM titles t JOIN libraries l ON l.id = t.library_id WHERE t.id = ?1",
        [title_id],
        |r| r.get(0),
    )
    .optional()
    .map(|v| v.unwrap_or(false))
}

pub fn load_show_input(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<ShowInput>> {
    let head = conn
        .query_row(
            "SELECT t.name, t.is_movie, m.locked, m.provider_id, t.year,
                    (SELECT p.name FROM titles p WHERE p.id = t.parent_id) FROM titles t
             LEFT JOIN title_meta m ON m.title_id = t.id WHERE t.id = ?1",
            [title_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, bool>(1)?,
                    r.get::<_, Option<bool>>(2)?,
                    r.get::<_, Option<String>>(3)?,
                    r.get::<_, Option<i32>>(4)?,
                    r.get::<_, Option<String>>(5)?,
                ))
            },
        )
        .optional()?;
    let Some((name, is_movie, locked, provider_id, year, parent)) = head else { return Ok(None) };
    let locked_root = locked_choice(locked, provider_id.clone());

    let mut stmt = conn.prepare(
        "SELECT s.id, s.number, sm.locked, sm.provider_ids, s.label FROM seasons s
         LEFT JOIN season_meta sm ON sm.season_id = s.id
         WHERE s.title_id = ?1 AND s.present = 1 ORDER BY s.sort",
    )?;
    let mut seasons: Vec<SeasonInput> = stmt
        .query_map([title_id], |r| {
            let locked: Option<bool> = r.get(2)?;
            let ids: Option<String> = r.get(3)?;
            Ok(SeasonInput {
                id: r.get(0)?,
                number: r.get(1)?,
                label: r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                locked: if locked == Some(true) {
                    Some(ids.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default())
                } else {
                    None
                },
                episodes: Vec::new(),
            })
        })?
        .collect::<rusqlite::Result<_>>()?;

    // (With the AniList entry each file is matched to, for an anime.)
    let mut stmt = conn.prepare(
        "SELECT f.id, f.season_id, f.episode, f.episode_end, f.name,
                CASE WHEN tm.provider = 'anilist' THEN fm.provider_id END
         FROM files f
         LEFT JOIN file_meta fm ON fm.file_id = f.id
         LEFT JOIN title_meta tm ON tm.title_id = f.title_id
         WHERE f.title_id = ?1 AND f.present = 1 AND f.role = 'episode' ORDER BY f.sort",
    )?;
    #[allow(clippy::type_complexity)]
    let rows: Vec<(i64, Option<i64>, Option<f64>, Option<f64>, Option<String>, Option<String>)> = stmt
        .query_map([title_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))?
        .collect::<rusqlite::Result<_>>()?;
    let matched: Vec<i64> = rows.iter().filter_map(|r| r.5.as_deref()?.parse().ok()).collect();
    let one_episode = one_episode_names(conn, &matched, provider_id.as_deref())?;
    for (file_id, season_id, episode, episode_end, name, media_id) in rows {
        if let Some(season) = seasons.iter_mut().find(|s| Some(s.id) == season_id) {
            let other_names = media_id.and_then(|id| id.parse::<i64>().ok()).and_then(|id| one_episode.get(&id).cloned()).unwrap_or_default();
            season.episodes.push(EpisodeInput { file_id, episode, episode_end, name, other_names });
        }
    }

    let mut stmt = conn.prepare(
        "SELECT f.id, f.name, f.year, fm.locked, fm.provider_id FROM files f
         LEFT JOIN file_meta fm ON fm.file_id = f.id
         WHERE f.title_id = ?1 AND f.present = 1 AND f.role = 'movie' ORDER BY f.sort",
    )?;
    let movies = stmt
        .query_map([title_id], |r| {
            Ok(MovieInput {
                file_id: r.get(0)?,
                name: r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                year: r.get(2)?,
                locked: locked_choice(r.get(3)?, r.get(4)?),
            })
        })?
        .collect::<rusqlite::Result<_>>()?;

    Ok(Some(ShowInput { name, year, is_movie, parent, locked_root, seasons, movies }))
}

/// The names of those of these AniList entries that are one episode long (a special, an OVA, a
/// movie), from what was fetched before: the entry itself, or the show's (`root`) list of related
/// entries.
fn one_episode_names(conn: &Connection, ids: &[i64], root: Option<&str>) -> rusqlite::Result<HashMap<i64, Vec<String>>> {
    let mut out = HashMap::new();
    if ids.is_empty() {
        return Ok(out);
    }
    let mut stmt = conn.prepare("SELECT json FROM provider_cache WHERE provider = 'anilist' AND id = ?1")?;
    let mut fetched = |id: &str| -> rusqlite::Result<Option<Media>> {
        let json: Option<String> = stmt.query_row([id], |r| r.get(0)).optional()?;
        Ok(json.and_then(|j| serde_json::from_str::<Media>(&j).ok()))
    };
    let show = match root {
        Some(id) => fetched(id)?,
        None => None,
    };
    for &id in ids {
        if out.contains_key(&id) {
            continue;
        }
        let names: Option<Vec<String>> = match fetched(&id.to_string())? {
            Some(m) => (m.episodes == Some(1)).then(|| m.all_titles().into_iter().map(String::from).collect()),
            None => show
                .as_ref()
                .and_then(|s| s.relations().find(|e| e.node.id == id))
                .filter(|e| e.node.episodes == Some(1))
                .map(|e| e.node.all_titles().into_iter().map(String::from).collect()),
        };
        if let Some(names) = names {
            out.insert(id, names);
        }
    }
    Ok(out)
}

fn locked_choice(locked: Option<bool>, provider_id: Option<String>) -> Locked {
    (locked == Some(true)).then(|| provider_id.and_then(|id| id.parse().ok()))
}

// ---------------------------------------------------------------------------------------------
// AniList response cache

pub fn cached_media(conn: &Connection, ids: &[i64]) -> rusqlite::Result<HashMap<i64, Media>> {
    let mut out = HashMap::new();
    let mut stmt = conn.prepare("SELECT json, fetched_at FROM provider_cache WHERE provider = 'anilist' AND id = ?1")?;
    for id in ids {
        let row: Option<(String, i64)> =
            stmt.query_row([id.to_string()], |r| Ok((r.get(0)?, r.get(1)?))).optional()?;
        let Some((json, fetched_at)) = row else { continue };
        let Ok(media) = serde_json::from_str::<Media>(&json) else { continue };
        // Finished shows don't change much; airing ones gain episodes.
        let max_age = if media.status.as_deref() == Some("FINISHED") { 30 * 86_400 } else { 2 * 86_400 };
        if now() - fetched_at < max_age {
            out.insert(*id, media);
        }
    }
    Ok(out)
}

pub fn store_media(conn: &Connection, media: &[Media]) -> rusqlite::Result<()> {
    let now = now();
    for m in media {
        let json = serde_json::to_string(m).unwrap_or_default();
        conn.execute(
            "INSERT OR REPLACE INTO provider_cache (provider, id, json, fetched_at) VALUES ('anilist', ?1, ?2, ?3)",
            params![m.id.to_string(), json, now],
        )?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------------------------
// Settings

pub fn setting(conn: &Connection, key: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional()
}

/// Every setting whose key starts with this.
pub fn settings_from(conn: &Connection, prefix: &str) -> rusqlite::Result<HashMap<String, String>> {
    let mut stmt = conn.prepare("SELECT key, value FROM settings WHERE substr(key, 1, length(?1)) = ?1")?;
    let rows = stmt.query_map([prefix], |r| Ok((r.get(0)?, r.get(1)?)))?;
    rows.collect()
}

pub fn set_setting(conn: &Connection, key: &str, value: Option<&str>) -> rusqlite::Result<()> {
    match value {
        Some(v) => conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)", params![key, v])?,
        None => conn.execute("DELETE FROM settings WHERE key = ?1", [key])?,
    };
    Ok(())
}
