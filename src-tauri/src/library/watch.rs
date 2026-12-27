//! Watch history: where each file was stopped, what has been watched, what plays next, and
//! the "continue watching" list.

use std::collections::HashMap;
use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use super::db::{image_path, now};
use super::filler::{self, Filler};
use super::rounds;

/// A file counts as watched once this much of it has been played (the rest is usually credits).
pub(crate) const WATCHED_AT: f64 = 0.9;
/// Stopping earlier than this isn't worth resuming from.
pub const MIN_RESUME_SECONDS: f64 = 30.0;
const CONTINUE_LIMIT: usize = 20;

pub const SCHEMA_V5: &str = "
CREATE TABLE IF NOT EXISTS watch (
    file_id    INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    position   REAL NOT NULL DEFAULT 0,
    duration   REAL NOT NULL DEFAULT 0,
    watched    INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS watch_updated ON watch (updated_at);
";

/// Shows removed from "continue watching" by hand; they come back once something of theirs
/// is watched after `hidden_at`.
pub const SCHEMA_V6: &str = "
CREATE TABLE IF NOT EXISTS continue_hidden (
    title_id  INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    hidden_at INTEGER NOT NULL
);
";

/// Time spent watching, per file and hour, for the watch-time page. Filled in as videos play;
/// what was watched before it existed is estimated once from the watch history (a finished file
/// counts in full, a started one up to where it was stopped, at the time it was last played).
pub const SCHEMA_V9: &str = "
CREATE TABLE IF NOT EXISTS watch_log (
    file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    hour    INTEGER NOT NULL,
    seconds REAL NOT NULL,
    PRIMARY KEY (file_id, hour)
);
INSERT OR IGNORE INTO watch_log (file_id, hour, seconds)
    SELECT file_id, updated_at / 3600, CASE WHEN watched = 1 THEN duration ELSE position END
    FROM watch WHERE duration > 0 AND (watched = 1 OR position > 0);
";

/// Each time a file was watched: one row per time the player opened it (`session`), or, for what was
/// watched before this existed, worked out once from `watch_log` (`approx`: only the hour is known).
pub const SCHEMA_V14: &str = "
CREATE TABLE IF NOT EXISTS viewings (
    file_id    INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    session    INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER NOT NULL,
    seconds    REAL NOT NULL DEFAULT 0,
    position   REAL NOT NULL DEFAULT 0,
    duration   REAL NOT NULL DEFAULT 0,
    finished   INTEGER NOT NULL DEFAULT 0,
    approx     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (file_id, session)
);
";

/// A viewing only counts after this much watching (a minute or two to check the quality isn't
/// watching it), or most of a short file.
const VIEWING_SECONDS: f64 = 300.0;

/// What was watched before viewings were kept, from the hours in `watch_log`: hours one after
/// another make one viewing. Most of the file (or all of it) watched is a viewing to the end; the
/// last one of a file stopped part-way stopped where the file is stopped now.
pub fn fill_viewings(conn: &Connection) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare(
        "SELECT l.file_id, l.hour, l.seconds, COALESCE(w.duration, 0), COALESCE(w.position, 0), COALESCE(w.watched, 0)
         FROM watch_log l LEFT JOIN watch w ON w.file_id = l.file_id ORDER BY l.file_id, l.hour",
    )?;
    let rows: Vec<(i64, i64, f64, f64, f64, bool)> =
        stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))?.collect::<rusqlite::Result<_>>()?;
    // (file, first hour, last hour, seconds, duration, position now, watched now)
    let mut groups: Vec<(i64, i64, i64, f64, f64, f64, bool)> = Vec::new();
    for (file, hour, seconds, duration, position, watched) in rows {
        match groups.last_mut() {
            Some(g) if g.0 == file && hour - g.2 <= 1 => {
                g.2 = hour;
                g.3 += seconds;
            }
            _ => groups.push((file, hour, hour, seconds, duration, position, watched)),
        }
    }
    let tx = conn.unchecked_transaction()?;
    for (i, &(file, first, last, seconds, duration, position_now, watched_now)) in groups.iter().enumerate() {
        let latest = groups.get(i + 1).is_none_or(|g| g.0 != file);
        let finished = duration > 0.0 && seconds >= duration * 0.85 || latest && watched_now && seconds >= duration * 0.5;
        let position = if latest && !finished && !watched_now { position_now } else { 0.0 };
        tx.execute(
            "INSERT OR IGNORE INTO viewings (file_id, session, started_at, ended_at, seconds, position, duration, finished, approx)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1)",
            params![file, -first, first * 3600, (last + 1) * 3600, seconds, position, duration, finished],
        )?;
    }
    tx.commit()
}

/// Whether a file (`f`) was ever watched, in whichever round, also when it was marked as unwatched later
/// after it was watched to the end.
pub const SEEN: &str = "(EXISTS (SELECT 1 FROM watch sw WHERE sw.file_id = f.id AND sw.watched = 1)
    OR EXISTS (SELECT 1 FROM viewings sv WHERE sv.file_id = f.id AND sv.finished = 1))";

/// Playback moving further than this many times the time that passed (plus a little) between two
/// saves was a jump, not watching, and isn't counted.
const MAX_SPEED: f64 = 4.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub position: f64,
    pub duration: f64,
    pub watched: bool,
    pub updated_at: i64,
}

impl Progress {
    /// Where to pick up again, if anywhere.
    pub fn resume_at(&self) -> Option<f64> {
        let unfinished = self.duration <= 0.0 || self.position < self.duration * WATCHED_AT;
        (self.position >= MIN_RESUME_SECONDS && unfinished).then_some(self.position)
    }
}

/// Everything the player needs to play one file.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayItem {
    pub file_id: i64,
    pub title_id: i64,
    pub title_name: String,
    pub path: String,
    pub role: String,
    pub season_number: Option<i32>,
    pub episode: Option<f64>,
    pub episode_end: Option<f64>,
    /// Episode or movie name.
    pub name: Option<String>,
    /// Episode still, else the show's wide artwork, else its cover.
    pub image: Option<String>,
    /// `image` is from the episode itself; and what the show has instead.
    pub still: bool,
    pub art: Option<String>,
    /// Watched before, ever.
    pub seen: bool,
    pub resume: Option<f64>,
    pub duration: Option<f64>,
    /// Filler, or partly.
    pub filler: Option<Filler>,
    /// As what plays next: how many episodes of filler were passed over to get here.
    pub passed: i64,
    /// The first episode of its season (which often has a new opening).
    pub season_start: bool,
    /// How far it was watched before.
    pub before: Option<Progress>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContinueItem {
    #[serde(flatten)]
    pub item: PlayItem,
    /// "resume" = stopped part-way, "next" = the episode after the last one finished.
    pub reason: &'static str,
    pub updated_at: i64,
}

pub fn progress(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<Progress>> {
    conn.query_row(
        "SELECT position, duration, watched, updated_at FROM watch WHERE file_id = ?1",
        [file_id],
        |r| Ok(Progress { position: r.get(0)?, duration: r.get(1)?, watched: r.get(2)?, updated_at: r.get(3)? }),
    )
    .optional()
}

/// How it stands in the round being watched (see rounds.rs).
fn progress_now(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<Progress>> {
    conn.query_row(
        "SELECT position, duration, watched, updated_at FROM now_watch WHERE file_id = ?1",
        [file_id],
        |r| Ok(Progress { position: r.get(0)?, duration: r.get(1)?, watched: r.get(2)?, updated_at: r.get(3)? }),
    )
    .optional()
}

/// Progress of every file of a title, in the round being watched.
pub fn progress_for_title(conn: &Connection, title_id: i64) -> rusqlite::Result<HashMap<i64, Progress>> {
    let mut stmt = conn.prepare(
        "SELECT w.file_id, w.position, w.duration, w.watched, w.updated_at
         FROM now_watch w JOIN files f ON f.id = w.file_id WHERE f.title_id = ?1",
    )?;
    let rows = stmt.query_map([title_id], |r| {
        Ok((r.get(0)?, Progress { position: r.get(1)?, duration: r.get(2)?, watched: r.get(3)?, updated_at: r.get(4)? }))
    })?;
    rows.collect()
}

/// Records how far a file has been played. Returns true when it just became watched (in this round).
/// `session`: the player's opening of the file this is part of, for its viewings (none when it
/// wasn't played: "play from the beginning" sets it back first).
pub fn save_progress(conn: &Connection, file_id: i64, position: f64, duration: f64, session: Option<i64>) -> rusqlite::Result<bool> {
    let before = progress(conn, file_id)?;
    let was_watched = progress_now(conn, file_id)?.is_some_and(|p| p.watched);
    let finished = duration > 0.0 && position >= duration * WATCHED_AT;
    let time = now();
    conn.execute(
        "INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (file_id) DO UPDATE SET position = ?2, duration = ?3, watched = watched OR ?4, updated_at = ?5",
        params![file_id, position.max(0.0), duration.max(0.0), finished, time],
    )?;

    // Time watched since the last save (the player saves every few seconds).
    let watched = match &before {
        Some(p) => {
            let moved = position - p.position;
            let passed = (time - p.updated_at).max(0) as f64;
            if moved > 0.0 && moved <= passed * MAX_SPEED + 10.0 { moved } else { 0.0 }
        }
        None if position <= 15.0 => position.max(0.0),
        None => 0.0,
    };
    if watched > 0.0 {
        conn.execute(
            "INSERT INTO watch_log (file_id, hour, seconds) VALUES (?1, ?2, ?3)
             ON CONFLICT (file_id, hour) DO UPDATE SET seconds = seconds + ?3",
            params![file_id, time / 3600, watched],
        )?;
    }
    if let Some(session) = session {
        conn.execute(
            "INSERT INTO viewings (file_id, session, started_at, ended_at, seconds, position, duration, finished)
             VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT (file_id, session) DO UPDATE SET ended_at = ?3, seconds = seconds + ?4, position = ?5,
                 duration = ?6, finished = finished OR ?7",
            params![file_id, session, time, watched, position.max(0.0), duration.max(0.0), finished],
        )?;
    }
    Ok(finished && !was_watched)
}

/// Everything the watch-time page adds up (it groups by day, month... in local time itself).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchStats {
    /// (title id, hour since 1970, seconds watched in that hour)
    pub time: Vec<(i64, i64, f64)>,
    /// (title id, "episode" or "movie", when it was finished): finished by watching, not marked by hand.
    pub finished: Vec<(i64, String, i64)>,
}

/// How much and when one file was watched.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileWatch {
    /// Seconds spent watching it.
    pub seconds: f64,
    /// The hours (as seconds since 1970) it was first and last watched in.
    pub first: Option<i64>,
    pub last: Option<i64>,
    /// Each time it was watched (for a few minutes at least), latest first.
    pub viewings: Vec<Viewing>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Viewing {
    pub started_at: i64,
    pub seconds: f64,
    /// Where it was stopped (0 = not known).
    pub position: f64,
    pub finished: bool,
    /// From before viewings were kept: only the hour is known.
    pub approx: bool,
}

pub fn viewings(conn: &Connection, file_id: i64) -> rusqlite::Result<Vec<Viewing>> {
    let mut stmt = conn.prepare(
        "SELECT started_at, seconds, position, finished, approx FROM viewings
         WHERE file_id = ?1 AND seconds >= MIN(?2, CASE WHEN duration > 0 THEN duration * 0.8 ELSE ?2 END)
         ORDER BY started_at DESC",
    )?;
    let rows = stmt.query_map(params![file_id, VIEWING_SECONDS], |r| {
        Ok(Viewing { started_at: r.get(0)?, seconds: r.get(1)?, position: r.get(2)?, finished: r.get(3)?, approx: r.get(4)? })
    })?;
    rows.collect()
}

pub fn file_watch(conn: &Connection, file_id: i64) -> rusqlite::Result<FileWatch> {
    conn.query_row(
        "SELECT COALESCE(SUM(seconds), 0), MIN(hour) * 3600, MAX(hour) * 3600 FROM watch_log WHERE file_id = ?1",
        [file_id],
        |r| Ok(FileWatch { seconds: r.get(0)?, first: r.get(1)?, last: r.get(2)?, viewings: Vec::new() }),
    )
    .and_then(|w| Ok(FileWatch { viewings: viewings(conn, file_id)?, ..w }))
}

pub fn stats(conn: &Connection) -> rusqlite::Result<WatchStats> {
    let mut stmt = conn.prepare(
        "SELECT f.title_id, l.hour, SUM(l.seconds) FROM watch_log l JOIN files f ON f.id = l.file_id
         GROUP BY f.title_id, l.hour",
    )?;
    let time = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<rusqlite::Result<_>>()?;
    let mut stmt = conn.prepare(
        "SELECT f.title_id, f.role, w.updated_at, f.id, f.title_id IN (SELECT title_id FROM rounds)
         FROM watch w JOIN files f ON f.id = w.file_id
         WHERE w.watched = 1 AND w.duration > 0 AND f.role IN ('episode', 'movie')",
    )?;
    let rows: Vec<(i64, String, i64, i64, bool)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?
        .collect::<rusqlite::Result<_>>()?;
    let mut finished = Vec::with_capacity(rows.len());
    for (title, role, last, file, again) in rows {
        if again {
            // Watched again: the first time still counts, when it was.
            finished.extend(rounds::finishes(conn, file, title, last)?.into_iter().map(|at| (title, role.clone(), at)));
        } else {
            finished.push((title, role, last));
        }
    }
    Ok(WatchStats { time, finished })
}

/// A season (or a whole show) finished by watching its last unwatched episode.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Finished {
    pub title_id: i64,
    pub title_name: String,
    /// "Season 2", "Specials", an arc's name...
    pub season: String,
    /// Every episode of the show is watched now.
    pub show_done: bool,
}

/// After `file_id` became watched: did that complete its season (and maybe the show)?
pub fn finished_season(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<Finished>> {
    let row = conn
        .query_row(
            "SELECT f.title_id, t.name, f.season_id, s.label FROM files f
             JOIN titles t ON t.id = f.title_id JOIN seasons s ON s.id = f.season_id
             WHERE f.id = ?1 AND f.role = 'episode'",
            [file_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, String>(3)?)),
        )
        .optional()?;
    let Some((title_id, title_name, season_id, season)) = row else { return Ok(None) };
    let unwatched = |filter: &str, id: i64| -> rusqlite::Result<i64> {
        conn.query_row(
            &format!(
                "SELECT COUNT(*) FROM files f LEFT JOIN now_watch w ON w.file_id = f.id
                 WHERE {filter} = ?1 AND f.present = 1 AND f.role = 'episode' AND COALESCE(w.watched, 0) = 0
                   AND f.id NOT IN (SELECT file_id FROM filler_skipped)"
            ),
            [id],
            |r| r.get(0),
        )
    };
    if unwatched("f.season_id", season_id)? > 0 {
        return Ok(None);
    }
    let show_done = unwatched("f.title_id", title_id)? == 0;
    Ok(Some(Finished { title_id, title_name, season, show_done }))
}

/// Marks files as watched or not (by hand). Either way they start from the beginning next time. In a show
/// that's being watched again, "not watched" is only about this round: they were watched before.
pub fn set_watched(conn: &mut Connection, file_ids: &[i64], watched: bool) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare(
            "INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES (?1, 0, 0, ?2, ?3)
             ON CONFLICT (file_id) DO UPDATE SET position = 0, updated_at = ?3,
                 watched = ?2 OR watched AND EXISTS (SELECT 1 FROM files f JOIN rounds r ON r.title_id = f.title_id WHERE f.id = ?1)",
        )?;
        let mut mark = tx.prepare("INSERT OR REPLACE INTO marks (file_id, watched, at) VALUES (?1, ?2, ?3)")?;
        let time = now();
        for id in file_ids {
            stmt.execute(params![id, watched, time])?;
            mark.execute(params![id, watched, time])?;
        }
    }
    tx.commit()
}

pub fn hide_from_continue(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO continue_hidden (title_id, hidden_at) VALUES (?1, ?2)",
        params![title_id, now()],
    )?;
    Ok(())
}

/// Marks every episode and movie of a title as watched or not (filler that's skipped isn't marked
/// as watched: it wasn't).
pub fn set_title_watched(conn: &mut Connection, title_id: i64, watched: bool) -> rusqlite::Result<()> {
    let ids: Vec<i64> = {
        let mut stmt =
            conn.prepare(
                "SELECT id FROM files WHERE title_id = ?1 AND present = 1 AND role IN ('episode', 'movie')
                    AND (?2 = 0 OR id NOT IN (SELECT file_id FROM filler_skipped))",
            )?;
        let ids = stmt.query_map(params![title_id, watched], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids
    };
    set_watched(conn, &ids, watched)
}

/// Number of watched files (episodes and movies) per title, in the round being watched.
pub fn watched_counts(conn: &Connection) -> rusqlite::Result<HashMap<i64, i64>> {
    let mut stmt = conn.prepare(
        "SELECT f.title_id, COUNT(*) FROM now_watch w JOIN files f ON f.id = w.file_id
         WHERE w.watched = 1 AND f.present = 1 AND f.role IN ('episode', 'movie') GROUP BY f.title_id",
    )?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
    rows.collect()
}

pub fn play_item(conn: &Connection, images: &Path, file_id: i64) -> rusqlite::Result<Option<PlayItem>> {
    let item = conn
        .query_row(
            &format!("SELECT f.id, f.title_id, t.name, f.path, f.role, s.number, f.episode, f.episode_end,
                    COALESCE(f.name, fm.name), fm.thumb,
                    (SELECT COALESCE(hand, kind) FROM filler WHERE file_id = f.id),
                    NOT EXISTS (SELECT 1 FROM files e WHERE e.title_id = f.title_id AND e.season_id IS f.season_id AND e.role = f.role
                                AND e.present = 1 AND e.sort < f.sort),
                    COALESCE(tm.banner, tm.cover), {SEEN}
             FROM files f JOIN titles t ON t.id = f.title_id
             LEFT JOIN seasons s ON s.id = f.season_id
             LEFT JOIN file_meta fm ON fm.file_id = f.id
             LEFT JOIN title_meta tm ON tm.title_id = f.title_id
             WHERE f.id = ?1"),
            [file_id],
            |r| {
                let (still, art) = (image_path(images, r.get(9)?), image_path(images, r.get(12)?));
                Ok(PlayItem {
                    file_id: r.get(0)?,
                    title_id: r.get(1)?,
                    title_name: r.get(2)?,
                    path: r.get(3)?,
                    role: r.get(4)?,
                    season_number: r.get(5)?,
                    episode: r.get(6)?,
                    episode_end: r.get(7)?,
                    name: r.get(8)?,
                    still: still.is_some(),
                    image: still.or_else(|| art.clone()),
                    art,
                    seen: r.get(13)?,
                    resume: None,
                    duration: None,
                    filler: r.get::<_, Option<String>>(10)?.as_deref().and_then(Filler::parse),
                    passed: 0,
                    season_start: r.get(11)?,
                    before: None,
                })
            },
        )
        .optional()?;
    let Some(mut item) = item else { return Ok(None) };
    if let Some(p) = progress(conn, file_id)? {
        item.duration = (p.duration > 0.0).then_some(p.duration);
        item.before = Some(p);
    }
    item.resume = progress_now(conn, file_id)?.and_then(|p| p.resume_at());
    Ok(Some(item))
}

// ---------------------------------------------------------------------------------------------
// What plays next. The Play button, "continue watching" and the player all ask here, so they agree.

/// An episode (or movie) in its place in the show.
#[derive(Debug, Clone)]
struct Place {
    file: i64,
    special: bool,
    progress: Option<Progress>,
    filler: bool,
}

impl Place {
    fn watched(&self) -> bool {
        self.progress.as_ref().is_some_and(|p| p.watched)
    }
}

/// Why a file is up next.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    /// Stopped part-way.
    Resume,
    /// The one after the last one finished (or only just opened).
    Next,
    /// Not started yet, or all watched: from the beginning.
    Start,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpNext {
    pub file_id: i64,
    pub mode: Why,
}

/// A show's episodes in viewing order, specials last (and a movie's file), and whether its filler
/// is skipped.
fn viewing_order(conn: &Connection, title_id: i64) -> rusqlite::Result<(Vec<Place>, bool)> {
    let mut stmt = conn.prepare(
        "SELECT f.id, COALESCE(s.number = 0, 0), f.role = 'movie', t.is_movie,
                w.position, w.duration, w.watched, w.updated_at, COALESCE(m.hand, m.kind) = 'filler'
         FROM files f JOIN titles t ON t.id = f.title_id LEFT JOIN seasons s ON s.id = f.season_id
         LEFT JOIN now_watch w ON w.file_id = f.id LEFT JOIN filler m ON m.file_id = f.id
         WHERE f.title_id = ?1 AND f.present = 1 AND f.role IN ('episode', 'movie')
         ORDER BY COALESCE(s.number = 0, 0), f.role = 'movie', s.sort, f.sort",
    )?;
    let rows: Vec<(Place, bool, bool)> = stmt
        .query_map([title_id], |r| {
            let progress = match r.get::<_, Option<i64>>(7)? {
                Some(updated_at) => Some(Progress { position: r.get(4)?, duration: r.get(5)?, watched: r.get(6)?, updated_at }),
                None => None,
            };
            let filler = r.get::<_, Option<bool>>(8)?.unwrap_or(false);
            Ok((Place { file: r.get(0)?, special: r.get(1)?, progress, filler }, r.get(2)?, r.get(3)?))
        })?
        .collect::<rusqlite::Result<_>>()?;
    // A movie file kept in a show's own folder isn't one of its episodes.
    let has_episodes = rows.iter().any(|(p, movie, _)| !movie && !p.special);
    let order = rows.into_iter().filter(|(_, movie, movie_title)| !movie || *movie_title || !has_episodes).map(|(p, ..)| p).collect();
    Ok((order, filler::choice(conn, title_id)?.as_deref() == Some("skip")))
}

/// What to play after `from`, among `rest`: with filler skipped, the next part of the story, unless
/// it's the filler itself that's being watched.
fn following<'a>(from: &Place, rest: &'a [Place], skip: bool, unwatched: bool) -> Option<&'a Place> {
    rest.iter().find(|p| !(unwatched && p.watched()) && !(skip && p.filler && !from.filler))
}

/// Among episodes that belong together (the regular ones, or the specials).
fn next_among(order: &[Place], skip: bool) -> Option<UpNext> {
    let latest = order
        .iter()
        .enumerate()
        .filter_map(|(i, p)| p.progress.as_ref().map(|w| (i, p, w)))
        .max_by_key(|(i, _, w)| (w.updated_at, *i));
    if let Some((i, place, progress)) = latest {
        if progress.resume_at().is_some() {
            return Some(UpNext { file_id: place.file, mode: Why::Resume });
        }
        if !progress.watched {
            // Opened but left within the first moments: it's still the one up next.
            return Some(UpNext { file_id: place.file, mode: Why::Next });
        }
        if let Some(next) = following(place, &order[i + 1..], skip, true) {
            return Some(UpNext { file_id: next.file, mode: Why::Next });
        }
    }
    let first = order.iter().find(|p| !(skip && p.filler)).or(order.first())?;
    Some(UpNext { file_id: first.file, mode: Why::Start })
}

fn up_next_in(order: &[Place], skip: bool) -> Option<UpNext> {
    let split = order.iter().position(|p| p.special).unwrap_or(order.len());
    let (regular, specials) = order.split_at(split);
    let latest = |places: &[Place]| places.iter().filter_map(|p| p.progress.as_ref().map(|w| w.updated_at)).max();
    if regular.is_empty() {
        return next_among(specials, skip);
    }
    if latest(specials) > latest(regular) {
        // A special is what was watched last: on with it if it isn't finished; then back to the
        // story where that was left, or else the next special.
        let special = next_among(specials, skip);
        let story = latest(regular).and_then(|_| next_among(regular, skip)).filter(|n| n.mode != Why::Start);
        let unfinished = specials.iter().max_by_key(|p| p.progress.as_ref().map(|w| w.updated_at)).is_some_and(|p| {
            p.progress.as_ref().is_some_and(|w| !w.watched || w.resume_at().is_some())
        });
        if unfinished {
            return special;
        }
        if let Some(next) = story.or(special.filter(|n| n.mode != Why::Start)) {
            return Some(next);
        }
    }
    next_among(regular, skip)
}

/// What a show's (or movie's) Play button starts.
pub fn up_next(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<UpNext>> {
    let (order, skip) = viewing_order(conn, title_id)?;
    Ok(up_next_in(&order, skip))
}

/// The episode that plays by itself after this one: the next in the show's order, staying among the
/// regular episodes (or among the specials, when watching those).
/// With how much filler was passed over on the way.
pub fn next_file(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<(i64, i64)>> {
    let title: Option<i64> = conn
        .query_row("SELECT title_id FROM files WHERE id = ?1 AND role = 'episode'", [file_id], |r| r.get(0))
        .optional()?;
    let Some(title_id) = title else { return Ok(None) };
    let (order, skip) = viewing_order(conn, title_id)?;
    let Some(at) = order.iter().position(|p| p.file == file_id) else { return Ok(None) };
    let same_kind: Vec<Place> = order[at + 1..].iter().filter(|p| p.special == order[at].special).cloned().collect();
    Ok(following(&order[at], &same_kind, skip, false).map(|next| {
        (next.file, same_kind.iter().take_while(|p| p.file != next.file).count() as i64)
    }))
}

/// A stretch of filler that's just ahead, in a show where nothing was decided about it yet.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FillerAhead {
    /// Its first and last episode, how many there are, and the next part of the story.
    pub first: PlayItem,
    pub last: PlayItem,
    pub count: i64,
    pub then: PlayItem,
}

/// The filler starting at `file_id` (the one up next): None if it isn't filler, was decided about, is
/// already being watched, or nothing comes after it.
pub fn filler_ahead(conn: &Connection, images: &Path, file_id: i64) -> rusqlite::Result<Option<FillerAhead>> {
    let title: Option<i64> = conn.query_row("SELECT title_id FROM files WHERE id = ?1", [file_id], |r| r.get(0)).optional()?;
    let Some(title_id) = title else { return Ok(None) };
    if filler::choice(conn, title_id)?.is_some() {
        return Ok(None);
    }
    let (order, _) = viewing_order(conn, title_id)?;
    let Some(at) = order.iter().position(|p| p.file == file_id) else { return Ok(None) };
    let started = order[at].progress.as_ref().is_some_and(|p| p.watched || p.resume_at().is_some());
    let inside = at > 0 && order[at - 1].filler && order[at - 1].watched();
    if !order[at].filler || started || inside {
        return Ok(None);
    }
    let count = order[at..].iter().take_while(|p| p.filler && p.special == order[at].special).count();
    let Some(then) = order.get(at + count).filter(|p| p.special == order[at].special) else { return Ok(None) };
    let item = |file: i64| play_item(conn, images, file);
    let (Some(first), Some(last), Some(then)) = (item(file_id)?, item(order[at + count - 1].file)?, item(then.file)?) else {
        return Ok(None);
    };
    Ok(Some(FillerAhead { first, last, count: count as i64, then }))
}

/// One entry per show: the episode or movie stopped part-way, or else the next unwatched
/// episode after the last one finished (or the one only just started). Most recent first.
pub fn continue_watching(conn: &Connection, images: &Path) -> rusqlite::Result<Vec<ContinueItem>> {
    // The latest activity of each title (on files that are still there).
    let mut stmt = conn.prepare(
        "SELECT f.title_id, MAX(w.updated_at) FROM now_watch w
         JOIN files f ON f.id = w.file_id JOIN titles t ON t.id = f.title_id
         WHERE f.present = 1 AND t.present = 1 AND f.role IN ('episode', 'movie')
         GROUP BY f.title_id ORDER BY MAX(w.updated_at) DESC, MAX(w.file_id) DESC",
    )?;
    let rows: Vec<(i64, i64)> = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;

    let hidden: HashMap<i64, i64> = {
        let mut stmt = conn.prepare("SELECT title_id, hidden_at FROM continue_hidden")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
        rows
    };

    let mut out = Vec::new();
    for (title_id, updated_at) in rows {
        if hidden.get(&title_id).is_some_and(|at| *at >= updated_at) {
            continue;
        }
        let reason = match up_next(conn, title_id)? {
            Some(UpNext { mode: Why::Resume, file_id }) => Some((file_id, "resume")),
            Some(UpNext { mode: Why::Next, file_id }) => Some((file_id, "next")),
            // All watched.
            _ => None,
        };
        let Some((file_id, reason)) = reason else { continue };
        if let Some(item) = play_item(conn, images, file_id)? {
            out.push(ContinueItem { item, reason, updated_at });
            if out.len() >= CONTINUE_LIMIT {
                break;
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::db;

    fn setup() -> Connection {
        let conn = db::open(Path::new(":memory:")).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'X:', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'show', 0, 'Show', 'X:\\Show', 0);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (10, 1, 's0', 0, 'Specials', 0);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (11, 1, 's1', 1, 'Season 1', 1);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (12, 1, 's2', 2, 'Season 2', 2);
             INSERT INTO files (id, library_id, title_id, season_id, path, size, mtime, role, episode, sort, added_at) VALUES
               (100, 1, 1, 10, 'sp1', 0, 0, 'episode', 1, 0, 0),
               (101, 1, 1, 11, 'e1', 0, 0, 'episode', 1, 1, 0),
               (102, 1, 1, 11, 'e2', 0, 0, 'episode', 2, 2, 0),
               (103, 1, 1, 12, 'e3', 0, 0, 'episode', 1, 3, 0);",
        )
        .unwrap();
        conn
    }

    #[test]
    fn next_episode_stays_among_regular_episodes() {
        let conn = setup();
        assert_eq!(next_file(&conn, 101).unwrap(), Some((102, 0)));
        assert_eq!(next_file(&conn, 102).unwrap(), Some((103, 0)));
        assert_eq!(next_file(&conn, 103).unwrap(), None);
        assert_eq!(next_file(&conn, 100).unwrap(), None);
    }

    /// An episode as the rule sees it: watched / stopped at (seconds) / when.
    fn place(file: i64, progress: Option<(bool, f64, i64)>) -> Place {
        Place {
            file,
            special: false,
            filler: false,
            progress: progress.map(|(watched, position, updated_at)| Progress { watched, position, duration: 1400.0, updated_at }),
        }
    }
    fn filler_place(file: i64, progress: Option<(bool, f64, i64)>) -> Place {
        Place { filler: true, ..place(file, progress) }
    }
    fn special(file: i64, progress: Option<(bool, f64, i64)>) -> Place {
        Place { special: true, ..place(file, progress) }
    }
    const DONE: f64 = 1400.0;

    fn next(order: &[Place], skip: bool) -> Option<(i64, Why)> {
        up_next_in(order, skip).map(|n| (n.file_id, n.mode))
    }

    #[test]
    fn what_plays_next() {
        let unseen = |n| place(n, None);
        let seen = |n, at| place(n, Some((true, DONE, at)));
        assert_eq!(next(&[], false), None);
        assert_eq!(next(&[unseen(1), unseen(2)], false), Some((1, Why::Start)));
        // Stopped part-way: there again.
        assert_eq!(next(&[seen(1, 1), place(2, Some((false, 300.0, 2))), unseen(3)], false), Some((2, Why::Resume)));
        // Finished: the next one not watched yet.
        assert_eq!(next(&[seen(1, 1), seen(2, 2), unseen(3)], false), Some((3, Why::Next)));
        // The most recent episode counts, not the furthest: back to 1 after 3, on with 4.
        assert_eq!(next(&[seen(1, 5), seen(2, 1), seen(3, 2), unseen(4)], false), Some((4, Why::Next)));
        // Opened and left within moments: still that one.
        assert_eq!(next(&[seen(1, 1), place(2, Some((false, 5.0, 2))), unseen(3)], false), Some((2, Why::Next)));
        // All watched: from the beginning.
        assert_eq!(next(&[seen(1, 1), seen(2, 2)], false), Some((1, Why::Start)));
    }

    #[test]
    fn specials_and_the_story() {
        let seen = |n, at| place(n, Some((true, DONE, at)));
        // Not started: the story, not the specials.
        assert_eq!(next(&[place(1, None), special(9, None)], false), Some((1, Why::Start)));
        // A special stopped part-way is picked up; once it's finished, back to the story.
        assert_eq!(next(&[seen(1, 1), place(2, None), special(9, Some((false, 300.0, 2)))], false), Some((9, Why::Resume)));
        assert_eq!(next(&[seen(1, 1), place(2, None), special(8, Some((true, DONE, 2))), special(9, None)], false), Some((2, Why::Next)));
        // The story is finished, or was never started: the next special.
        assert_eq!(next(&[seen(1, 1), special(8, Some((true, DONE, 2))), special(9, None)], false), Some((9, Why::Next)));
        assert_eq!(next(&[place(1, None), special(8, Some((true, DONE, 2))), special(9, None)], false), Some((9, Why::Next)));
        // Nothing but specials.
        assert_eq!(next(&[special(8, None), special(9, None)], false), Some((8, Why::Start)));
    }

    #[test]
    fn filler_is_passed_over_when_asked_to() {
        let order = [place(56, Some((true, DONE, 1))), filler_place(57, None), filler_place(58, None), place(59, None)];
        assert_eq!(next(&order, false), Some((57, Why::Next)));
        assert_eq!(next(&order, true), Some((59, Why::Next)));
        // Started on the filler anyway: on with it, not out of the middle of it.
        let inside = [place(56, Some((true, DONE, 1))), filler_place(57, Some((true, DONE, 2))), filler_place(58, None), place(59, None)];
        assert_eq!(next(&inside, true), Some((58, Why::Next)));
        // Nothing but filler left: done, so from the beginning, which isn't filler either.
        let done = [filler_place(1, None), place(2, Some((true, DONE, 1))), filler_place(3, None)];
        assert_eq!(next(&done, true), Some((2, Why::Start)));
    }

    #[test]
    fn filler_everywhere_it_counts() {
        let mut conn = setup();
        let images = Path::new("img");
        filler::set_by_hand(&conn, &[102], Some("filler")).unwrap();
        save_progress(&conn, 101, 1400.0, 1400.0, None).unwrap();

        // Asked about where it starts.
        let ahead = filler_ahead(&conn, images, 102).unwrap().unwrap();
        assert_eq!((ahead.count, ahead.first.file_id, ahead.last.file_id, ahead.then.file_id), (1, 102, 102, 103));
        assert!(filler_ahead(&conn, images, 103).unwrap().is_none());
        assert_eq!(next_file(&conn, 101).unwrap(), Some((102, 0)));
        // Not skipped: season 1 isn't finished yet.
        assert!(finished_season(&conn, 101).unwrap().is_none());

        filler::set_choice(&conn, 1, Some("skip")).unwrap();
        assert!(filler_ahead(&conn, images, 102).unwrap().is_none());
        assert_eq!(next_file(&conn, 101).unwrap(), Some((103, 1)));
        assert_eq!(continue_watching(&conn, images).unwrap()[0].item.file_id, 103);
        assert_eq!(up_next(&conn, 1).unwrap().unwrap().file_id, 103);
        assert!(finished_season(&conn, 101).unwrap().is_some());
        let title = &db::titles(&conn, images).unwrap()[0];
        assert_eq!((title.watched, title.skipped, title.episodes), (1, 1, 4));

        // "Mark all as watched" doesn't claim the skipped one was watched.
        set_title_watched(&mut conn, 1, true).unwrap();
        assert!(progress(&conn, 102).unwrap().is_none());
        // Back to the list, which knows nothing about this show.
        filler::set_by_hand(&conn, &[102], None).unwrap();
        assert_eq!(db::titles(&conn, images).unwrap()[0].skipped, 0);
    }

    #[test]
    fn continue_watching_resumes_or_moves_on() {
        let mut conn = setup();
        let images = Path::new("img");
        assert!(continue_watching(&conn, images).unwrap().is_empty());

        // Stopped part-way: resume there.
        assert!(!save_progress(&conn, 101, 300.0, 1400.0, None).unwrap());
        let list = continue_watching(&conn, images).unwrap();
        assert_eq!((list[0].item.file_id, list[0].reason, list[0].item.resume), (101, "resume", Some(300.0)));

        // Finished: the next episode is up.
        assert!(save_progress(&conn, 101, 1350.0, 1400.0, None).unwrap());
        let list = continue_watching(&conn, images).unwrap();
        assert_eq!((list[0].item.file_id, list[0].reason), (102, "next"));

        // Only just started the next one: still offered as up next.
        save_progress(&conn, 102, 5.0, 1400.0, None).unwrap();
        let list = continue_watching(&conn, images).unwrap();
        assert_eq!((list[0].item.file_id, list[0].reason, list[0].item.resume), (102, "next", None));

        // Next one already watched by hand: skip past it.
        set_watched(&mut conn, &[102], true).unwrap();
        conn.execute("UPDATE watch SET updated_at = 0 WHERE file_id = 102", []).unwrap();
        assert_eq!(continue_watching(&conn, images).unwrap()[0].item.file_id, 103);

        // Removed by hand: gone until something of it is watched again.
        hide_from_continue(&conn, 1).unwrap();
        assert!(continue_watching(&conn, images).unwrap().is_empty());
        conn.execute("UPDATE continue_hidden SET hidden_at = hidden_at - 10", []).unwrap();
        assert_eq!(continue_watching(&conn, images).unwrap()[0].item.file_id, 103);

        // Everything watched: the show drops off the list.
        set_watched(&mut conn, &[103], true).unwrap();
        assert!(continue_watching(&conn, images).unwrap().is_empty());
    }

    #[test]
    fn watch_time_counts_playing_but_not_jumps() {
        let conn = setup();
        let logged = || -> f64 { conn.query_row("SELECT COALESCE(SUM(seconds), 0) FROM watch_log", [], |r| r.get(0)).unwrap() };
        save_progress(&conn, 101, 5.0, 1400.0, None).unwrap();
        assert_eq!(logged(), 5.0);
        // Five seconds later, five seconds further.
        conn.execute("UPDATE watch SET updated_at = updated_at - 5", []).unwrap();
        save_progress(&conn, 101, 10.0, 1400.0, None).unwrap();
        assert_eq!(logged(), 10.0);
        // A jump of ten minutes in five seconds isn't watching.
        conn.execute("UPDATE watch SET updated_at = updated_at - 5", []).unwrap();
        save_progress(&conn, 101, 610.0, 1400.0, None).unwrap();
        assert_eq!(logged(), 10.0);
        // Going back neither.
        save_progress(&conn, 101, 0.0, 1400.0, None).unwrap();
        assert_eq!(logged(), 10.0);
        let s = stats(&conn).unwrap();
        assert_eq!(s.time.len(), 1);
    }

    #[test]
    fn finishing_the_last_episode_of_a_season() {
        let conn = setup();
        save_progress(&conn, 101, 1350.0, 1400.0, None).unwrap();
        assert!(finished_season(&conn, 101).unwrap().is_none());
        save_progress(&conn, 102, 1350.0, 1400.0, None).unwrap();
        let done = finished_season(&conn, 102).unwrap().unwrap();
        assert_eq!((done.season.as_str(), done.show_done), ("Season 1", false));
        save_progress(&conn, 100, 1350.0, 1400.0, None).unwrap();
        save_progress(&conn, 103, 1350.0, 1400.0, None).unwrap();
        let done = finished_season(&conn, 103).unwrap().unwrap();
        assert_eq!((done.season.as_str(), done.show_done), ("Season 2", true));
    }

    /// Plays a file in one opening of the player, a minute at a time.
    fn play(conn: &Connection, file: i64, session: i64, from: f64, to: f64) {
        let mut at = from;
        save_progress(conn, file, at, 1400.0, Some(session)).unwrap();
        while at < to {
            conn.execute("UPDATE watch SET updated_at = updated_at - 60", []).unwrap();
            at = (at + 60.0).min(to);
            save_progress(conn, file, at, 1400.0, Some(session)).unwrap();
        }
    }

    #[test]
    fn each_viewing_of_a_few_minutes_counts() {
        let conn = setup();
        // A quick look at the quality: not a viewing.
        play(&conn, 101, 1, 0.0, 120.0);
        assert!(viewings(&conn, 101).unwrap().is_empty());
        // Watched to the end.
        play(&conn, 101, 2, 0.0, 1400.0);
        // Again, stopped at ten minutes.
        play(&conn, 101, 3, 0.0, 600.0);
        let v = viewings(&conn, 101).unwrap();
        assert_eq!(v.len(), 2);
        assert!(v.iter().any(|v| v.finished));
        assert!(v.iter().any(|v| !v.finished && v.position == 600.0));
    }

    #[test]
    fn viewings_from_before() {
        let conn = setup();
        conn.execute_batch(
            "INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES (101, 700, 1400, 1, 0), (102, 500, 1400, 0, 0);
             INSERT INTO watch_log (file_id, hour, seconds) VALUES
               (101, 100, 1000), (101, 101, 400), (101, 200, 1400), (101, 300, 60),
               (102, 400, 500);",
        )
        .unwrap();
        fill_viewings(&conn).unwrap();
        let v = viewings(&conn, 101).unwrap();
        // Two hours in a row are one viewing; a minute isn't one.
        assert_eq!(v.len(), 2);
        assert!(v.iter().all(|v| v.finished && v.approx));
        assert_eq!(v[1].started_at, 100 * 3600);
        let v = viewings(&conn, 102).unwrap();
        assert_eq!((v.len(), v[0].position, v[0].finished), (1, 500.0, false));
    }
}
