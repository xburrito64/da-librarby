//! The library database (SQLite). Holds libraries, titles, seasons and files so the
//! app can show everything instantly on start, before any rescan.
//!
//! Nothing is deleted when files disappear: rows are marked `present = 0`, so
//! metadata and watch history survive a disconnected drive. What's moved or renamed is recognised, and
//! its history goes with it (`moves.rs`); a folder taken out of the library is only set aside.
//!
//! Here: the tables and their upgrades (`open`). The rest is in the parts below: library folders,
//! applying a scan, reading for the interface, search.

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use super::scan::{LibraryKind, ScannedTitle};

mod libraries;
mod apply;
mod moves;
mod people;
mod read;
mod search;

pub use libraries::*;
pub use apply::*;
pub use moves::*;
pub use people::*;
pub use read::*;
pub use search::*;

pub const SCHEMA_VERSION: i32 = 21;

const SCHEMA_V1: &str = "
CREATE TABLE libraries (
    id        INTEGER PRIMARY KEY,
    path      TEXT NOT NULL UNIQUE,
    kind      TEXT NOT NULL,
    online    INTEGER NOT NULL DEFAULT 1,
    last_scan INTEGER
);
CREATE TABLE titles (
    id         INTEGER PRIMARY KEY,
    library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
    key        TEXT NOT NULL,
    parent_id  INTEGER REFERENCES titles(id) ON DELETE SET NULL,
    is_movie   INTEGER NOT NULL,
    name       TEXT NOT NULL,
    year       INTEGER,
    folder     TEXT NOT NULL,
    present    INTEGER NOT NULL DEFAULT 1,
    added_at   INTEGER NOT NULL,
    UNIQUE (library_id, key)
);
CREATE TABLE seasons (
    id       INTEGER PRIMARY KEY,
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    key      TEXT NOT NULL,
    number   INTEGER,
    label    TEXT NOT NULL,
    sort     REAL NOT NULL,
    present  INTEGER NOT NULL DEFAULT 1,
    UNIQUE (title_id, key)
);
CREATE TABLE files (
    id          INTEGER PRIMARY KEY,
    library_id  INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
    title_id    INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    season_id   INTEGER REFERENCES seasons(id) ON DELETE SET NULL,
    path        TEXT NOT NULL UNIQUE,
    size        INTEGER NOT NULL,
    mtime       INTEGER NOT NULL,
    role        TEXT NOT NULL,
    episode     REAL,
    episode_end REAL,
    name        TEXT,
    year        INTEGER,
    sort        INTEGER NOT NULL,
    present     INTEGER NOT NULL DEFAULT 1,
    added_at    INTEGER NOT NULL
);
CREATE INDEX files_title ON files (title_id, present);
CREATE INDEX files_season ON files (season_id);
CREATE INDEX titles_library ON titles (library_id);
";

/// Metadata from AniList/TMDB. `provider_id` NULL means "looked, found nothing".
/// `locked` rows were chosen by hand and are never replaced automatically.
/// Image columns hold file names inside the images folder.
const SCHEMA_V2: &str = "
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE provider_cache (
    provider   TEXT NOT NULL,
    id         TEXT NOT NULL,
    json       TEXT NOT NULL,
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (provider, id)
);
CREATE TABLE title_meta (
    title_id    INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    provider    TEXT NOT NULL,
    provider_id TEXT,
    locked      INTEGER NOT NULL DEFAULT 0,
    name        TEXT,
    description TEXT,
    year        INTEGER,
    genres      TEXT,
    score       INTEGER,
    status      TEXT,
    studio      TEXT,
    color       TEXT,
    cover       TEXT,
    thumb       TEXT,
    banner      TEXT,
    updated_at  INTEGER NOT NULL
);
CREATE TABLE season_meta (
    season_id    INTEGER PRIMARY KEY REFERENCES seasons(id) ON DELETE CASCADE,
    provider_ids TEXT NOT NULL DEFAULT '[]',
    locked       INTEGER NOT NULL DEFAULT 0,
    name         TEXT,
    description  TEXT,
    year         INTEGER,
    score        INTEGER,
    cover        TEXT,
    thumb        TEXT,
    updated_at   INTEGER NOT NULL
);
CREATE TABLE file_meta (
    file_id          INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    provider_id      TEXT,
    provider_episode INTEGER,
    locked           INTEGER NOT NULL DEFAULT 0,
    name             TEXT,
    description      TEXT,
    year             INTEGER,
    air_date         TEXT,
    cover            TEXT,
    thumb            TEXT,
    updated_at       INTEGER NOT NULL
);
";

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA foreign_keys = ON;",
    )?;
    upgrade(&conn)?;
    Ok(conn)
}

/// Brings a database (new, from an older version, or an old safety copy) to today's tables.
pub fn upgrade(conn: &Connection) -> rusqlite::Result<()> {
    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version < 1 {
        conn.execute_batch(SCHEMA_V1)?;
    }
    if version < 2 {
        conn.execute_batch(SCHEMA_V2)?;
    }
    if version < 3 {
        // Each title has its own kind, so "Anime" and "Movies" folders on one drive work.
        conn.execute_batch(
            "ALTER TABLE titles ADD COLUMN kind TEXT;
             UPDATE titles SET kind = (SELECT kind FROM libraries l WHERE l.id = titles.library_id);",
        )?;
    }
    if version < 4 {
        // tmdb_id: the TMDB show used for an anime's episode info.
        // details_at: when episode details (description, thumbnail) were last looked up.
        conn.execute_batch(
            "ALTER TABLE title_meta ADD COLUMN tmdb_id TEXT;
             ALTER TABLE file_meta ADD COLUMN details_at INTEGER;",
        )?;
    }
    if version < 5 {
        conn.execute_batch(super::watch::SCHEMA_V5)?;
    }
    if version < 6 {
        conn.execute_batch(super::watch::SCHEMA_V6)?;
    }
    if version < 7 {
        // Extras are listed under headings ("Season 15", "TV Shorts"), and a movie's extras
        // only on the movies tab. Filled in by the next scan.
        conn.execute_batch(
            "ALTER TABLE files ADD COLUMN extra_group TEXT;
             ALTER TABLE files ADD COLUMN extra_movie INTEGER NOT NULL DEFAULT 0;",
        )?;
    }
    if version < 8 {
        // My List: shows and movies saved for later.
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS my_list (
                 title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
                 added_at INTEGER NOT NULL
             );",
        )?;
    }
    if version < 9 {
        conn.execute_batch(super::watch::SCHEMA_V9)?;
    }
    if version < 10 {
        // More about a movie for its page (cast, director, tagline, collection), as JSON.
        conn.execute_batch("ALTER TABLE title_meta ADD COLUMN extra TEXT;")?;
    }
    if version < 11 {
        // Extras that turned out to be a show's specials (TMDB lists them so): they stay specials
        // when the folders are read again.
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS promoted_specials (
                 path     TEXT PRIMARY KEY,
                 added_at INTEGER NOT NULL
             );",
        )?;
    }
    if version < 12 {
        // When a title's extras were last checked for specials (an extra added or renamed since
        // gets them checked again).
        conn.execute_batch("ALTER TABLE title_meta ADD COLUMN extras_at INTEGER;")?;
    }
    if version < 13 {
        // The name a special kept with the extras was found by ("Shop at Home with Mr Mystery - Gag Reel").
        conn.execute_batch("ALTER TABLE promoted_specials ADD COLUMN name TEXT;")?;
    }
    if version < 14 {
        // Each time a file was watched, what was watched so far worked out from the hours logged.
        conn.execute_batch(super::watch::SCHEMA_V14)?;
        super::watch::fill_viewings(conn)?;
    }
    if version < 15 {
        // Your ratings, and the "How was it?" notes waved away.
        conn.execute_batch(super::rating::SCHEMA_V15)?;
    }
    if version < 16 {
        // An anime matched on TMDB while AniList was down, to be matched on AniList again once it's back.
        conn.execute_batch("ALTER TABLE title_meta ADD COLUMN fallback INTEGER NOT NULL DEFAULT 0;")?;
    }
    if version < 17 {
        // An anime's wide picture from TMDB beside AniList's (the sharper one is shown, or the one picked),
        // and when the big TMDB pictures were last fetched (empty: fetched again, full size).
        // An anime movie's TMDB picture was kept as its banner; it's TMDB's.
        conn.execute_batch(
            "ALTER TABLE title_meta ADD COLUMN banner_tmdb TEXT;
             ALTER TABLE title_meta ADD COLUMN banners_at INTEGER;
             CREATE TABLE IF NOT EXISTS banner_choice (
                 title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
                 source   TEXT NOT NULL
             );
             UPDATE title_meta SET banner_tmdb = banner, banner = NULL WHERE provider = 'anilist' AND banner LIKE 'tmdb-%';",
        )?;
    }
    if version < 18 {
        // Folders set aside instead of removed, drives known by their number, history that follows
        // moved files (moves.rs), and filler episodes (filler.rs).
        conn.execute_batch(SCHEMA_V18)?;
        conn.execute_batch(super::filler::SCHEMA_V18)?;
    }
    if version < 19 {
        // Watching a show again, with its own progress.
        conn.execute_batch(super::rounds::SCHEMA_V19)?;
    }
    if version < 20 {
        // Who plays in a show (a film's cast is kept with the film).
        conn.execute_batch(people::SCHEMA_V20)?;
    }
    if version < 21 {
        // Da Librarby TV: channels of your own, what's on, and its diary.
        conn.execute_batch(super::tv::SCHEMA_V21)?;
    }
    conn.pragma_update(None, "user_version", SCHEMA_VERSION)
}

/// The extras that turned out to be specials: their paths, and the names they were found by.
pub fn promoted_specials(conn: &Connection) -> rusqlite::Result<HashMap<String, Option<String>>> {
    let mut stmt = conn.prepare("SELECT path, name FROM promoted_specials")?;
    let found = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect();
    found
}

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64)
}
