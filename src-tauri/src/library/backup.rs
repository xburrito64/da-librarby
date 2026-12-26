//! Safety copies of the library's memory (watch history, ratings, lists, matches; never the videos):
//! one a day when something changed, in the app's own folder and, if the owner picked one, in a second
//! place on another drive. Going back to one keeps how things are now first, so it can be undone.
//! Also a page anyone can read in a browser, without the app.
//!
//! Copies outside the app's own folder never contain the TMDB key.

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager, State};

use super::{db, drives, Library};
use crate::metadata::store::{set_setting, setting};

const FOLDER: &str = "Da Librarby safety copies";
const PAGE: &str = "Da Librarby history.html";
/// The second place, and whether it was asked about.
const PLACE: &str = "backup.place";
const ASKED: &str = "backup.asked";
/// What the library was like at the last copy (here, and in the second place).
const LAST: &str = "backup.last";
const PLACE_LAST: &str = "backup.place_last";

/// The first look comes a little after starting, then this often.
const FIRST_LOOK: Duration = Duration::from_secs(60);
const LOOK_EVERY: Duration = Duration::from_secs(10 * 60);
/// Today's copy is made again when something changed since, at most this often.
const AGAIN_AFTER: Duration = Duration::from_secs(60 * 60);

const KEEP_DAYS: usize = 7;
const KEEP_WEEKS: usize = 4;
const KEEP_MONTHS: usize = 12;
/// Copies made before going back to another one, or before a new version changed the tables.
const KEEP_BEFORE: usize = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    /// The day's copy.
    Day,
    /// Made before going back to another copy.
    BeforeGoingBack,
    /// Made before a new version of the app changed how it's kept.
    BeforeUpdate,
    /// The copy before most of the history was suddenly gone: never thrown away.
    Kept,
}

impl Kind {
    fn prefix(self) -> &'static str {
        match self {
            Kind::Day => "library",
            Kind::BeforeGoingBack => "before going back",
            Kind::BeforeUpdate => "before update",
            Kind::Kept => "kept",
        }
    }
}

/// "library 2026-12-26.db", "before update 2026-12-26 21.05.10.db"
fn file_name(kind: Kind, stamp: &str) -> String {
    format!("{} {stamp}.db", kind.prefix())
}

fn parse_name(name: &str) -> Option<(Kind, String)> {
    let stem = name.strip_suffix(".db")?;
    [Kind::Day, Kind::BeforeGoingBack, Kind::BeforeUpdate, Kind::Kept].into_iter().find_map(|kind| {
        let stamp = stem.strip_prefix(kind.prefix())?.strip_prefix(' ')?;
        day_number(stamp.get(..10)?).map(|_| (kind, stamp.to_string()))
    })
}

/// Days since 1970 of "2026-12-26".
fn day_number(day: &str) -> Option<i64> {
    let mut parts = day.split('-').map(|p| p.parse::<i64>().ok());
    let (y, m, d) = (parts.next()??, parts.next()??, parts.next()??);
    if parts.next().is_some() || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((m + 9) % 12) + 2) / 5 + d - 1;
    Some(era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468)
}

/// Of the days there are copies of, the ones to keep: the last 7, the last of each of the last 4 weeks,
/// and the last of each of the last 12 months.
fn days_to_keep(days: &[String]) -> HashSet<String> {
    let mut sorted: Vec<&String> = days.iter().filter(|d| day_number(d).is_some()).collect();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    let mut keep: HashSet<String> = sorted.iter().take(KEEP_DAYS).map(|d| d.to_string()).collect();
    let mut latest_of = |group: &dyn Fn(&str) -> String, count: usize| {
        let mut seen: Vec<String> = Vec::new();
        for day in &sorted {
            let g = group(day);
            if !seen.contains(&g) {
                if seen.len() == count {
                    break;
                }
                seen.push(g);
                keep.insert(day.to_string());
            }
        }
    };
    // (Weeks from Monday: 1970-01-01 was a Thursday.)
    latest_of(&|d| ((day_number(d).unwrap_or(0) + 3).div_euclid(7)).to_string(), KEEP_WEEKS);
    latest_of(&|d| d[..7].to_string(), KEEP_MONTHS);
    keep
}

/// Throws away the copies that aren't needed any more. Only files named like ours are ever touched.
fn prune(folder: &Path) {
    let names: Vec<(PathBuf, Kind, String)> = files_in(folder);
    let days: Vec<String> = names.iter().filter(|n| n.1 == Kind::Day).map(|n| n.2.clone()).collect();
    let keep = days_to_keep(&days);
    let mut before: Vec<&(PathBuf, Kind, String)> = names.iter().filter(|n| matches!(n.1, Kind::BeforeGoingBack | Kind::BeforeUpdate)).collect();
    before.sort_unstable_by(|a, b| b.2.cmp(&a.2));
    for (path, ..) in before.into_iter().skip(KEEP_BEFORE) {
        let _ = fs::remove_file(path);
    }
    for (path, _, day) in names.iter().filter(|n| n.1 == Kind::Day && !keep.contains(&n.2)) {
        debug_assert!(day_number(day).is_some());
        let _ = fs::remove_file(path);
    }
}

fn files_in(folder: &Path) -> Vec<(PathBuf, Kind, String)> {
    let Ok(entries) = fs::read_dir(folder) else { return Vec::new() };
    entries
        .flatten()
        .filter_map(|e| parse_name(&e.file_name().to_string_lossy()).map(|(kind, stamp)| (e.path(), kind, stamp)))
        .collect()
}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// "2026-12-26" and "2026-12-26 21.05.10", here and now.
fn today(conn: &Connection) -> Result<(String, String), String> {
    conn.query_row("SELECT strftime('%Y-%m-%d', 'now', 'localtime'), strftime('%Y-%m-%d %H.%M.%S', 'now', 'localtime')", [], |r| {
        Ok((r.get(0)?, r.get(1)?))
    })
    .map_err(text)
}

/// Opens a copy without changing anything about it.
fn open_copy(path: &Path) -> Result<Connection, String> {
    Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX).map_err(text)
}

/// Writes a complete, checked copy of the database to `to` (through a file beside it, so a copy
/// that's cut short never replaces a good one).
fn write_copy(database: &Path, to: &Path, with_key: bool) -> Result<(), String> {
    let folder = to.parent().ok_or("no folder to copy to")?;
    fs::create_dir_all(folder).map_err(text)?;
    let partial = to.with_extension("partial");
    let _ = fs::remove_file(&partial);
    let result = (|| {
        // (A connection of its own: the app goes on while this reads.)
        let conn = Connection::open_with_flags(database, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX).map_err(text)?;
        conn.busy_timeout(Duration::from_secs(10)).map_err(text)?;
        conn.execute("VACUUM INTO ?1", [partial.to_string_lossy()]).map_err(text)?;
        let copy = Connection::open(&partial).map_err(text)?;
        if !with_key {
            // Overwritten, not only marked as free.
            copy.execute_batch("PRAGMA secure_delete = ON; DELETE FROM settings WHERE key = 'tmdb_api_key';").map_err(text)?;
        }
        let state: String = copy.query_row("PRAGMA quick_check(1)", [], |r| r.get(0)).map_err(text)?;
        drop(copy);
        if state != "ok" {
            return Err(format!("the copy isn't sound: {state}"));
        }
        fs::rename(&partial, to).map_err(text)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&partial);
    }
    result
}

/// What's in a library (or a copy of it), in numbers.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inside {
    /// Episodes and movies watched, and seconds spent watching.
    pub watched: i64,
    pub seconds: f64,
    pub ratings: i64,
    pub listed: i64,
}

fn inside(conn: &Connection) -> Inside {
    let number = |sql: &str| conn.query_row(sql, [], |r| r.get::<_, f64>(0)).unwrap_or(0.0);
    Inside {
        watched: number(
            "SELECT CAST(COUNT(*) AS REAL) FROM watch w JOIN files f ON f.id = w.file_id WHERE w.watched = 1 AND f.role IN ('episode', 'movie')",
        ) as i64,
        seconds: number("SELECT CAST(COALESCE(SUM(seconds), 0) AS REAL) FROM watch_log"),
        ratings: number("SELECT CAST(COUNT(*) AS REAL) FROM ratings") as i64,
        listed: number("SELECT CAST(COUNT(*) AS REAL) FROM my_list") as i64,
    }
}

/// Changes whenever something worth a copy did.
fn fingerprint(conn: &Connection) -> rusqlite::Result<String> {
    conn.query_row(
        "SELECT (SELECT COUNT(*) || '.' || COALESCE(SUM(watched), 0) || '.' || COALESCE(MAX(updated_at), 0) || '.' || CAST(COALESCE(SUM(position), 0) AS INTEGER) FROM watch)
             || '/' || (SELECT COUNT(*) || '.' || COALESCE(MAX(rated_at), 0) || '.' || COALESCE(SUM(score), 0) FROM ratings)
             || '/' || (SELECT COUNT(*) || '.' || COALESCE(SUM(title_id), 0) FROM my_list)
             || '/' || (SELECT COUNT(*) || '.' || COALESCE(SUM(id), 0) || '.' || COALESCE(SUM(present), 0) FROM files)
             || '/' || (SELECT COUNT(*) || '.' || COALESCE(SUM(locked), 0) FROM title_meta)
             || '/' || (SELECT COUNT(*) || '.' || COUNT(removed_at) FROM libraries)
             || '/' || (SELECT COUNT(hand) FROM filler) || '.' || (SELECT COUNT(*) || GROUP_CONCAT(mode) FROM filler_choice)",
        [],
        |r| r.get::<_, Option<String>>(0),
    )
    .map(Option::unwrap_or_default)
}

struct Places {
    database: PathBuf,
    here: PathBuf,
}

fn places(app: &AppHandle) -> Result<Places, String> {
    let dir = app.path().app_data_dir().map_err(text)?;
    Ok(Places { database: dir.join("library.db"), here: dir.join("safety-copies") })
}

/// The second place, if one was picked: its folder, and whether it can be reached now.
fn second_place(conn: &Connection) -> Option<(PathBuf, bool)> {
    let chosen = PathBuf::from(setting(conn, PLACE).ok()??);
    let there = chosen.is_dir();
    Some((chosen.join(FOLDER), there))
}

/// Makes today's copy in `folder`. One with far more in it is kept aside rather than replaced.
fn copy_today(database: &Path, folder: &Path, day: &str, now: &Inside, with_key: bool) -> Result<(), String> {
    let latest = files_in(folder).into_iter().filter(|f| f.1 == Kind::Day).max_by(|a, b| a.2.cmp(&b.2));
    if let Some((path, _, stamp)) = latest {
        let before = open_copy(&path).map(|c| inside(&c)).unwrap_or_default();
        if before.watched >= 20 && now.watched * 2 < before.watched {
            let kept = folder.join(file_name(Kind::Kept, &stamp));
            if !kept.exists() {
                fs::copy(&path, &kept).map_err(text)?;
            }
        }
    }
    write_copy(database, &folder.join(file_name(Kind::Day, day)), with_key)?;
    prune(folder);
    Ok(())
}

/// Makes the copies that are due. `force`: now, whatever changed.
fn run(app: &AppHandle, force: bool) -> Result<(), String> {
    static ONE_AT_A_TIME: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let library = app.state::<Library>();
    let at = places(app)?;
    let (day, _) = library.with_db(|c| Ok(today(c)))??;
    let (print, last, place_last, now, place) = library.with_db(|c| {
        Ok((fingerprint(c)?, setting(c, LAST)?, setting(c, PLACE_LAST)?, inside(c), second_place(c)))
    })?;

    let recent = |folder: &Path| {
        fs::metadata(folder.join(file_name(Kind::Day, &day)))
            .and_then(|m| m.modified())
            .is_ok_and(|t| t.elapsed().is_ok_and(|age| age < AGAIN_AFTER))
    };
    let due = |folder: &Path, last: &Option<String>| force || (last.as_deref() != Some(print.as_str()) && !recent(folder));

    if due(&at.here, &last) {
        copy_today(&at.database, &at.here, &day, &now, true)?;
        library.with_db(|c| set_setting(c, LAST, Some(&print)))?;
    }
    if let Some((folder, true)) = place {
        if due(&folder, &place_last) {
            copy_today(&at.database, &folder, &day, &now, false)?;
            let page = library.with_db(|c| readable(c))?;
            fs::write(folder.join(PAGE), page).map_err(text)?;
            library.with_db(|c| set_setting(c, PLACE_LAST, Some(&print)))?;
        }
    }
    Ok(())
}

/// Makes the daily copies in the background.
pub fn start(app: AppHandle) {
    std::thread::Builder::new()
        .name("safety-copies".into())
        .spawn(move || {
            std::thread::sleep(FIRST_LOOK);
            loop {
                if let Err(e) = run(&app, false) {
                    eprintln!("safety copy failed: {e}");
                }
                std::thread::sleep(LOOK_EVERY);
            }
        })
        .expect("failed to spawn the safety copies thread");
}

/// Before a new version of the app changes the tables: a copy of how they were.
pub fn before_update(database: &Path, folder: &Path) -> Result<(), String> {
    if !database.exists() {
        return Ok(());
    }
    let conn = Connection::open(database).map_err(text)?;
    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(text)?;
    if version == 0 || version >= db::SCHEMA_VERSION {
        return Ok(());
    }
    let (_, stamp) = today(&conn)?;
    drop(conn);
    write_copy(database, &folder.join(file_name(Kind::BeforeUpdate, &stamp)), true)?;
    prune(folder);
    Ok(())
}

/// Puts a copy's contents in place of the library's. How the app looks and is set up stays as it is
/// now, and so do folders added since.
fn go_back(live: &mut Connection, copy: &Path) -> Result<(), String> {
    let source = open_copy(copy)?;
    let version: i32 = source.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(text)?;
    let state: String = source.query_row("PRAGMA quick_check(1)", [], |r| r.get(0)).map_err(text)?;
    if state != "ok" || version < 1 {
        return Err("This copy is damaged, so nothing was changed.".into());
    }
    if version > db::SCHEMA_VERSION {
        return Err("This copy is from a newer version of the app. Update the app first; nothing was changed.".into());
    }
    let kept = "key LIKE 'ui.%' OR key LIKE 'backup.%' OR key = 'tmdb_api_key'";
    let settings: Vec<(String, String)> = {
        let mut stmt = live.prepare(&format!("SELECT key, value FROM settings WHERE {kept}")).map_err(text)?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).map_err(text)?;
        rows.collect::<rusqlite::Result<_>>().map_err(text)?
    };
    let folders = db::libraries(live).map_err(text)?;

    rusqlite::backup::Backup::new(&source, live)
        .and_then(|b| b.run_to_completion(2000, Duration::from_millis(1), None))
        .map_err(text)?;
    live.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;").map_err(text)?;
    db::upgrade(live).map_err(text)?;
    live.execute(&format!("DELETE FROM settings WHERE {kept}"), []).map_err(text)?;
    for (key, value) in &settings {
        set_setting(live, key, Some(value)).map_err(text)?;
    }
    let now = db::libraries(live).map_err(text)?;
    for folder in folders.iter().filter(|f| !now.iter().any(|n| n.path.eq_ignore_ascii_case(&f.path))) {
        db::add_library(live, &folder.path, folder.kind).map_err(text)?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------------------------
// The page to read without the app

fn escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// "9", "8.5"
fn score(rating: i64) -> String {
    if rating % 10 == 0 { format!("{}", rating / 10) } else { format!("{:.1}", rating as f64 / 10.0) }
}

/// Everything watched, rated and listed, as one page that opens in any browser.
fn readable(conn: &Connection) -> rusqlite::Result<String> {
    struct Show {
        name: String,
        year: Option<i32>,
        rating: Option<i64>,
        last: i64,
        lines: Vec<String>,
        watched: usize,
    }
    let mut stmt = conn.prepare(
        "SELECT f.title_id, t.name, t.year, t.is_movie, s.label, f.episode, COALESCE(f.name, fm.name), w.watched, w.duration > 0,
                strftime('%Y-%m-%d', w.updated_at, 'unixepoch', 'localtime'), w.updated_at, w.position,
                (SELECT score FROM ratings WHERE kind = 'title' AND item_id = t.id),
                (SELECT score FROM ratings WHERE kind = 'file' AND item_id = f.id)
         FROM watch w JOIN files f ON f.id = w.file_id JOIN titles t ON t.id = f.title_id
         LEFT JOIN seasons s ON s.id = f.season_id LEFT JOIN file_meta fm ON fm.file_id = f.id
         WHERE (w.watched = 1 OR w.position >= 30) AND f.role IN ('episode', 'movie')
         ORDER BY t.name, COALESCE(s.sort, 0), f.sort",
    )?;
    let mut shows: BTreeMap<i64, Show> = BTreeMap::new();
    let mut rows = stmt.query([])?;
    while let Some(r) = rows.next()? {
        let show = shows.entry(r.get(0)?).or_insert(Show {
            name: r.get(1)?, year: r.get(2)?, rating: r.get(12)?, last: 0, lines: Vec::new(), watched: 0,
        });
        let (is_movie, season, episode, name): (bool, Option<String>, Option<f64>, Option<String>) = (r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?);
        let (watched, by_playing, day, at): (bool, Option<bool>, String, i64) = (r.get(7)?, r.get(8)?, r.get(9)?, r.get(10)?);
        show.last = show.last.max(at);
        show.watched += watched as usize;
        let what = if is_movie {
            String::new()
        } else {
            [season, episode.map(|e| format!("episode {e}")), name].into_iter().flatten().map(|p| escape(&p)).collect::<Vec<_>>().join(" · ")
        };
        let how = match (watched, by_playing.unwrap_or(false)) {
            (true, true) => day,
            (true, false) => format!("{day}, marked by hand"),
            _ => format!("{day}, stopped at {} min", (r.get::<_, f64>(11)? / 60.0).round()),
        };
        let rated = r.get::<_, Option<i64>>(13)?.map(|s| format!(" <b>{}</b>", score(s))).unwrap_or_default();
        show.lines.push(format!("<li><span>{what}{rated}</span><time>{how}</time></li>"));
    }
    let mut shows: Vec<Show> = shows.into_values().collect();
    shows.sort_by_key(|s| std::cmp::Reverse(s.last));

    let simple_list = |sql: &str| -> rusqlite::Result<Vec<String>> {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], |r| {
            let (name, year, extra): (String, Option<i32>, Option<i64>) = (r.get(0)?, r.get(1)?, r.get(2)?);
            let year = year.map(|y| format!(" ({y})")).unwrap_or_default();
            Ok(format!("<li><span>{}{year}</span>{}</li>", escape(&name), extra.map(|s| format!("<b>{}</b>", score(s))).unwrap_or_default()))
        })?;
        rows.collect()
    };
    let listed = simple_list("SELECT t.name, t.year, NULL FROM my_list m JOIN titles t ON t.id = m.title_id ORDER BY m.added_at DESC")?;
    let rated = simple_list(
        "SELECT CASE WHEN r.kind = 'season' THEN (SELECT t.name || ' · ' || s.label FROM seasons s JOIN titles t ON t.id = s.title_id WHERE s.id = r.item_id)
                     ELSE (SELECT name FROM titles WHERE id = r.item_id) END AS name,
                CASE WHEN r.kind = 'title' THEN (SELECT year FROM titles WHERE id = r.item_id) END, r.score
         FROM ratings r WHERE r.kind IN ('title', 'season') AND name IS NOT NULL ORDER BY r.score DESC, name",
    )?;
    let made: String = conn.query_row("SELECT strftime('%Y-%m-%d %H:%M', 'now', 'localtime')", [], |r| r.get(0))?;
    let sum = inside(conn);

    let mut page = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">
<title>Da Librarby: everything watched</title><style>
:root {{ color-scheme: light dark; --line: color-mix(in srgb, currentColor 16%, transparent); --soft: color-mix(in srgb, currentColor 62%, transparent); }}
body {{ font: 16px/1.55 Georgia, serif; max-width: 46rem; margin: 3rem auto; padding: 0 1.25rem; }}
h1 {{ font-size: 2rem; margin: 0; }} h2 {{ margin: 2.5rem 0 .5rem; border-bottom: 1px solid var(--line); padding-bottom: .3rem; }}
p {{ color: var(--soft); margin: .25rem 0; }} ul {{ list-style: none; margin: 0; padding: 0; }}
li {{ display: flex; justify-content: space-between; gap: 1rem; padding: .2rem 0; }} time {{ color: var(--soft); white-space: nowrap; font-variant-numeric: tabular-nums; }}
details {{ border-bottom: 1px solid var(--line); padding: .45rem 0; }} summary {{ cursor: pointer; }} summary span {{ color: var(--soft); }} details ul {{ padding: .4rem 0 .6rem 1.1rem; font-size: .94em; }}
</style></head><body><h1>Everything watched</h1>
<p>From Da Librarby, {made}. {} episodes and movies, {} hours.</p>\n",
        sum.watched,
        (sum.seconds / 3600.0).round()
    );
    if !listed.is_empty() {
        page += &format!("<h2>My List</h2><ul>{}</ul>\n", listed.join("\n"));
    }
    if !rated.is_empty() {
        page += &format!("<h2>Ratings, out of 10</h2><ul>{}</ul>\n", rated.join("\n"));
    }
    page += "<h2>Watched, latest first</h2>\n";
    for show in shows {
        let year = show.year.map(|y| format!(" ({y})")).unwrap_or_default();
        let rating = show.rating.map(|s| format!(" <b>{}</b>", score(s))).unwrap_or_default();
        let count = if show.lines.len() > 1 { format!("{} watched", show.watched) } else { String::new() };
        page += &format!("<details><summary>{}{year}{rating} <span>{count}</span></summary><ul>{}</ul></details>\n", escape(&show.name), show.lines.join("\n"));
    }
    page += "</body></html>\n";
    Ok(page)
}

// ---------------------------------------------------------------------------------------------
// Commands

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SafetyCopy {
    pub path: String,
    pub kind: Kind,
    /// "2026-12-26", with the time for those not made daily.
    pub stamp: String,
    /// When it was made (seconds since 1970).
    pub made_at: i64,
    /// Only in the second place.
    pub elsewhere: bool,
    pub inside: Inside,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    pub path: String,
    pub online: bool,
    /// Its files are uploaded somewhere.
    pub cloud: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Copies {
    pub now: Inside,
    pub place: Option<Place>,
    /// A drive that would do as the second place, when there's none.
    pub suggestion: Option<drives::Drive>,
    /// The second place was asked about before.
    pub asked: bool,
    pub copies: Vec<SafetyCopy>,
}

/// The drive to suggest: another one than the app's own, that the library knows (so it isn't a visitor),
/// with the most room, and never one that uploads.
fn suggest(app_data: &Path, folders: &[db::Library]) -> Option<drives::Drive> {
    let own = drives::letter_of(&app_data.to_string_lossy());
    let mut letters: Vec<u8> = folders.iter().filter(|f| f.online).filter_map(|f| drives::letter_of(&f.path)).collect();
    letters.sort_unstable();
    letters.dedup();
    letters
        .into_iter()
        .filter(|l| Some(*l) != own)
        .filter_map(drives::drive)
        .filter(|d| !d.cloud && !d.network && d.free > 1 << 30)
        .max_by_key(|d| d.free)
}

fn made_at(path: &Path) -> i64 {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs() as i64)
}

fn all_copies(here: &Path, elsewhere: Option<&Path>) -> Vec<SafetyCopy> {
    let mut found: Vec<SafetyCopy> = Vec::new();
    for (folder, away) in std::iter::once((here, false)).chain(elsewhere.map(|f| (f, true))) {
        for (path, kind, stamp) in files_in(folder) {
            if away && found.iter().any(|c| c.kind == kind && c.stamp == stamp) {
                continue;
            }
            let Ok(conn) = open_copy(&path) else { continue };
            found.push(SafetyCopy {
                made_at: made_at(&path),
                inside: inside(&conn),
                path: path.to_string_lossy().into_owned(),
                kind,
                stamp,
                elsewhere: away,
            });
        }
    }
    found.sort_by(|a, b| b.stamp[..10].cmp(&a.stamp[..10]).then(b.made_at.cmp(&a.made_at)));
    found
}

#[tauri::command]
pub async fn backup_copies(app: AppHandle, library: State<'_, Library>) -> Result<Copies, String> {
    let at = places(&app)?;
    let (now, chosen, place, asked, folders) = library.with_db(|c| {
        Ok((inside(c), setting(c, PLACE)?, second_place(c), setting(c, ASKED)?.is_some(), db::libraries(c)?))
    })?;
    let online = place.as_ref().is_some_and(|p| p.1);
    Ok(Copies {
        now,
        suggestion: if chosen.is_none() { suggest(&at.database, &folders) } else { None },
        place: chosen.map(|path| Place { cloud: cloud_folder(&path), online, path }),
        asked,
        copies: all_copies(&at.here, place.as_ref().filter(|p| p.1).map(|p| p.0.as_path())),
    })
}

/// A folder that's uploaded: by its name, or its drive's.
fn cloud_folder(path: &str) -> bool {
    drives::is_cloud(path) || drives::letter_of(path).and_then(drives::drive).is_some_and(|d| d.cloud)
}

#[tauri::command]
pub async fn backup_is_cloud(path: String) -> bool {
    cloud_folder(&path)
}

/// Picks the second place (and makes the first copy there right away), or stops using one. Copies
/// already there are left alone.
#[tauri::command]
pub async fn backup_set_place(app: AppHandle, library: State<'_, Library>, path: Option<String>) -> Result<(), String> {
    if let Some(path) = &path {
        if !Path::new(path).is_dir() {
            return Err(format!("{path} can't be opened."));
        }
        // Can it be written to? Said now, not found out the day it's needed.
        fs::create_dir_all(Path::new(path).join(FOLDER)).map_err(|e| format!("Nothing can be saved in {path}: {e}"))?;
    }
    library.with_db(|c| {
        set_setting(c, PLACE, path.as_deref())?;
        set_setting(c, PLACE_LAST, None)?;
        set_setting(c, ASKED, Some("1"))
    })?;
    if path.is_some() {
        run(&app, false)?;
    }
    Ok(())
}

/// "No thanks" to a second place.
#[tauri::command]
pub async fn backup_decline(library: State<'_, Library>) -> Result<(), String> {
    library.with_db(|c| set_setting(c, ASKED, Some("1")))
}

#[tauri::command]
pub async fn backup_now(app: AppHandle) -> Result<(), String> {
    run(&app, true)
}

/// Goes back to a copy, after making one of how things are now.
#[tauri::command]
pub async fn backup_restore(app: AppHandle, library: State<'_, Library>, path: String) -> Result<(), String> {
    let at = places(&app)?;
    let place = library.with_db(|c| Ok(second_place(c)))?;
    let known = all_copies(&at.here, place.as_ref().map(|p| p.0.as_path()));
    let copy = known.iter().find(|c| c.path == path).ok_or("That copy isn't there any more.")?;
    let (_, stamp) = library.with_db(|c| Ok(today(c)))??;
    write_copy(&at.database, &at.here.join(file_name(Kind::BeforeGoingBack, &stamp)), true)?;
    {
        let mut live = library.db.lock().unwrap();
        go_back(&mut live, Path::new(&copy.path))?;
    }
    prune(&at.here);
    let _ = app.emit("library:changed", json!({}));
    super::request_scan(&app, None);
    Ok(())
}

/// Makes the readable page and says where it is (for opening it in the browser).
#[tauri::command]
pub async fn backup_page(app: AppHandle, library: State<'_, Library>) -> Result<(), String> {
    let page = library.with_db(|c| readable(c))?;
    let at = places(&app)?;
    fs::create_dir_all(&at.here).map_err(text)?;
    let file = at.here.join(PAGE);
    fs::write(&file, page).map_err(text)?;
    tauri_plugin_opener::open_path(&file, None::<&str>).map_err(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(n: i64) -> String {
        // 2026-01-01 and on (28-day months are enough here).
        format!("2026-{:02}-{:02}", n / 28 + 1, n % 28 + 1)
    }

    #[test]
    fn days_are_counted_right() {
        assert_eq!(day_number("1970-01-01"), Some(0));
        assert_eq!(day_number("2026-12-26"), Some(20813));
        assert_eq!(day_number("2024-03-01").unwrap() - day_number("2024-02-28").unwrap(), 2);
        assert_eq!(day_number("2026-13-01"), None);
        assert_eq!(day_number("hello"), None);
    }

    #[test]
    fn old_copies_thin_out() {
        let days: Vec<String> = (0..300).map(day).collect();
        let kept = days_to_keep(&days);
        for d in &days[293..] {
            assert!(kept.contains(d), "one of the last seven days: {d}");
        }
        assert!(kept.len() <= KEEP_DAYS + KEEP_WEEKS + KEEP_MONTHS && kept.len() >= KEEP_DAYS + 10, "{}", kept.len());
        assert!(kept.iter().any(|d| d.starts_with("2026-02")), "months ago is still there");
        // Copies made rarely are all kept for a while.
        assert_eq!(days_to_keep(&["2026-01-05".into(), "2026-06-05".into()]).len(), 2);
    }

    #[test]
    fn only_our_own_files_are_recognised() {
        assert_eq!(parse_name("library 2026-12-26.db"), Some((Kind::Day, "2026-12-26".into())));
        assert_eq!(parse_name("before update 2026-12-26 21.05.10.db"), Some((Kind::BeforeUpdate, "2026-12-26 21.05.10".into())));
        assert_eq!(parse_name("library.db"), None);
        assert_eq!(parse_name("library-before-watch-reset.db"), None);
        assert_eq!(parse_name("library holiday.db"), None);
    }

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("da-librarby-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn fill(conn: &Connection, watched: i64) {
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'X:\\Anime', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'show', 0, 'Show <3', 'X:\\Anime\\Show', 0);
             INSERT INTO settings (key, value) VALUES ('tmdb_api_key', 'very-secret-key'), ('ui.theme', '\"velvet\"');
             INSERT INTO my_list (title_id, added_at) VALUES (1, 1);
             INSERT INTO ratings (kind, item_id, score, rated_at) VALUES ('title', 1, 85, 1);",
        )
        .unwrap();
        for i in 1..=watched {
            conn.execute(
                "INSERT INTO files (id, library_id, title_id, path, size, mtime, role, episode, sort, added_at) VALUES (?1, 1, 1, 'e' || ?1, 0, 0, 'episode', ?1, ?1, 0)",
                [i],
            )
            .unwrap();
            conn.execute("INSERT INTO watch (file_id, duration, watched, updated_at) VALUES (?1, 1400, 1, 1000000)", [i]).unwrap();
        }
    }

    #[test]
    fn copies_and_going_back() {
        let dir = folder("copies");
        let database = dir.join("library.db");
        let mut live = db::open(&database).unwrap();
        fill(&live, 30);

        // Outside the app's own folder: everything but the key, nowhere in the file.
        let away = dir.join("away").join("library 2026-01-01.db");
        write_copy(&database, &away, false).unwrap();
        assert!(!String::from_utf8_lossy(&fs::read(&away).unwrap()).contains("very-secret-key"));
        assert_eq!(inside(&open_copy(&away).unwrap()), Inside { watched: 30, seconds: 0.0, ratings: 1, listed: 1 });

        // Most of it gone since, the theme changed, a folder added.
        live.execute_batch(
            "DELETE FROM watch WHERE file_id > 2; UPDATE settings SET value = '\"neon\"' WHERE key = 'ui.theme';
             INSERT INTO libraries (path, kind) VALUES ('Y:\\Shows', 'shows');",
        )
        .unwrap();
        // Today's copy doesn't replace the last good one without keeping it.
        let here = dir.join("here");
        write_copy(&database, &here.join("nothing.db"), true).unwrap();
        fs::copy(&away, here.join("library 2026-01-01.db")).unwrap();
        copy_today(&database, &here, "2026-01-01", &inside(&live), true).unwrap();
        assert_eq!(inside(&open_copy(&here.join("kept 2026-01-01.db")).unwrap()).watched, 30);

        go_back(&mut live, &away).unwrap();
        assert_eq!(inside(&live).watched, 30);
        assert_eq!(setting(&live, "ui.theme").unwrap().as_deref(), Some("\"neon\""), "how it looks stays");
        assert_eq!(setting(&live, "tmdb_api_key").unwrap().as_deref(), Some("very-secret-key"));
        assert_eq!(db::libraries(&live).unwrap().len(), 2, "a folder added since stays");

        // A damaged file changes nothing.
        let broken = here.join("library 2026-01-02.db");
        fs::write(&broken, b"not a database at all").unwrap();
        assert!(go_back(&mut live, &broken).is_err());
        assert_eq!(inside(&live).watched, 30);

        let page = readable(&live).unwrap();
        assert!(page.contains("Show &lt;3") && page.contains("<b>8.5</b>") && !page.contains("very-secret-key"));
        drop(live);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_copy_before_an_update() {
        let dir = folder("before-update");
        let database = dir.join("library.db");
        let conn = db::open(&database).unwrap();
        conn.pragma_update(None, "user_version", db::SCHEMA_VERSION).unwrap();
        drop(conn);
        before_update(&database, &dir.join("copies")).unwrap();
        assert!(files_in(&dir.join("copies")).is_empty(), "nothing to change, no copy");
        Connection::open(&database).unwrap().pragma_update(None, "user_version", db::SCHEMA_VERSION - 1).unwrap();
        before_update(&database, &dir.join("copies")).unwrap();
        assert_eq!(files_in(&dir.join("copies")).len(), 1);
        let _ = fs::remove_dir_all(&dir);
    }
}
