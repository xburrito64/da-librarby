//! Da Librarby TV: channels that are always on, made of what's in the library.
//!
//! A TV day runs from 5:00 to 5:00. What's on is worked out once a day for every channel and kept in `tv_plan`, so
//! that nothing jumps while the library changes, and so that every screen that asks (this window today, a phone or
//! a TV one day) sees the same.
//!
//! Only episodes that were seen are shown, unless told otherwise (`Mode`, `Rules`), and what's watched here only goes
//! into `tv_log`: never into the history, the watch time or where you are in a show.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use super::Library;
use crate::metadata::store::{setting, settings_from};

pub const SCHEMA_V21: &str = "
CREATE TABLE IF NOT EXISTS tv_channels (
    id      INTEGER PRIMARY KEY,
    number  INTEGER NOT NULL UNIQUE,
    name    TEXT NOT NULL,
    made_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tv_channel_shows (
    title_id   INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    channel_id INTEGER NOT NULL REFERENCES tv_channels(id) ON DELETE CASCADE,
    PRIMARY KEY (title_id, channel_id)
);
CREATE TABLE IF NOT EXISTS tv_plan (
    channel TEXT NOT NULL,
    day     INTEGER NOT NULL,
    json    TEXT NOT NULL,
    PRIMARY KEY (channel, day)
);
CREATE TABLE IF NOT EXISTS tv_log (
    session    INTEGER NOT NULL,
    file_id    INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    channel    TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    seconds    REAL NOT NULL,
    PRIMARY KEY (session, file_id)
);
CREATE TABLE IF NOT EXISTS tv_songs (
    file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    size    INTEGER NOT NULL,
    json    TEXT NOT NULL
);
";

/// Kept for each show: which of its episodes may be on.
pub const SHOW_SETTING: &str = "ui.tvShow.";
const RULES_SETTING: &str = "ui.tvRules";
/// Shorter than this wasn't watched, only zapped past.
const LOG_FROM: f64 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Any episode: seen elsewhere, or nothing in it to spoil.
    All,
    /// What was seen here.
    Seen,
    /// Never on TV.
    Off,
}

/// What goes for every channel.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(default)]
pub struct Rules {
    /// "seen", or "new": everything, spoilers and all.
    pub eps: String,
    /// "yes": the first episode of a show that wasn't started, as a taster.
    pub first: String,
    /// The channels put away, by their key.
    pub off: Vec<String>,
}

impl Default for Rules {
    fn default() -> Self {
        Self { eps: "seen".into(), first: "yes".into(), off: Vec::new() }
    }
}

#[derive(Debug, Clone)]
pub struct Episode {
    pub file: i64,
    pub path: String,
    size: i64,
    mtime: i64,
    season: Option<i64>,
    episode: Option<f64>,
    episode_end: Option<f64>,
    seen: bool,
    /// Known from having played it.
    length: Option<f64>,
}

#[derive(Debug, Clone)]
pub struct Show {
    pub id: i64,
    pub name: String,
    pub kind: String,
    pub movie: bool,
    genres: Vec<String>,
    /// Its length in minutes, as looked up (films).
    runtime: Option<f64>,
    hidden: bool,
    /// Picked by hand, if it was.
    mode: Option<Mode>,
    pub episodes: Vec<Episode>,
}

impl Show {
    fn is(&self, genres: &[&str]) -> bool {
        self.genres.iter().any(|g| genres.contains(&g.as_str()))
    }

    /// Funny cartoons start over every time: nothing to spoil.
    pub fn any_order(&self) -> bool {
        !self.movie && self.kind == "shows" && self.is(&["Animation"]) && self.is(&["Comedy"]) && !self.is(&["Sci-Fi & Fantasy", "Action & Adventure", "Drama"])
    }

    pub fn mode(&self) -> Mode {
        self.mode.unwrap_or(if self.any_order() { Mode::All } else { Mode::Seen })
    }

    fn seen(&self) -> usize {
        self.episodes.iter().filter(|e| e.seen).count()
    }

    /// The episodes that may be on.
    fn allowed(&self, rules: &Rules) -> Vec<&Episode> {
        match self.mode() {
            Mode::Off => Vec::new(),
            Mode::All => self.episodes.iter().collect(),
            Mode::Seen if rules.eps == "new" => self.episodes.iter().collect(),
            Mode::Seen if self.seen() > 0 => self.episodes.iter().filter(|e| e.seen).collect(),
            // (Coming into the middle of a film you don't know isn't a taster.)
            Mode::Seen if rules.first == "yes" && !self.movie => {
                self.episodes.iter().find(|e| e.season != Some(0)).or(self.episodes.first()).into_iter().collect()
            }
            Mode::Seen => Vec::new(),
        }
    }

    /// Only its first episode, as a taste of it.
    fn is_taster(&self, rules: &Rules) -> bool {
        self.mode() == Mode::Seen && rules.eps != "new" && self.seen() == 0
    }
}

/// Something that's on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Programme {
    pub file: i64,
    pub title: i64,
    /// When it starts (Unix time), how long it is, and from where in the file (an opening isn't at the start).
    pub at: f64,
    pub len: f64,
    #[serde(default)]
    pub from: f64,
    /// "opening" or "ending", on the channel for those.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub song: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Style {
    /// Anything after anything, never the same twice in a row.
    Mixed,
    /// One show, in its order.
    InOrder,
    Songs,
}

#[derive(Debug, Clone)]
struct Channel {
    /// Stays the same as long as the channel is there: "all", "anime", "own:3"...
    key: String,
    number: i64,
    name: String,
    own: Option<i64>,
    style: Style,
    shows: Vec<i64>,
}

/// An opening or ending in a file: which, from, to.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Songs {
    pub opening: Option<(f64, f64)>,
    pub ending: Option<(f64, f64)>,
}

// ---------------------------------------------------------------------------------------------
// Luck, the same for everybody who asks

struct Luck(u64);

impl Luck {
    fn new(word: &str, day: i64) -> Self {
        let mut h: u64 = 0xcbf29ce484222325;
        for b in word.bytes().chain(day.to_le_bytes()) {
            h = (h ^ u64::from(b)).wrapping_mul(0x100000001b3);
        }
        Self(h)
    }

    /// 0 to 1.
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
    }

    fn below(&mut self, n: usize) -> usize {
        ((self.next() * n as f64) as usize).min(n.saturating_sub(1))
    }

    /// One of them, each as likely as its weight says.
    fn weighted(&mut self, weights: &[f64]) -> usize {
        let mut left = self.next() * weights.iter().sum::<f64>();
        for (i, w) in weights.iter().enumerate() {
            left -= w;
            if left < 0.0 {
                return i;
            }
        }
        weights.len().saturating_sub(1)
    }
}

// ---------------------------------------------------------------------------------------------
// What there is

fn rules(conn: &Connection) -> rusqlite::Result<Rules> {
    Ok(setting(conn, RULES_SETTING)?.and_then(|j| serde_json::from_str(&j).ok()).unwrap_or_default())
}

/// Everything that could be on: what's connected, with its episodes in order.
fn shows(conn: &Connection) -> rusqlite::Result<Vec<Show>> {
    let modes = settings_from(conn, SHOW_SETTING)?;
    let hidden = settings_from(conn, "ui.hide.")?;
    let mut stmt = conn.prepare(
        "SELECT f.id, f.path, f.size, f.mtime, s.number, f.episode, f.episode_end, COALESCE(w.watched, 0), w.duration,
                t.id, t.name, COALESCE(t.kind, l.kind), t.is_movie, m.genres, m.extra
         FROM files f JOIN titles t ON t.id = f.title_id JOIN libraries l ON l.id = t.library_id
         LEFT JOIN seasons s ON s.id = f.season_id LEFT JOIN watch w ON w.file_id = f.id
         LEFT JOIN title_meta m ON m.title_id = t.id
         WHERE f.present = 1 AND t.present = 1 AND l.online = 1 AND l.removed_at IS NULL
           AND f.role = CASE WHEN t.is_movie THEN 'movie' ELSE 'episode' END
           AND f.id NOT IN (SELECT file_id FROM filler_skipped)
         ORDER BY t.id, COALESCE(s.sort, 0), f.sort, f.id",
    )?;
    let mut all: Vec<Show> = Vec::new();
    let mut rows = stmt.query([])?;
    while let Some(r) = rows.next()? {
        let id: i64 = r.get(9)?;
        if all.last().map(|s| s.id) != Some(id) {
            let extra: Option<serde_json::Value> = r.get::<_, Option<String>>(14)?.and_then(|e| serde_json::from_str(&e).ok());
            all.push(Show {
                id,
                name: r.get(10)?,
                kind: r.get(11)?,
                movie: r.get(12)?,
                genres: r.get::<_, Option<String>>(13)?.and_then(|g| serde_json::from_str(&g).ok()).unwrap_or_default(),
                runtime: extra.and_then(|e| e["runtime"].as_f64()),
                hidden: hidden.contains_key(&format!("ui.hide.{id}")),
                mode: modes.get(&format!("{SHOW_SETTING}{id}")).and_then(|m| serde_json::from_str(m).ok()),
                episodes: Vec::new(),
            });
        }
        let show = all.last_mut().expect("just added");
        // (A film kept twice is still one film.)
        if show.movie && !show.episodes.is_empty() {
            show.episodes[0].seen |= r.get::<_, bool>(7)?;
            continue;
        }
        show.episodes.push(Episode {
            file: r.get(0)?,
            path: r.get(1)?,
            size: r.get(2)?,
            mtime: r.get(3)?,
            season: r.get(4)?,
            episode: r.get(5)?,
            episode_end: r.get(6)?,
            seen: r.get(7)?,
            length: r.get::<_, Option<f64>>(8)?.filter(|d| *d > 0.0),
        });
    }
    Ok(all)
}

fn songs(conn: &Connection) -> rusqlite::Result<HashMap<i64, Songs>> {
    let mut stmt = conn.prepare("SELECT s.file_id, s.json FROM tv_songs s JOIN files f ON f.id = s.file_id WHERE s.size = f.size")?;
    let found = stmt.query_map([], |r| Ok((r.get(0)?, serde_json::from_str(&r.get::<_, String>(1)?).unwrap_or_default())))?.collect();
    found
}

const COZY: [&str; 5] = ["Slice of Life", "Family", "Romance", "Music", "Kids"];
const NOT_COZY: [&str; 9] = ["Horror", "Thriller", "Action", "Psychological", "Action & Adventure", "Crime", "War", "War & Politics", "Mecha"];
const SPOOKY: [&str; 3] = ["Horror", "Thriller", "Mystery"];
/// A show needs this many episodes to fill a day by itself.
const ALL_DAY: usize = 8;
/// Fewer different songs than this would be the same ones all day.
const SONGS: usize = 6;

/// Which channels there are. Each keeps its number, whichever others there are.
fn channels(conn: &Connection, all: &[Show], rules: &Rules, songs: &HashMap<i64, Songs>, day: i64) -> rusqlite::Result<Vec<Channel>> {
    let on: Vec<&Show> = all.iter().filter(|s| !s.hidden && !s.allowed(rules).is_empty()).collect();
    let ids = |f: &dyn Fn(&Show) -> bool| on.iter().filter(|s| f(s)).map(|s| s.id).collect::<Vec<_>>();
    let mut list = Vec::new();
    let mut add = |key: &str, number: i64, name: &str, style: Style, shows: Vec<i64>, least: usize| {
        if shows.len() >= least {
            list.push(Channel { key: key.into(), number, name: name.into(), own: None, style, shows });
        }
    };
    add("all", 1, "Everything", Style::Mixed, ids(&|_| true), 1);
    add("anime", 2, "Anime", Style::Mixed, ids(&|s| s.kind == "anime" && !s.movie), 2);
    add("cartoons", 3, "Cartoons", Style::Mixed, ids(&|s| s.kind == "shows" && !s.movie && s.is(&["Animation"])), 2);
    add("shows", 4, "Shows", Style::Mixed, ids(&|s| s.kind == "shows" && !s.movie && !s.is(&["Animation"])), 2);
    add("films", 5, "Films", Style::Mixed, ids(&|s| s.movie), 2);
    let with_songs = ids(&|s| s.allowed(rules).iter().any(|e| songs.contains_key(&e.file)));
    if different_songs(all, rules, songs, &with_songs).len() >= SONGS {
        add("openings", 6, "Openings", Style::Songs, with_songs, 1);
    }
    add("cozy", 7, "Slow and cozy", Style::Mixed, ids(&|s| s.is(&COZY) && !s.is(&NOT_COZY)), 3);
    add("spooky", 8, "After dark", Style::Mixed, ids(&|s| s.is(&SPOOKY)), 3);
    // Another show every day.
    let long: Vec<&&Show> = on.iter().filter(|s| s.allowed(rules).len() >= ALL_DAY).collect();
    if !long.is_empty() {
        let s = long[Luck::new("always", day).below(long.len())];
        add("always", 9, &format!("{}, all day", s.name), Style::InOrder, vec![s.id], 1);
    }

    let mut stmt = conn.prepare("SELECT id, number, name FROM tv_channels ORDER BY number")?;
    let own: Vec<(i64, i64, String)> = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<rusqlite::Result<_>>()?;
    let mut stmt = conn.prepare("SELECT title_id FROM tv_channel_shows WHERE channel_id = ?1")?;
    for (id, number, name) in own {
        let shows = stmt.query_map([id], |r| r.get(0))?.collect::<rusqlite::Result<Vec<i64>>>()?;
        list.push(Channel { key: format!("own:{id}"), number, name, own: Some(id), style: Style::Mixed, shows });
    }
    Ok(list)
}

/// One of each song: (show, episode, "opening" or "ending", from, to). A season usually has one of each.
fn different_songs<'a>(all: &'a [Show], rules: &Rules, songs: &HashMap<i64, Songs>, of: &[i64]) -> Vec<(&'a Show, i64, &'static str, f64, f64)> {
    let mut had = HashSet::new();
    let mut list = Vec::new();
    for show in all.iter().filter(|s| of.contains(&s.id)) {
        let allowed: HashSet<i64> = show.allowed(rules).iter().map(|e| e.file).collect();
        for e in show.episodes.iter().filter(|e| allowed.contains(&e.file)) {
            let Some(found) = songs.get(&e.file) else { continue };
            for (what, song) in [("opening", found.opening), ("ending", found.ending)] {
                let Some((from, to)) = song else { continue };
                if had.insert((show.id, e.season, what)) {
                    list.push((show, e.file, what, from, to));
                }
            }
        }
    }
    list
}

// ---------------------------------------------------------------------------------------------
// What's on

/// How long an episode is, in seconds: known, or a fair guess (put right once it's played).
fn length_of(show: &Show, e: &Episode, look: &dyn Fn(&Episode) -> Option<f64>) -> f64 {
    let usual = || if show.movie { show.runtime.filter(|r| *r > 0.0).map_or(6000.0, |r| r * 60.0) } else { 1440.0 };
    e.length.or_else(|| look(e)).filter(|d| *d > 20.0).unwrap_or_else(usual)
}

/// Fills a channel from `at` until it's past `until`. Empty when nothing may be on.
#[allow(clippy::too_many_arguments)]
fn fill(
    channel: &Channel,
    all: &[Show],
    rules: &Rules,
    songs: &HashMap<i64, Songs>,
    at: f64,
    until: f64,
    luck: &mut Luck,
    look: &dyn Fn(&Episode) -> Option<f64>,
) -> Vec<Programme> {
    let mut list: Vec<Programme> = Vec::new();
    let mut at = at;
    let pool: Vec<(&Show, Vec<&Episode>)> = all
        .iter()
        .filter(|s| channel.shows.contains(&s.id))
        .map(|s| (s, s.allowed(rules)))
        .filter(|(_, e)| !e.is_empty())
        .collect();
    match channel.style {
        Style::Songs => {
            let list_of = different_songs(all, rules, songs, &channel.shows);
            let mut left: Vec<usize> = Vec::new();
            let mut last = None;
            while at < until && !list_of.is_empty() {
                if left.is_empty() {
                    left = (0..list_of.len()).collect();
                }
                let mut i = luck.below(left.len());
                // (Not the last one of this round as the first of the next.)
                if Some(left[i]) == last && left.len() > 1 {
                    i = (i + 1) % left.len();
                }
                let n = left.swap_remove(i);
                last = Some(n);
                let (show, file, what, from, to) = list_of[n];
                list.push(Programme { file, title: show.id, at, len: to - from, from, song: Some(what.into()) });
                at += to - from;
            }
        }
        Style::InOrder => {
            let Some((show, episodes)) = pool.first() else { return list };
            let mut i = luck.below(episodes.len());
            while at < until {
                let len = length_of(show, episodes[i], look);
                list.push(Programme { file: episodes[i].file, title: show.id, at, len, from: 0.0, song: None });
                at += len;
                i = (i + 1) % episodes.len();
            }
        }
        Style::Mixed => {
            let mut used: HashSet<i64> = HashSet::new();
            let mut before: Vec<i64> = Vec::new();
            while at < until && !pool.is_empty() {
                let fresh = |used: &HashSet<i64>, e: &[&Episode]| e.iter().any(|e| !used.contains(&e.file));
                // Everything was on today: once more from the start.
                if !pool.iter().any(|(_, e)| fresh(&used, e)) {
                    used.clear();
                }
                // Not what was just on, if there's anything else.
                let apart = (pool.len().saturating_sub(1)).min(2);
                let mut choice: Vec<usize> = (0..pool.len()).filter(|&i| fresh(&used, &pool[i].1) && !before.iter().rev().take(apart).any(|b| *b == pool[i].0.id)).collect();
                if choice.is_empty() {
                    choice = (0..pool.len()).filter(|&i| !before.iter().rev().take(apart.min(1)).any(|b| *b == pool[i].0.id)).collect();
                }
                if choice.is_empty() {
                    choice = (0..pool.len()).collect();
                }
                // Films are long and tasters are only a taste: both less often than episodes you know.
                let only_films = pool.iter().all(|(s, _)| s.movie);
                let weights: Vec<f64> = choice
                    .iter()
                    .map(|&i| {
                        let s = pool[i].0;
                        if s.movie && !only_films { 0.3 } else if s.is_taster(rules) { 0.35 } else { 1.0 }
                    })
                    .collect();
                let (show, episodes) = &pool[choice[luck.weighted(&weights)]];
                let open: Vec<&&Episode> = episodes.iter().filter(|e| !used.contains(&e.file)).collect();
                let e = if open.is_empty() { episodes[luck.below(episodes.len())] } else { open[luck.below(open.len())] };
                used.insert(e.file);
                before.push(show.id);
                let len = length_of(show, e, look);
                list.push(Programme { file: e.file, title: show.id, at, len, from: 0.0, song: None });
                at += len;
            }
        }
    }
    list
}

/// When the TV day started (5:00 in the morning, here).
fn day_start(conn: &Connection, back: i64) -> rusqlite::Result<i64> {
    conn.query_row(
        "SELECT CAST(strftime('%s', date('now', 'localtime', '-5 hours', ?1), '+5 hours', 'utc') AS INTEGER)",
        [format!("-{back} days")],
        |r| r.get(0),
    )
}

fn saved(conn: &Connection, channel: &str, day: i64) -> rusqlite::Result<Option<Vec<Programme>>> {
    let json: Option<String> =
        conn.query_row("SELECT json FROM tv_plan WHERE channel = ?1 AND day = ?2", params![channel, day], |r| r.get(0)).optional()?;
    Ok(json.and_then(|j| serde_json::from_str(&j).ok()))
}

fn save(conn: &Connection, channel: &str, day: i64, list: &[Programme]) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO tv_plan (channel, day, json) VALUES (?1, ?2, ?3)",
        params![channel, day, serde_json::to_string(list).unwrap_or_default()],
    )?;
    Ok(())
}

/// Still possible, or is something in it gone, not connected or not allowed any more?
fn still_fits(list: &[Programme], channel: &Channel, by_file: &HashMap<i64, i64>) -> bool {
    list.iter().all(|p| by_file.get(&p.file).is_some_and(|t| channel.shows.contains(t)))
}

/// A day of a channel: as it was worked out before, or worked out now. What changed since (a drive that's gone, a
/// show taken off) only changes what comes after what's on right now.
#[allow(clippy::too_many_arguments)]
fn plan(
    conn: &Connection,
    channel: &Channel,
    all: &[Show],
    rules: &Rules,
    songs: &HashMap<i64, Songs>,
    day: i64,
    now: f64,
    look: &dyn Fn(&Episode) -> Option<f64>,
) -> rusqlite::Result<Vec<Programme>> {
    // (Until 5:00 and a bit: whatever runs over is over before the next day's first.)
    let end = (day + 86_400) as f64;
    let allowed: HashMap<i64, i64> =
        all.iter().filter(|s| channel.shows.contains(&s.id)).flat_map(|s| s.allowed(rules).into_iter().map(move |e| (e.file, s.id))).collect();
    let before = saved(conn, &channel.key, day)?;
    if let Some(list) = before {
        let ahead: Vec<Programme> = list.iter().filter(|p| p.at + p.len > now).cloned().collect();
        if !ahead.is_empty() && still_fits(&ahead, channel, &allowed) {
            return Ok(list);
        }
        // What's on now stays on, if it can.
        let mut kept: Vec<Programme> =
            list.into_iter().filter(|p| p.at <= now).filter(|p| p.at + p.len <= now || allowed.contains_key(&p.file)).collect();
        let from = kept.last().map_or(now, |p| p.at + p.len).max(now.min(end));
        let mut luck = Luck::new(&channel.key, day ^ from as i64);
        kept.extend(fill(channel, all, rules, songs, from, end, &mut luck, look));
        save(conn, &channel.key, day, &kept)?;
        return Ok(kept);
    }
    // After whatever ran over from yesterday; without a yesterday, in the middle of something.
    let mut luck = Luck::new(&channel.key, day);
    let start = match saved(conn, &channel.key, day - 86_400)?.and_then(|l| l.last().map(|p| p.at + p.len)) {
        Some(t) if t >= day as f64 - 1.0 && t < day as f64 + 4.0 * 3600.0 => t,
        _ => day as f64 - luck.next() * 1200.0,
    };
    let list = fill(channel, all, rules, songs, start, end, &mut luck, look);
    save(conn, &channel.key, day, &list)?;
    Ok(list)
}

// ---------------------------------------------------------------------------------------------
// For the page

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TvShow {
    id: i64,
    name: String,
    kind: String,
    movie: bool,
    any_order: bool,
    episodes: usize,
    seen: usize,
    mode: Mode,
    hidden: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnAir {
    #[serde(flatten)]
    programme: Programme,
    path: String,
    /// "Season 2, episode 5", "Film", "Opening, season 2".
    what: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TvChannel {
    key: String,
    number: i64,
    name: String,
    own: Option<i64>,
    songs: bool,
    /// Put away: only listed for bringing it back.
    off: bool,
    shows: Vec<i64>,
    /// From what's on now to the rest of the day, and into the next.
    on: Vec<OnAir>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tv {
    channels: Vec<TvChannel>,
    shows: Vec<TvShow>,
    /// The computer's clock when it was put together.
    now: f64,
}

fn number_text(n: f64) -> String {
    if n.fract() == 0.0 { format!("{}", n as i64) } else { format!("{n}") }
}

fn what(show: &Show, e: &Episode, song: Option<&str>) -> String {
    let season = e.season.filter(|_| show.episodes.iter().any(|o| o.season != e.season));
    if let Some(song) = song {
        let song = if song == "opening" { "Opening" } else { "Ending" };
        return season.filter(|s| *s > 0).map_or(song.to_string(), |s| format!("{song}, season {s}"));
    }
    if show.movie {
        return "Film".into();
    }
    let number = e.episode.map(|n| match e.episode_end {
        Some(end) => format!("{} and {}", number_text(n), number_text(end)),
        None => number_text(n),
    });
    match (season, number) {
        (Some(0), Some(n)) => format!("Special {n}"),
        (Some(0), None) => "A special".into(),
        (Some(s), Some(n)) => format!("Season {s}, episode {n}"),
        (None, Some(n)) => format!("Episode {n}"),
        (Some(s), None) => format!("Season {s}"),
        (None, None) => "An episode".into(),
    }
}

/// Everything about the TV right now: its channels with what's on, and every show there is.
fn all_of_it(conn: &Connection, now: f64, look: &dyn Fn(&Episode) -> Option<f64>) -> rusqlite::Result<Tv> {
    let shows = shows(conn)?;
    let rules = rules(conn)?;
    let songs = songs(conn)?;
    let today = day_start(conn, 0)?;
    let list = channels(conn, &shows, &rules, &songs, today)?;
    let by_file: HashMap<i64, (&Show, &Episode)> = shows.iter().flat_map(|s| s.episodes.iter().map(move |e| (e.file, (s, e)))).collect();
    let mut out = Vec::new();
    for channel in &list {
        let off = rules.off.contains(&channel.key);
        let mut on = Vec::new();
        if !off {
            let mut listed = plan(conn, channel, &shows, &rules, &songs, today, now, look)?;
            // (Late at night the guide looks into tomorrow. The show that's on all day is another one then.)
            if now > (today + 86_400 - 6 * 3600) as f64 && channel.key != "always" {
                listed.extend(plan(conn, channel, &shows, &rules, &songs, today + 86_400, now, look)?);
            }
            for p in listed.into_iter().filter(|p| p.at + p.len > now - 1800.0) {
                if let Some((show, e)) = by_file.get(&p.file) {
                    on.push(OnAir { path: e.path.clone(), what: what(show, e, p.song.as_deref()), programme: p });
                }
            }
            if !on.iter().any(|p| p.programme.at + p.programme.len > now) {
                // Nothing may be on (a channel of your own whose drive isn't connected).
                on.clear();
            }
        }
        out.push(TvChannel {
            key: channel.key.clone(),
            number: channel.number,
            name: channel.name.clone(),
            own: channel.own,
            songs: channel.style == Style::Songs,
            off,
            shows: channel.shows.clone(),
            on,
        });
    }
    conn.execute("DELETE FROM tv_plan WHERE day < ?1", [today - 3 * 86_400])?;
    let shows = shows
        .iter()
        .map(|s| TvShow {
            id: s.id,
            name: s.name.clone(),
            kind: s.kind.clone(),
            movie: s.movie,
            any_order: s.any_order(),
            episodes: s.episodes.len(),
            seen: s.seen(),
            mode: s.mode(),
            hidden: s.hidden,
        })
        .collect();
    Ok(Tv { channels: out, shows, now })
}

/// It turned out longer or shorter than thought: everything after it moves along.
fn put_right(conn: &Connection, channel: &str, file: i64, at: f64, len: f64) -> rusqlite::Result<()> {
    for back in [0, 1, -1] {
        let day = day_start(conn, 0)? - back * 86_400;
        let Some(mut list) = saved(conn, channel, day)? else { continue };
        let Some(i) = list.iter().position(|p| p.file == file && (p.at - at).abs() < 1.0) else { continue };
        let by = len - list[i].len;
        list[i].len = len;
        for p in &mut list[i + 1..] {
            p.at += by;
        }
        return save(conn, channel, day, &list);
    }
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diary {
    /// The latest first.
    entries: Vec<DiaryEntry>,
    seconds: f64,
    count: i64,
    today: f64,
    /// On the most: the show, and for how long.
    top: Option<(i64, String, f64)>,
    /// The channel that was on the longest.
    channel: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiaryEntry {
    file: i64,
    title: i64,
    name: String,
    what: String,
    at: i64,
    seconds: f64,
}

fn diary(conn: &Connection) -> rusqlite::Result<Diary> {
    let shows = shows_by_file(conn)?;
    let mut stmt = conn.prepare(
        "SELECT g.file_id, f.title_id, t.name, g.started_at, g.seconds FROM tv_log g JOIN files f ON f.id = g.file_id
         JOIN titles t ON t.id = f.title_id ORDER BY g.started_at DESC, g.session DESC LIMIT 300",
    )?;
    let entries = stmt
        .query_map([], |r| {
            let file: i64 = r.get(0)?;
            Ok(DiaryEntry { file, title: r.get(1)?, name: r.get(2)?, what: shows.get(&file).cloned().unwrap_or_default(), at: r.get(3)?, seconds: r.get(4)? })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let mut entries = one_after_another(entries);
    entries.truncate(60);
    let (seconds, count) = conn.query_row("SELECT COALESCE(SUM(seconds), 0), COUNT(CASE WHEN seconds >= 60 THEN 1 END) FROM tv_log", [], |r| Ok((r.get(0)?, r.get(1)?)))?;
    let today = conn.query_row("SELECT COALESCE(SUM(seconds), 0) FROM tv_log WHERE started_at >= ?1", [day_start(conn, 0)?], |r| r.get(0))?;
    let top = conn
        .query_row(
            "SELECT t.id, t.name, SUM(g.seconds) AS s FROM tv_log g JOIN files f ON f.id = g.file_id JOIN titles t ON t.id = f.title_id
             GROUP BY t.id ORDER BY s DESC LIMIT 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    let channel = conn.query_row("SELECT channel FROM tv_log GROUP BY channel ORDER BY SUM(seconds) DESC LIMIT 1", [], |r| r.get(0)).optional()?;
    Ok(Diary { entries, seconds, count, today, top, channel })
}

/// Coming back to the same programme within half an hour is one line in the diary, not two. (Newest first.)
fn one_after_another(entries: Vec<DiaryEntry>) -> Vec<DiaryEntry> {
    let mut out: Vec<DiaryEntry> = Vec::new();
    for e in entries {
        match out.last_mut() {
            Some(later) if later.file == e.file && later.at - (e.at + e.seconds as i64) < 1800 => {
                later.at = e.at;
                later.seconds += e.seconds;
            }
            _ => out.push(e),
        }
    }
    out
}

fn shows_by_file(conn: &Connection) -> rusqlite::Result<HashMap<i64, String>> {
    Ok(shows(conn)?.iter().flat_map(|s| s.episodes.iter().map(move |e| (e.file, what(s, e, None)))).collect())
}

fn write_log(conn: &Connection, session: i64, file: i64, channel: &str, seconds: f64) -> rusqlite::Result<()> {
    if seconds < LOG_FROM {
        return Ok(());
    }
    conn.execute(
        "INSERT INTO tv_log (session, file_id, channel, started_at, seconds) VALUES (?1, ?2, ?3, ?1 / 1000, ?4)
         ON CONFLICT (session, file_id) DO UPDATE SET seconds = MAX(seconds, excluded.seconds)",
        params![session, file, channel, seconds],
    )?;
    Ok(())
}

fn make_channel(conn: &mut Connection, id: Option<i64>, name: &str, shows: &[i64]) -> rusqlite::Result<i64> {
    let tx = conn.transaction()?;
    let id = match id {
        Some(id) => {
            tx.execute("UPDATE tv_channels SET name = ?2 WHERE id = ?1", params![id, name])?;
            tx.execute("DELETE FROM tv_channel_shows WHERE channel_id = ?1", [id])?;
            id
        }
        None => {
            // (Under 10 are the TV's own.)
            tx.execute(
                "INSERT INTO tv_channels (number, name, made_at) SELECT MAX(9, COALESCE(MAX(number), 9)) + 1, ?1, ?2 FROM tv_channels",
                params![name, super::db::now()],
            )?;
            tx.last_insert_rowid()
        }
    };
    for show in shows {
        tx.execute("INSERT OR IGNORE INTO tv_channel_shows (title_id, channel_id) VALUES (?1, ?2)", params![show, id])?;
    }
    tx.commit()?;
    Ok(id)
}

// ---------------------------------------------------------------------------------------------
// Commands

/// Reads how long a file is from what's known about it (`file-info`).
fn lengths(app: &AppHandle) -> impl Fn(&Episode) -> Option<f64> {
    let root: Option<PathBuf> = crate::fileinfo::root(app).ok();
    move |e| {
        let key = crate::thumbnails::video_key_of(&e.path, e.size as u64, e.mtime as u64);
        crate::fileinfo::saved(&root.as_ref()?.join(format!("{key}.json"))).map(|i| i.duration)
    }
}

fn clock() -> f64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0.0, |d| d.as_secs_f64())
}

#[tauri::command]
pub async fn tv_all(app: AppHandle, library: State<'_, Library>) -> Result<Tv, String> {
    let look = lengths(&app);
    let tv = library.with_db(|c| all_of_it(c, clock(), &look))?;
    look_for_songs(&app);
    Ok(tv)
}

#[tauri::command]
pub async fn tv_put_right(library: State<'_, Library>, channel: String, file: i64, at: f64, len: f64) -> Result<(), String> {
    library.with_db(|c| put_right(c, &channel, file, at, len))
}

/// `session`: when it was switched to (Unix time in ms); saved again and again while it's on.
#[tauri::command]
pub async fn tv_log(library: State<'_, Library>, session: i64, file: i64, channel: String, seconds: f64) -> Result<(), String> {
    library.with_db(|c| write_log(c, session, file, &channel, seconds))
}

#[tauri::command]
pub async fn tv_diary(library: State<'_, Library>) -> Result<Diary, String> {
    library.with_db(|c| diary(c))
}

/// Makes a channel, or changes one (`id`). Gives back its id.
#[tauri::command]
pub async fn tv_channel_save(library: State<'_, Library>, id: Option<i64>, name: String, shows: Vec<i64>) -> Result<i64, String> {
    library.with_db(|c| make_channel(c, id, name.trim(), &shows))
}

#[tauri::command]
pub async fn tv_channel_delete(library: State<'_, Library>, id: i64) -> Result<(), String> {
    library.with_db(|c| {
        c.execute("DELETE FROM tv_plan WHERE channel = ?1", [format!("own:{id}")])?;
        c.execute("DELETE FROM tv_channels WHERE id = ?1", [id]).map(drop)
    })
}

// ---------------------------------------------------------------------------------------------
// The openings and endings, for their channel

/// One episode of every season is enough: which ones still have to be looked at.
fn songs_to_find(conn: &Connection) -> rusqlite::Result<Vec<(i64, String, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.path, f.size FROM files f JOIN titles t ON t.id = f.title_id JOIN libraries l ON l.id = t.library_id
         JOIN seasons s ON s.id = f.season_id
         WHERE f.present = 1 AND f.role = 'episode' AND l.online = 1 AND l.removed_at IS NULL AND COALESCE(t.kind, l.kind) = 'anime'
           AND s.number > 0 AND f.episode_end IS NULL
           AND f.id IN (
             SELECT id FROM (SELECT f2.id, ROW_NUMBER() OVER (PARTITION BY f2.season_id ORDER BY COALESCE(w.watched, 0) DESC, ABS(COALESCE(f2.episode, 0) - 3), f2.sort) AS n
                             FROM files f2 LEFT JOIN watch w ON w.file_id = f2.id WHERE f2.present = 1 AND f2.role = 'episode') WHERE n <= 2)
           AND NOT EXISTS (SELECT 1 FROM tv_songs g WHERE g.file_id = f.id AND g.size = f.size)",
    )?;
    let found = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect();
    found
}

fn keep_songs(conn: &Connection, file: i64, size: i64, songs: &Songs) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO tv_songs (file_id, size, json) VALUES (?1, ?2, ?3)",
        params![file, size, serde_json::to_string(songs).unwrap_or_default()],
    )?;
    Ok(())
}

/// Looks for them in the background, a file at a time with a pause in between, once the TV is used.
fn look_for_songs(app: &AppHandle) {
    static BUSY: AtomicBool = AtomicBool::new(false);
    if BUSY.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("tv-songs".into()).spawn(move || {
        let library = app.state::<Library>();
        let todo = library.with_db(|c| songs_to_find(c)).unwrap_or_default();
        let mut found = 0;
        if let (false, Some(libmpv)) = (todo.is_empty(), crate::player::find_libmpv(&app)) {
            for (file, path, size) in todo {
                if let Some(songs) = songs_in(&app, &libmpv, file, &path) {
                    found += usize::from(songs != Songs::default());
                    let _ = library.with_db(|c| keep_songs(c, file, size, &songs));
                }
                std::thread::sleep(std::time::Duration::from_millis(400));
            }
        }
        if found > 0 {
            let _ = app.emit("tv:changed", serde_json::json!({}));
        }
        BUSY.store(false, Ordering::SeqCst);
    });
}

/// None: the file couldn't be opened (looked at again next time).
fn songs_in(app: &AppHandle, libmpv: &Path, file: i64, path: &str) -> Option<Songs> {
    let (duration, chapters) = crate::fileinfo::chapters(libmpv, path)?;
    let skips = crate::skips::known_skips(app, file, duration, &chapters);
    // (One that isn't sure is fine here: at worst a scene is on for a minute and a half.)
    Some(Songs { opening: skips.intro.map(|s| (s.from, s.to)), ending: skips.credits.map(|s| (s.from, s.to)) })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::db;

    /// Show 1: an anime, 12 episodes, 1 to 6 seen. 2: an anime not started. 3: a funny cartoon, never watched.
    /// 4: a film that was seen. 5: a film that wasn't.
    fn setup() -> Connection {
        let conn = db::open(Path::new(":memory:")).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'X:', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at, kind) VALUES
               (1, 1, 'a', 0, 'Seen a bit', '', 0, 'anime'), (2, 1, 'b', 0, 'Not started', '', 0, 'anime'),
               (3, 1, 'c', 0, 'Funny', '', 0, 'shows'), (4, 1, 'd', 1, 'Old film', '', 0, 'movies'), (5, 1, 'e', 1, 'New film', '', 0, 'movies');
             INSERT INTO title_meta (title_id, provider, genres, updated_at) VALUES (3, 'tmdb', '[\"Animation\",\"Comedy\"]', 0);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES
               (10, 1, 's1', 1, '', 1), (11, 1, 's2', 2, '', 2), (20, 2, 's1', 1, '', 1), (30, 3, 's1', 1, '', 1);",
        )
        .unwrap();
        let file = |id: i64, title: i64, season: Option<i64>, episode: Option<i64>| {
            conn.execute(
                "INSERT INTO files (id, library_id, title_id, season_id, path, size, mtime, role, episode, sort, added_at)
                 VALUES (?1, 1, ?2, ?3, 'p' || ?1, 1, 1, ?5, ?4, ?1, 0)",
                params![id, title, season, episode, if season.is_some() { "episode" } else { "movie" }],
            )
            .unwrap();
        };
        for i in 1..=12 {
            file(100 + i, 1, Some(if i <= 6 { 10 } else { 11 }), Some(if i <= 6 { i } else { i - 6 }));
            file(200 + i, 2, Some(20), Some(i));
            file(300 + i, 3, Some(30), Some(i));
        }
        file(400, 4, None, None);
        file(500, 5, None, None);
        for id in (101..=106).chain([400]) {
            conn.execute("INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES (?1, 0, 1300, 1, 1)", [id]).unwrap();
        }
        conn
    }

    fn at_noon(conn: &Connection) -> f64 {
        day_start(conn, 0).unwrap() as f64 + 7.0 * 3600.0
    }

    fn channel<'a>(tv: &'a Tv, key: &str) -> &'a TvChannel {
        tv.channels.iter().find(|c| c.key == key).unwrap_or_else(|| panic!("no channel {key}"))
    }

    fn files(c: &TvChannel) -> HashSet<i64> {
        c.on.iter().map(|p| p.programme.file).collect()
    }

    #[test]
    fn nothing_unseen_unless_told() {
        let conn = setup();
        let tv = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        let on = files(channel(&tv, "all"));
        assert!(on.iter().all(|f| (101..=106).contains(f) || *f == 201 || (301..=312).contains(f) || *f == 400), "{on:?}");
        assert!(on.iter().any(|f| (301..=312).contains(f)));
        // No taste of what wasn't started, and nothing of what was taken off.
        conn.execute_batch(
            "INSERT INTO settings (key, value) VALUES ('ui.tvRules', '{\"first\":\"no\"}'), ('ui.tvShow.3', '\"off\"'), ('ui.tvShow.5', '\"all\"');",
        )
        .unwrap();
        let tv = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        let now = at_noon(&conn);
        let on: HashSet<i64> = channel(&tv, "all").on.iter().filter(|p| p.programme.at > now).map(|p| p.programme.file).collect();
        assert!(on.iter().all(|f| (101..=106).contains(f) || *f == 400 || *f == 500), "{on:?}");
        assert!(on.contains(&500), "seen elsewhere");
    }

    #[test]
    fn one_after_the_other_all_day_and_the_same_for_everybody() {
        let conn = setup();
        let now = at_noon(&conn);
        let first = all_of_it(&conn, now, &|_| None).unwrap();
        let again = all_of_it(&conn, now + 60.0, &|_| None).unwrap();
        for c in &first.channels {
            let same: Vec<&Programme> = channel(&again, &c.key).on.iter().map(|p| &p.programme).collect();
            assert_eq!(c.on.iter().map(|p| &p.programme).collect::<Vec<_>>(), same, "{}", c.key);
            for w in c.on.windows(2) {
                let (a, b) = (&w[0].programme, &w[1].programme);
                assert!((a.at + a.len - b.at).abs() < 0.01, "a gap on {}", c.key);
            }
            let last = &c.on.last().unwrap().programme;
            assert!(last.at + last.len >= (day_start(&conn, 0).unwrap() + 86_400) as f64);
            assert!(c.on[0].programme.at <= now);
        }
        // Never the same show twice in a row.
        assert!(channel(&first, "all").on.windows(2).all(|w| w[0].programme.title != w[1].programme.title));
    }

    #[test]
    fn the_next_day_follows_on() {
        let conn = setup();
        let day = day_start(&conn, 0).unwrap();
        let today = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        let late = all_of_it(&conn, (day + 86_400 - 3600) as f64, &|_| None).unwrap();
        let list = &channel(&late, "all").on;
        assert!(list.windows(2).all(|w| (w[0].programme.at + w[0].programme.len - w[1].programme.at).abs() < 0.01));
        assert!(list.last().unwrap().programme.at > (day + 86_400) as f64);
        assert_eq!(channel(&today, "all").on.last().map(|p| p.programme.file), list.iter().rfind(|p| p.programme.at < (day + 86_400) as f64).map(|p| p.programme.file));
    }

    #[test]
    fn whats_on_stays_on_when_things_change() {
        let conn = setup();
        let now = at_noon(&conn);
        let before = all_of_it(&conn, now, &|_| None).unwrap();
        let on = |tv: &Tv| channel(tv, "all").on.iter().find(|p| p.programme.at <= now && p.programme.at + p.programme.len > now).unwrap().programme.clone();
        let current = on(&before);
        // Something else goes away.
        let gone = if current.title == 3 { 1 } else { 3 };
        conn.execute("UPDATE titles SET present = 0 WHERE id = ?1", [gone]).unwrap();
        let after = all_of_it(&conn, now, &|_| None).unwrap();
        assert_eq!(on(&after), current);
        assert!(channel(&after, "all").on.iter().all(|p| p.programme.title != gone || p.programme.at + p.programme.len <= now));
    }

    #[test]
    fn a_wrong_guess_is_put_right() {
        let conn = setup();
        let now = at_noon(&conn);
        let tv = all_of_it(&conn, now, &|_| None).unwrap();
        let list = &channel(&tv, "all").on;
        let i = list.iter().position(|p| p.programme.at + p.programme.len > now).unwrap();
        let (p, next) = (&list[i].programme, &list[i + 1].programme);
        put_right(&conn, "all", p.file, p.at, p.len + 100.0).unwrap();
        let after = all_of_it(&conn, now, &|_| None).unwrap();
        let moved = channel(&after, "all").on.iter().find(|q| q.programme.file == next.file && q.programme.at > now).unwrap();
        assert!((moved.programme.at - next.at - 100.0).abs() < 0.01);
    }

    #[test]
    fn a_channel_of_your_own() {
        let mut conn = setup();
        let id = make_channel(&mut conn, None, "Mine", &[3]).unwrap();
        let second = make_channel(&mut conn, None, "Other", &[1, 4]).unwrap();
        let tv = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        assert_eq!((channel(&tv, &format!("own:{id}")).number, channel(&tv, &format!("own:{second}")).number), (10, 11));
        assert!(channel(&tv, &format!("own:{id}")).on.iter().all(|p| p.programme.title == 3));
        make_channel(&mut conn, Some(id), "Mine now", &[4]).unwrap();
        let tv = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        let c = channel(&tv, &format!("own:{id}"));
        assert_eq!((c.name.as_str(), c.number), ("Mine now", 10));
        assert!(c.on.iter().filter(|p| p.programme.at > at_noon(&conn)).all(|p| p.programme.title == 4));
    }

    #[test]
    fn songs_one_after_the_other() {
        let conn = setup();
        conn.execute_batch(
            "INSERT INTO settings (key, value) VALUES ('ui.tvRules', '{\"eps\":\"new\"}');
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (21, 2, 's2', 2, '', 2);
             UPDATE files SET season_id = 21 WHERE id IN (207, 208);",
        )
        .unwrap();
        for f in [101, 102, 107, 201, 207] {
            keep_songs(&conn, f, 1, &Songs { opening: Some((60.0, 150.0)), ending: Some((1200.0, 1290.0)) }).unwrap();
        }
        let tv = all_of_it(&conn, at_noon(&conn), &|_| None).unwrap();
        let c = channel(&tv, "openings");
        assert!(c.songs && c.on.iter().all(|p| p.programme.len == 90.0 && p.programme.song.is_some()));
        // (Two episodes of a season have the same song: only one of them is on.)
        assert_eq!(files(c).len(), 4);
        assert!(c.on.windows(2).all(|w| (w[0].programme.file, &w[0].programme.song) != (w[1].programme.file, &w[1].programme.song)));
        assert!(c.on.iter().any(|p| p.what == "Opening, season 2"));
    }

    #[test]
    fn the_diary_is_the_tvs_own() {
        let conn = setup();
        write_log(&conn, 1_000_000, 101, "all", 2.0).unwrap();
        write_log(&conn, 2_000_000, 101, "all", 90.0).unwrap();
        write_log(&conn, 2_000_000, 101, "all", 120.0).unwrap();
        write_log(&conn, 3_000_000, 400, "films", 30.0).unwrap();
        let d = diary(&conn).unwrap();
        assert_eq!((d.entries.len(), d.seconds, d.count), (2, 150.0, 1));
        assert_eq!((d.entries[0].what.as_str(), d.entries[1].what.as_str()), ("Film", "Season 1, episode 1"));
        assert_eq!(d.top.map(|t| t.0), Some(1));
        // Back to the same one a few minutes later: still one line. A day later: another one.
        write_log(&conn, 3_200_000, 400, "films", 50.0).unwrap();
        write_log(&conn, 90_000_000, 400, "films", 70.0).unwrap();
        let d = diary(&conn).unwrap();
        assert_eq!(d.entries.iter().map(|e| (e.at, e.seconds)).collect::<Vec<_>>(), [(90_000, 70.0), (3_000, 80.0), (2_000, 120.0)]);
        let others: i64 = conn.query_row("SELECT (SELECT COUNT(*) FROM watch_log) + (SELECT COUNT(*) FROM viewings)", [], |r| r.get(0)).unwrap();
        assert_eq!(others, 0);
        assert_eq!(conn.query_row("SELECT updated_at FROM watch WHERE file_id = 101", [], |r| r.get::<_, i64>(0)).unwrap(), 1);
    }

    /// `TV_DB` = a *copy* of library.db (its TV tables are written to): prints what would be on.
    #[test]
    #[ignore]
    fn tv_in_a_real_library() {
        let conn = db::open(Path::new(&std::env::var("TV_DB").expect("TV_DB"))).unwrap();
        let started = std::time::Instant::now();
        let tv = all_of_it(&conn, clock(), &|_| None).unwrap();
        println!("{:?} for {} shows", started.elapsed(), tv.shows.len());
        for c in &tv.channels {
            println!("{:>2} {} ({} shows, {} on)", c.number, c.name, c.shows.len(), c.on.len());
            for p in c.on.iter().take(6) {
                println!("     {:>5.0} min  {}: {}", p.programme.len / 60.0, tv.shows.iter().find(|s| s.id == p.programme.title).unwrap().name, p.what);
            }
        }
    }
}
