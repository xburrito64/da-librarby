//! Watching a show again: each time around has its own progress, and what was watched before stays as it
//! was. Nothing is copied or reset: a round is only the moment it started, and what counts in it is what
//! was watched, or marked by hand, since then (the view `now_watch`). `watch` itself keeps meaning "ever".

use rusqlite::{params, Connection};
use serde::Serialize;

use super::db::now;

/// `marks`: the last time a file was marked (as watched or not) by hand. `now_watch` is `watch` as it
/// stands in the round being watched: everything, for shows without a second one.
pub const SCHEMA_V19: &str = "
CREATE TABLE IF NOT EXISTS rounds (
    title_id   INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    PRIMARY KEY (title_id, started_at)
);
CREATE TABLE IF NOT EXISTS marks (
    file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    watched INTEGER NOT NULL,
    at      INTEGER NOT NULL
);
CREATE VIEW IF NOT EXISTS now_watch AS
    SELECT w.file_id, w.position, w.duration, w.updated_at,
           CASE WHEN r.since IS NULL THEN w.watched
                ELSE COALESCE(m.watched = 1 AND m.at >= r.since, 0)
                     OR EXISTS (SELECT 1 FROM viewings v WHERE v.file_id = w.file_id AND v.finished = 1
                                AND v.started_at >= r.since AND v.ended_at > COALESCE(m.at, 0))
           END AS watched
    FROM watch w JOIN files f ON f.id = w.file_id
    LEFT JOIN (SELECT title_id, MAX(started_at) AS since FROM rounds GROUP BY title_id) r ON r.title_id = f.title_id
    LEFT JOIN marks m ON m.file_id = w.file_id
    WHERE r.since IS NULL OR w.updated_at >= r.since;
";

/// The round being watched, from the second one on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Round {
    /// 2 = the second time around.
    pub number: i64,
    pub started_at: i64,
}

pub fn current(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<Round>> {
    let (rounds, since): (i64, Option<i64>) =
        conn.query_row("SELECT COUNT(*), MAX(started_at) FROM rounds WHERE title_id = ?1", [title_id], |r| Ok((r.get(0)?, r.get(1)?)))?;
    Ok(since.map(|started_at| Round { number: rounds + 1, started_at }))
}

/// Every episode (that isn't skipped filler) is watched, in the round being watched.
fn done(conn: &Connection, title_id: i64) -> rusqlite::Result<bool> {
    conn.query_row(
        "SELECT COUNT(*) > 0 AND SUM(COALESCE(w.watched, 0) = 0) = 0 FROM files f LEFT JOIN now_watch w ON w.file_id = f.id
         WHERE f.title_id = ?1 AND f.present = 1 AND f.role = 'episode' AND f.id NOT IN (SELECT file_id FROM filler_skipped)",
        [title_id],
        |r| Ok(r.get::<_, Option<bool>>(0)?.unwrap_or(false)),
    )
}

/// Starts the next round of a show that's all watched. False (and nothing happens) when it isn't.
pub fn start(conn: &Connection, title_id: i64) -> rusqlite::Result<bool> {
    if !done(conn, title_id)? {
        return Ok(false);
    }
    // After everything written down so far, the last episode's end included.
    let last: i64 = conn.query_row(
        "SELECT COALESCE(MAX(w.updated_at), 0) FROM watch w JOIN files f ON f.id = w.file_id WHERE f.title_id = ?1",
        [title_id],
        |r| r.get(0),
    )?;
    conn.execute("INSERT OR IGNORE INTO rounds (title_id, started_at) VALUES (?1, ?2)", params![title_id, now().max(last + 1)])?;
    Ok(true)
}

/// Leaves a round that was started: the show is as watched as it was. What was watched in it stays in
/// the history.
pub fn stop(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    conn.execute(
        "DELETE FROM rounds WHERE title_id = ?1 AND started_at = (SELECT MAX(started_at) FROM rounds WHERE title_id = ?1)",
        [title_id],
    )?;
    Ok(())
}

/// When a file watched in more than one round was finished: once for each. `last`: when it was last
/// played (`watch.updated_at`), which is when it was finished as long as no round started since.
pub fn finishes(conn: &Connection, file_id: i64, title_id: i64, last: i64) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare_cached("SELECT started_at FROM rounds WHERE title_id = ?1 ORDER BY started_at")?;
    let starts: Vec<i64> = stmt.query_map([title_id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    let mut found = Vec::new();
    for round in 0..=starts.len() {
        let from = if round == 0 { i64::MIN } else { starts[round - 1] };
        let to = starts.get(round).copied().unwrap_or(i64::MAX);
        if round == 0 && last < to {
            return Ok(vec![last]);
        }
        let at: Option<i64> = conn.query_row(
            "SELECT MAX(ended_at) FROM viewings WHERE file_id = ?1 AND finished = 1 AND started_at >= ?2 AND started_at < ?3",
            params![file_id, from, to],
            |r| r.get(0),
        )?;
        found.extend(at);
    }
    // Watched before each viewing was kept: at least once.
    Ok(if found.is_empty() { vec![last] } else { found })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::watch::{self, Why};
    use crate::library::{db, filler};
    use std::path::Path;

    /// A show with a special and three episodes, all watched long ago.
    fn setup() -> Connection {
        let conn = db::open(Path::new(":memory:")).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'X:', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'show', 0, 'Show', 'X:\\Show', 0);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (11, 1, 's1', 1, 'Season 1', 1);
             INSERT INTO files (id, library_id, title_id, season_id, path, size, mtime, role, episode, sort, added_at) VALUES
               (101, 1, 1, 11, 'e1', 0, 0, 'episode', 1, 1, 0),
               (102, 1, 1, 11, 'e2', 0, 0, 'episode', 2, 2, 0),
               (103, 1, 1, 11, 'e3', 0, 0, 'episode', 3, 3, 0);
             INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES
               (101, 1390, 1400, 1, 1000), (102, 1390, 1400, 1, 2000), (103, 1390, 1400, 1, 3000);
             INSERT INTO viewings (file_id, session, started_at, ended_at, seconds, position, duration, finished) VALUES
               (101, 1, 10, 1000, 1400, 1390, 1400, 1), (102, 2, 1100, 2000, 1400, 1390, 1400, 1), (103, 3, 2100, 3000, 1400, 1390, 1400, 1);
             INSERT INTO watch_log (file_id, hour, seconds) VALUES (101, 0, 1400), (102, 0, 1400), (103, 0, 1400);",
        )
        .unwrap();
        conn
    }

    fn numbers(conn: &Connection) -> String {
        let s = watch::stats(conn).unwrap();
        let mut finished = s.finished;
        finished.sort();
        format!("{:?} {finished:?}", s.time)
    }
    fn seen_now(conn: &Connection) -> i64 {
        conn.query_row("SELECT COALESCE(SUM(watched), 0) FROM now_watch", [], |r| r.get(0)).unwrap()
    }
    fn ever(conn: &Connection) -> i64 {
        conn.query_row("SELECT SUM(watched) FROM watch", [], |r| r.get(0)).unwrap()
    }
    fn next(conn: &Connection) -> (i64, Why) {
        let n = watch::up_next(conn, 1).unwrap().unwrap();
        (n.file_id, n.mode)
    }

    #[test]
    fn a_second_round_starts_empty_and_changes_no_number() {
        let conn = setup();
        let before = numbers(&conn);
        assert_eq!(current(&conn, 1).unwrap(), None);
        assert!(start(&conn, 1).unwrap());
        assert_eq!(current(&conn, 1).unwrap().unwrap().number, 2);
        assert_eq!(numbers(&conn), before);
        assert_eq!((seen_now(&conn), ever(&conn)), (0, 3));
        assert_eq!(next(&conn), (101, Why::Start));
        // Not started again on top of itself.
        assert!(!start(&conn, 1).unwrap());
        assert!(watch::continue_watching(&conn, Path::new("")).unwrap().is_empty());
        // Never mind: as it was.
        stop(&conn, 1).unwrap();
        assert_eq!((current(&conn, 1).unwrap(), seen_now(&conn)), (None, 3));
        assert_eq!(numbers(&conn), before);
    }

    #[test]
    fn a_second_round_goes_its_own_way() {
        let conn = setup();
        start(&conn, 1).unwrap();
        // Part-way through the first: picked up there, though it was watched before.
        watch::save_progress(&conn, 101, 10.0, 1400.0, Some(now() * 1000)).unwrap();
        watch::save_progress(&conn, 101, 300.0, 1400.0, Some(now() * 1000)).unwrap();
        assert_eq!(next(&conn), (101, Why::Resume));
        let list = watch::continue_watching(&conn, Path::new("")).unwrap();
        assert_eq!((list[0].item.file_id, list[0].reason, list[0].item.resume, list[0].item.seen), (101, "resume", Some(300.0), true));
        // Finished again: that's news in this round, and the first time isn't lost.
        assert!(watch::save_progress(&conn, 101, 1380.0, 1400.0, Some(now() * 1000)).unwrap());
        assert_eq!(next(&conn), (102, Why::Next));
        assert_eq!((seen_now(&conn), ever(&conn)), (1, 3));
        let finished = watch::stats(&conn).unwrap().finished;
        assert_eq!(finished.len(), 4);
        assert!(finished.iter().any(|f| f.2 == 1000));
        // An episode not reached yet starts at the beginning, wherever it was left the first time.
        conn.execute("UPDATE watch SET position = 500 WHERE file_id = 102", []).unwrap();
        assert_eq!(watch::play_item(&conn, Path::new(""), 102).unwrap().unwrap().resume, None);
    }

    #[test]
    fn marking_by_hand_in_a_second_round() {
        let mut conn = setup();
        start(&conn, 1).unwrap();
        watch::set_watched(&mut conn, &[101, 102], true).unwrap();
        assert_eq!(seen_now(&conn), 2);
        // Taken back: only for this round.
        watch::set_watched(&mut conn, &[102], false).unwrap();
        assert_eq!((seen_now(&conn), ever(&conn)), (1, 3));
        watch::set_title_watched(&mut conn, 1, true).unwrap();
        assert_eq!(seen_now(&conn), 3);
        assert!(watch::finished_season(&conn, 103).unwrap().unwrap().show_done);
        // All of it: a third time.
        assert!(start(&conn, 1).unwrap());
        assert_eq!(current(&conn, 1).unwrap().unwrap().number, 3);
        assert_eq!((seen_now(&conn), ever(&conn)), (0, 3));
        // Without a second round, marking as unwatched means what it always did.
        stop(&conn, 1).unwrap();
        stop(&conn, 1).unwrap();
        watch::set_watched(&mut conn, &[102], false).unwrap();
        assert_eq!(ever(&conn), 2);
    }

    #[test]
    fn skipped_filler_doesnt_hold_a_round_back() {
        let mut conn = setup();
        filler::set_by_hand(&conn, &[102], Some("filler")).unwrap();
        filler::set_choice(&conn, 1, Some("skip")).unwrap();
        start(&conn, 1).unwrap();
        watch::set_watched(&mut conn, &[101], true).unwrap();
        assert_eq!(next(&conn), (103, Why::Next));
        watch::set_watched(&mut conn, &[103], true).unwrap();
        let title = &db::titles(&conn, Path::new("")).unwrap()[0];
        assert_eq!((title.watched, title.skipped, title.round), (2, 1, Some(2)));
        assert!(start(&conn, 1).unwrap());
    }

    /// On a copy of the real library (ROUNDS_DB): upgrading it and starting every finished show over
    /// changes no number, and stopping again puts everything back.
    #[test]
    #[ignore]
    fn rounds_in_a_real_library() {
        let mut conn = db::open(Path::new(&std::env::var("ROUNDS_DB").unwrap())).unwrap();
        // Every show that was started gets finished by hand first, so there's something to start over.
        let rest: Vec<i64> = conn
            .prepare("SELECT id FROM files WHERE role = 'episode' AND title_id IN (SELECT f.title_id FROM files f JOIN watch w ON w.file_id = f.id AND w.watched = 1)
                      AND id NOT IN (SELECT file_id FROM watch WHERE watched = 1)")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        watch::set_watched(&mut conn, &rest, true).unwrap();
        let conn = conn;
        let counts = |sql: &str| conn.query_row(sql, [], |r| r.get::<_, i64>(0)).unwrap();
        let cards = || {
            let mut all: Vec<_> = db::titles(&conn, Path::new("")).unwrap().into_iter().map(|t| (t.id, t.watched, t.started, t.partway)).collect();
            all.sort_by_key(|t| t.0);
            format!("{all:?}")
        };
        let (before, shelf, watched, rows) = (numbers(&conn), cards(), ever(&conn), counts("SELECT COUNT(*) FROM viewings"));
        let shows: Vec<i64> = conn
            .prepare("SELECT id FROM titles WHERE is_movie = 0 AND present = 1")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        let started: Vec<i64> = shows.iter().copied().filter(|id| start(&conn, *id).unwrap()).collect();
        println!("{} shows, {} started over; {watched} watched, {rows} viewings", shows.len(), started.len());
        assert_eq!(numbers(&conn), before);
        assert_eq!((ever(&conn), counts("SELECT COUNT(*) FROM viewings")), (watched, rows));
        for id in &started {
            assert_eq!(watch::up_next(&conn, *id).unwrap().unwrap().mode, Why::Start);
            stop(&conn, *id).unwrap();
        }
        assert_eq!((numbers(&conn), cards()), (before, shelf));
    }
}
