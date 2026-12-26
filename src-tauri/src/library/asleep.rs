//! "You fell asleep here": takes back what played to an empty room, so the episodes are unwatched again
//! and the time isn't counted. The player keeps the list (src/player/useSitting.ts).

use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;

use super::db::now;
use super::watch::{Progress, WATCHED_AT};

/// A file that played with nobody watching.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Slept {
    pub file_id: i64,
    /// The player's opening of it.
    pub session: i64,
    /// Watched up to here (the last one seen); None: none of it.
    pub until: Option<f64>,
    /// How it stood before that opening.
    pub before: Option<Progress>,
}

pub fn undo(conn: &mut Connection, slept: &[Slept]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    for s in slept {
        let viewing: Option<(f64, f64, f64, i64)> = tx
            .query_row(
                "SELECT seconds, position, duration, started_at FROM viewings WHERE file_id = ?1 AND session = ?2",
                [s.file_id, s.session],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;
        // Nothing was written down: nothing to take back.
        let Some((seconds, position, duration, started_at)) = viewing else { continue };
        let mut over = s.until.map_or(seconds, |until| (position - until).clamp(0.0, seconds));
        // Watched again since: how it stands now is right.
        let since: bool = tx.query_row(
            "SELECT EXISTS (SELECT 1 FROM viewings WHERE file_id = ?1 AND session > ?2)",
            [s.file_id, s.session],
            |r| r.get(0),
        )?;

        match s.until {
            Some(until) => {
                let finished = duration > 0.0 && until >= duration * WATCHED_AT;
                tx.execute(
                    "UPDATE viewings SET seconds = seconds - ?3, position = MIN(position, ?4), finished = ?5,
                         ended_at = MAX(started_at, ended_at - CAST(?3 AS INTEGER)) WHERE file_id = ?1 AND session = ?2",
                    params![s.file_id, s.session, over, until, finished],
                )?;
                if !since {
                    let watched = finished || s.before.as_ref().is_some_and(|b| b.watched);
                    tx.execute(
                        "UPDATE watch SET position = MIN(position, ?2), watched = ?3, updated_at = ?4 WHERE file_id = ?1",
                        params![s.file_id, until, watched, now()],
                    )?;
                }
            }
            None => {
                tx.execute("DELETE FROM viewings WHERE file_id = ?1 AND session = ?2", [s.file_id, s.session])?;
                match &s.before {
                    _ if since => {}
                    Some(b) => {
                        tx.execute(
                            "UPDATE watch SET position = ?2, duration = ?3, watched = ?4, updated_at = ?5 WHERE file_id = ?1",
                            params![s.file_id, b.position, b.duration, b.watched, b.updated_at],
                        )?;
                    }
                    None => {
                        tx.execute("DELETE FROM watch WHERE file_id = ?1", [s.file_id])?;
                    }
                }
            }
        }

        // The time, from the last hours it was counted in.
        let hours: Vec<(i64, f64)> = {
            let mut stmt = tx.prepare("SELECT hour, seconds FROM watch_log WHERE file_id = ?1 AND hour >= ?2 ORDER BY hour DESC")?;
            let rows = stmt.query_map([s.file_id, started_at / 3600], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
            rows
        };
        for (hour, counted) in hours {
            let take = over.min(counted);
            over -= take;
            if counted - take < 0.5 {
                tx.execute("DELETE FROM watch_log WHERE file_id = ?1 AND hour = ?2", [s.file_id, hour])?;
            } else {
                tx.execute("UPDATE watch_log SET seconds = seconds - ?3 WHERE file_id = ?1 AND hour = ?2", params![s.file_id, hour, take])?;
            }
            if over <= 0.0 {
                break;
            }
        }
    }
    tx.commit()
}

/// Seconds since the mouse or keyboard was last touched, anywhere in Windows.
#[cfg(windows)]
pub fn idle_seconds() -> f64 {
    #[repr(C)]
    struct LastInput {
        size: u32,
        time: u32,
    }
    #[link(name = "user32")]
    extern "system" {
        fn GetLastInputInfo(info: *mut LastInput) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount() -> u32;
    }
    let mut info = LastInput { size: std::mem::size_of::<LastInput>() as u32, time: 0 };
    unsafe {
        if GetLastInputInfo(&mut info) == 0 {
            return 0.0;
        }
        GetTickCount().wrapping_sub(info.time) as f64 / 1000.0
    }
}

#[cfg(not(windows))]
pub fn idle_seconds() -> f64 {
    0.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::watch::progress;

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE files (id INTEGER PRIMARY KEY); INSERT INTO files VALUES (1), (2), (3);
             CREATE TABLE watch (file_id INTEGER PRIMARY KEY, position REAL, duration REAL, watched INTEGER, updated_at INTEGER);
             CREATE TABLE watch_log (file_id INTEGER, hour INTEGER, seconds REAL, PRIMARY KEY (file_id, hour));
             CREATE TABLE viewings (file_id INTEGER, session INTEGER, started_at INTEGER, ended_at INTEGER, seconds REAL, position REAL,
                 duration REAL, finished INTEGER, PRIMARY KEY (file_id, session));
             -- 1: awake up to 600 of 1400, played on to the end over the hour. 2: watched once before, played again. 3: never seen.
             INSERT INTO watch VALUES (1, 1400, 1400, 1, 9000), (2, 1400, 1400, 1, 9000), (3, 700, 1400, 0, 9000);
             INSERT INTO watch_log VALUES (1, 1, 900), (1, 2, 500), (2, 0, 1400), (2, 2, 1400), (3, 2, 700);
             INSERT INTO viewings VALUES (1, 100, 4000, 7400, 1400, 1400, 1400, 1), (2, 50, 0, 1400, 1400, 1400, 1400, 1),
                 (2, 200, 7400, 8800, 1400, 1400, 1400, 1), (3, 300, 8800, 9500, 700, 700, 1400, 0);",
        )
        .unwrap();
        conn
    }

    fn slept(file_id: i64, session: i64, until: Option<f64>, before: Option<Progress>) -> Slept {
        Slept { file_id, session, until, before }
    }

    fn sum(conn: &Connection, sql: &str) -> f64 {
        conn.query_row(sql, [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn back_to_where_someone_was_awake() {
        let mut conn = db();
        let seen = Progress { position: 1400.0, duration: 1400.0, watched: true, updated_at: 1400 };
        undo(&mut conn, &[slept(1, 100, Some(600.0), None), slept(2, 200, None, Some(seen)), slept(3, 300, None, None)]).unwrap();
        let one = progress(&conn, 1).unwrap().unwrap();
        assert!(!one.watched && one.position == 600.0 && one.resume_at() == Some(600.0));
        let two = progress(&conn, 2).unwrap().unwrap();
        assert!(two.watched && two.updated_at == 1400, "what was watched before stays watched");
        assert!(progress(&conn, 3).unwrap().is_none());
        assert_eq!(sum(&conn, "SELECT SUM(seconds) FROM watch_log WHERE file_id = 1"), 600.0);
        assert_eq!(sum(&conn, "SELECT SUM(seconds) FROM watch_log WHERE file_id = 2"), 1400.0);
        assert_eq!(sum(&conn, "SELECT TOTAL(seconds) FROM watch_log WHERE file_id = 3"), 0.0);
        assert_eq!(sum(&conn, "SELECT COUNT(*) FROM viewings"), 2.0);
        assert_eq!(sum(&conn, "SELECT seconds FROM viewings WHERE file_id = 1"), 600.0);
        // Pressed twice: nothing more happens.
        undo(&mut conn, &[slept(1, 100, Some(600.0), None), slept(3, 300, None, None)]).unwrap();
        assert_eq!(sum(&conn, "SELECT SUM(seconds) FROM watch_log"), 2000.0);
    }

    #[test]
    fn what_was_watched_again_since_is_left_alone() {
        let mut conn = db();
        conn.execute("INSERT INTO viewings VALUES (3, 400, 9600, 9900, 300, 1000, 1400, 0)", []).unwrap();
        undo(&mut conn, &[slept(3, 300, None, None)]).unwrap();
        assert_eq!(progress(&conn, 3).unwrap().unwrap().position, 700.0);
    }
}
