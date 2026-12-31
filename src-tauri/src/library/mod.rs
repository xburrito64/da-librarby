//! The media library: which folders to scan, the database of what's in them, and
//! background rescans.
//!
//! Events sent to the frontend:
//!   `library:scan`    { running, library }   while scans run / when they finish
//!   `library:changed` {}                     after a scan changed the database
//!   `library:moved`   [db::Moved]            shows found again somewhere else, their history with them

pub mod asleep;
pub mod backup;
pub mod db;
pub mod drives;
pub mod filler;
pub mod parse;
pub mod rating;
pub mod rounds;
pub mod scan;
pub mod tv;
pub mod watch;
pub mod watcher;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rusqlite::Connection;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager, State};

use scan::LibraryKind;

pub struct Library {
    db: Mutex<Connection>,
    queue: Mutex<ScanQueue>,
    /// Where downloaded artwork lives (kept out of the roaming profile).
    pub images_dir: PathBuf,
}

#[derive(Default)]
struct ScanQueue {
    running: bool,
    pending: BTreeSet<i64>,
}

impl Library {
    pub fn open(app: &AppHandle) -> Result<Self, String> {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        // A new version may change the tables: a copy of how they are first.
        if let Err(e) = backup::before_update(&dir.join("library.db"), &dir.join("safety-copies")) {
            eprintln!("safety copy before updating failed: {e}");
        }
        let conn = db::open(&dir.join("library.db")).map_err(|e| e.to_string())?;
        let images_dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("images");
        Ok(Self { db: Mutex::new(conn), queue: Mutex::new(ScanQueue::default()), images_dir })
    }

    pub(crate) fn with_db<T>(&self, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Result<T, String> {
        let mut conn = self.db.lock().unwrap();
        f(&mut conn).map_err(|e| e.to_string())
    }
}

/// Queues libraries for a rescan (all of them if `ids` is None) and starts the
/// background scanner if it isn't already running.
pub fn request_scan(app: &AppHandle, ids: Option<Vec<i64>>) {
    let library = app.state::<Library>();
    let ids = match ids {
        Some(ids) => ids,
        None => match library.with_db(|c| db::libraries(c)) {
            Ok(libs) => libs.into_iter().map(|l| l.id).collect(),
            Err(_) => return,
        },
    };
    let start = {
        let mut queue = library.queue.lock().unwrap();
        queue.pending.extend(ids);
        !std::mem::replace(&mut queue.running, true)
    };
    if start {
        let app = app.clone();
        std::thread::Builder::new()
            .name("library-scan".into())
            .spawn(move || run_scans(app))
            .expect("failed to spawn library scan thread");
    }
}

fn run_scans(app: AppHandle) {
    let library = app.state::<Library>();
    let mut changed = false;
    loop {
        let next = {
            let mut queue = library.queue.lock().unwrap();
            let next = queue.pending.pop_first();
            if next.is_none() {
                queue.running = false;
            }
            next
        };
        let Some(id) = next else { break };
        let Ok(Some(lib)) = library.with_db(|c| db::library(c, id)) else { continue };
        let lib = find_again(&library, lib);
        let _ = app.emit("library:scan", json!({ "running": true, "library": lib.path }));

        // Reading the folders happens without holding the database, so the interface stays responsive.
        let volume = drives::serial_of(&lib.path);
        let scanned = scan::scan_library(Path::new(&lib.path), lib.kind).and_then(|titles| {
            // Another drive that only got this one's letter: this one isn't connected. (Unless some of
            // it is there: the drive was replaced, or its files were put back after it was wiped.)
            let other = lib.volume.is_some() && volume.is_some() && lib.volume != volume;
            if other && !library.with_db(|c| db::knows_any(c, id, &titles)).unwrap_or(true) {
                return Err(std::io::Error::new(std::io::ErrorKind::NotFound, "another drive"));
            }
            Ok(titles)
        });
        match scanned {
            Ok(mut titles) => match library.with_db(|c| {
                // Extras found to be specials stay specials.
                scan::promote_specials(&mut titles, &db::promoted_specials(c)?);
                if volume.is_some() && volume != lib.volume {
                    db::set_volume(c, id, volume.as_deref())?;
                }
                db::apply_scan(c, id, &titles)
            }) {
                Ok(stats) => {
                    let told: Vec<&db::Moved> = stats.moved.iter().filter(|m| m.history).collect();
                    if !told.is_empty() {
                        let _ = app.emit("library:moved", &told);
                    }
                    changed |= stats.changed();
                    if stats.changed() {
                        let _ = app.emit("library:changed", json!({}));
                    }
                }
                Err(e) => eprintln!("saving scan of {} failed: {e}", lib.path),
            },
            Err(_) => {
                // Drive disconnected or folder gone: keep everything, just mark it offline.
                if lib.online {
                    let _ = library.with_db(|c| db::set_online(c, id, false));
                    let _ = app.emit("library:changed", json!({}));
                }
            }
        }
    }
    refresh_filler(&library, changed);
    let _ = app.emit("library:scan", json!({ "running": false, "library": null }));
    crate::metadata::request(&app, None);
}

/// A library whose drive isn't where it was: the same drive may be there under another letter.
fn find_again(library: &Library, lib: db::Library) -> db::Library {
    let Some(serial) = lib.volume.clone() else { return lib };
    if drives::serial_of(&lib.path).as_ref() == Some(&serial) {
        return lib;
    }
    let Some(path) = drives::find_again(&lib.path, &serial) else { return lib };
    match library.with_db(|c| db::move_library(c, lib.id, &path)) {
        Ok(true) => db::Library { path, ..lib },
        Ok(false) => lib,
        Err(e) => {
            eprintln!("following {} to {path} failed: {e}", lib.path);
            lib
        }
    }
}

/// Bumped when the filler list or how it's matched changes, so the marks are worked out again.
const FILLER_VERSION: &str = "1";

fn refresh_filler(library: &Library, changed: bool) {
    let known = library.with_db(|c| crate::metadata::store::setting(c, "filler_version")).ok().flatten();
    if !changed && known.as_deref() == Some(FILLER_VERSION) {
        return;
    }
    let done = library.with_db(|c| {
        filler::refresh_all(c)?;
        crate::metadata::store::set_setting(c, "filler_version", Some(FILLER_VERSION))
    });
    if let Err(e) = done {
        eprintln!("working out filler failed: {e}");
    }
}

// ---------------------------------------------------------------------------------------------
// Commands

#[tauri::command]
pub async fn library_list(library: State<'_, Library>) -> Result<Vec<db::Library>, String> {
    library.with_db(|c| db::libraries(c))
}

#[tauri::command]
pub async fn library_add(
    app: AppHandle,
    library: State<'_, Library>,
    path: String,
    kind: LibraryKind,
) -> Result<Vec<db::Library>, String> {
    let path = normalize(&path);
    // (One set aside comes back even while its drive is away: it shows once that's connected.)
    let aside = library.with_db(|c| db::folder_history(c, true))?.iter().any(|f| f.path.eq_ignore_ascii_case(&path));
    if !aside && !Path::new(&path).is_dir() {
        return Err(format!("{path} is not a folder that can be opened."));
    }
    let existing = library.with_db(|c| db::libraries(c))?;
    for lib in &existing {
        if contains(&lib.path, &path) || contains(&path, &lib.path) {
            return Err(format!("{path} overlaps with the library folder {}.", lib.path));
        }
    }
    let id = library.with_db(|c| db::add_library(c, &path, kind))?;
    request_scan(&app, Some(vec![id]));
    library.with_db(|c| db::libraries(c))
}

#[tauri::command]
pub async fn library_remove(
    app: AppHandle,
    library: State<'_, Library>,
    id: i64,
) -> Result<Vec<db::Library>, String> {
    library.with_db(|c| db::set_library_aside(c, id))?;
    let _ = app.emit("library:changed", json!({}));
    library.with_db(|c| db::libraries(c))
}

/// What hangs on the folders in use, or (`aside`) on those set aside.
#[tauri::command]
pub async fn library_history(library: State<'_, Library>, aside: bool) -> Result<Vec<db::FolderHistory>, String> {
    library.with_db(|c| db::folder_history(c, aside))
}

/// Forgets a folder that was set aside, for good.
#[tauri::command]
pub async fn library_forget(library: State<'_, Library>, id: i64) -> Result<(), String> {
    library.with_db(|c| db::forget_library(c, id))
}

/// The answer to "is this the same show as before?".
#[tauri::command]
pub async fn history_answer(app: AppHandle, library: State<'_, Library>, old_title: i64, new_title: i64, yes: bool) -> Result<(), String> {
    library.with_db(|c| db::answer_offer(c, old_title, new_title, yes))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Marks episodes as "filler" or "story" by hand (None: back to the list).
#[tauri::command]
pub async fn filler_mark(app: AppHandle, library: State<'_, Library>, file_ids: Vec<i64>, kind: Option<String>) -> Result<(), String> {
    let kind = kind.filter(|k| k == "filler" || k == "story");
    library.with_db(|c| filler::set_by_hand(c, &file_ids, kind.as_deref()))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// What to do with a show's filler: "skip", "watch", or None (ask when it comes up).
#[tauri::command]
pub async fn filler_choose(app: AppHandle, library: State<'_, Library>, title_id: i64, mode: Option<String>) -> Result<(), String> {
    let mode = mode.filter(|m| m == "skip" || m == "watch");
    library.with_db(|c| filler::set_choice(c, title_id, mode.as_deref()))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// The filler starting at this file, if it's worth asking about.
#[tauri::command]
pub async fn filler_ahead(library: State<'_, Library>, file_id: i64) -> Result<Option<watch::FillerAhead>, String> {
    library.with_db(|c| watch::filler_ahead(c, &library.images_dir, file_id))
}

/// The app came to the front: look for new files (at most once a minute).
#[tauri::command]
pub async fn library_focused(app: AppHandle) -> Result<(), String> {
    watcher::window_focused(&app);
    Ok(())
}

#[tauri::command]
pub async fn library_rescan(app: AppHandle) -> Result<(), String> {
    request_scan(&app, None);
    Ok(())
}

#[tauri::command]
pub async fn library_scanning(library: State<'_, Library>) -> Result<bool, String> {
    Ok(library.queue.lock().unwrap().running)
}

#[tauri::command]
pub async fn library_titles(library: State<'_, Library>) -> Result<Vec<db::TitleSummary>, String> {
    library.with_db(|c| db::titles(c, &library.images_dir))
}

#[tauri::command]
pub async fn library_title(library: State<'_, Library>, id: i64) -> Result<Option<db::TitleDetail>, String> {
    library.with_db(|c| db::title_detail(c, id, &library.images_dir))
}

/// Everything needed to play a file, including where it was stopped last time.
#[tauri::command]
pub async fn watch_item(library: State<'_, Library>, file_id: i64) -> Result<Option<watch::PlayItem>, String> {
    library.with_db(|c| watch::play_item(c, &library.images_dir, file_id))
}

/// Rates a show or movie ("title"), a season or an episode ("file"); `score` 10..=100, None takes
/// the rating away.
#[tauri::command]
pub async fn rating_set(app: AppHandle, library: State<'_, Library>, kind: String, id: i64, score: Option<i64>) -> Result<(), String> {
    if !rating::KINDS.contains(&kind.as_str()) {
        return Err(format!("can't rate a {kind}"));
    }
    library.with_db(|c| rating::set_rating(c, &kind, id, score))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Things finished lately and not rated yet ("How was it?").
#[tauri::command]
pub async fn rating_notes(library: State<'_, Library>) -> Result<Vec<rating::RatingNote>, String> {
    library.with_db(|c| rating::notes(c, &library.images_dir))
}

/// "Not now" on a "How was it?" note.
#[tauri::command]
pub async fn rating_dismiss(library: State<'_, Library>, kind: String, id: i64) -> Result<(), String> {
    library.with_db(|c| rating::dismiss(c, &kind, id))
}

/// How much and when a file was watched (for a movie's page).
#[tauri::command]
pub async fn watch_file(library: State<'_, Library>, file_id: i64) -> Result<watch::FileWatch, String> {
    library.with_db(|c| watch::file_watch(c, file_id))
}

/// The episode that plays after this one.
#[tauri::command]
pub async fn watch_next(library: State<'_, Library>, file_id: i64) -> Result<Option<watch::PlayItem>, String> {
    library.with_db(|c| match watch::next_file(c, file_id)? {
        Some((next, passed)) => Ok(watch::play_item(c, &library.images_dir, next)?.map(|item| watch::PlayItem { passed, ..item })),
        None => Ok(None),
    })
}

/// Saves how far a file has been played. `done` = playback of it just stopped, so the
/// library screens refresh (continue watching, progress bars).
#[tauri::command]
pub async fn watch_save(
    app: AppHandle,
    library: State<'_, Library>,
    file_id: i64,
    position: f64,
    duration: f64,
    done: bool,
    session: Option<i64>,
) -> Result<(), String> {
    let finished = library.with_db(|c| watch::save_progress(c, file_id, position, duration, session))?;
    if finished {
        // The last episode of a season: the library celebrates when it's next on screen.
        if let Ok(Some(season)) = library.with_db(|c| watch::finished_season(c, file_id)) {
            let _ = app.emit("library:finished", season);
        }
    }
    if done || finished {
        let _ = app.emit("library:changed", json!({}));
    }
    Ok(())
}

/// Takes back what played while nobody was watching.
#[tauri::command]
pub async fn watch_undo(app: AppHandle, library: State<'_, Library>, slept: Vec<asleep::Slept>) -> Result<(), String> {
    library.with_db(|c| asleep::undo(c, &slept))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Seconds since the mouse, the keyboard or a controller was last touched.
#[tauri::command]
pub fn idle_seconds() -> f64 {
    asleep::idle_seconds().min(crate::controller::idle_seconds())
}

#[tauri::command]
pub async fn watch_set(app: AppHandle, library: State<'_, Library>, file_ids: Vec<i64>, watched: bool) -> Result<(), String> {
    library.with_db(|c| watch::set_watched(c, &file_ids, watched))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

#[tauri::command]
pub async fn library_search(library: State<'_, Library>, query: String) -> Result<db::SearchResults, String> {
    library.with_db(|c| db::search(c, &library.images_dir, &query))
}

/// Someone from a cast (or who made something), and everything of theirs that's here.
#[tauri::command]
pub async fn library_person(library: State<'_, Library>, name: String) -> Result<Option<db::Someone>, String> {
    library.with_db(|c| db::person(c, &library.images_dir, &name))
}

#[tauri::command]
pub async fn watch_set_title(app: AppHandle, library: State<'_, Library>, title_id: i64, watched: bool) -> Result<(), String> {
    library.with_db(|c| watch::set_title_watched(c, title_id, watched))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Watches a show again from the start, as a round of its own. False if it isn't all watched yet.
#[tauri::command]
pub async fn watch_again(app: AppHandle, library: State<'_, Library>, title_id: i64) -> Result<bool, String> {
    let started = library.with_db(|c| rounds::start(c, title_id))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(started)
}

/// Leaves that round: the show counts as watched, as it was.
#[tauri::command]
pub async fn watch_not_again(app: AppHandle, library: State<'_, Library>, title_id: i64) -> Result<(), String> {
    library.with_db(|c| rounds::stop(c, title_id))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Puts a show or movie on My List, or takes it off.
#[tauri::command]
pub async fn library_list_set(app: AppHandle, library: State<'_, Library>, title_id: i64, on: bool) -> Result<(), String> {
    library.with_db(|c| db::set_listed(c, title_id, on))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Picks the wide picture an anime shows (AniList's or TMDB's), or lets the app decide (None).
#[tauri::command]
pub async fn library_banner_set(app: AppHandle, library: State<'_, Library>, title_id: i64, source: Option<String>) -> Result<(), String> {
    let source = source.filter(|s| s == "anilist" || s == "tmdb");
    library.with_db(|c| db::set_banner_choice(c, title_id, source.as_deref()))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// Removes a show from "continue watching" (until something of it is watched again).
#[tauri::command]
pub async fn watch_hide(app: AppHandle, library: State<'_, Library>, title_id: i64) -> Result<(), String> {
    library.with_db(|c| watch::hide_from_continue(c, title_id))?;
    let _ = app.emit("library:changed", json!({}));
    Ok(())
}

/// What the watch-time page adds up.
#[tauri::command]
pub async fn watch_stats(library: State<'_, Library>) -> Result<watch::WatchStats, String> {
    library.with_db(|c| watch::stats(c))
}

#[tauri::command]
pub async fn watch_continue(library: State<'_, Library>) -> Result<Vec<watch::ContinueItem>, String> {
    library.with_db(|c| watch::continue_watching(c, &library.images_dir))
}

/// "f:/Anime/" -> "F:\Anime"
fn normalize(path: &str) -> String {
    let p: PathBuf = path.replace('/', "\\").into();
    let mut s = p.to_string_lossy().trim_end_matches('\\').to_string();
    if s.len() == 2 && s.ends_with(':') {
        s.push('\\'); // keep drive roots as "F:\"
    } else if s.len() > 2 && s.get(1..2) == Some(":") && s.get(2..3) != Some("\\") {
        // "H:Cartoons" means "wherever drive H: last was" to Windows; it's meant as "H:\Cartoons".
        s.insert(2, '\\');
    }
    if let Some(first) = s.get(..1) {
        if s.get(1..2) == Some(":") {
            s = first.to_uppercase() + &s[1..];
        }
    }
    s
}

/// True if `inner` is `outer` or inside it.
fn contains(outer: &str, inner: &str) -> bool {
    let (o, i) = (outer.to_lowercase(), inner.to_lowercase());
    let o = o.trim_end_matches('\\');
    i == o || i.starts_with(&format!("{o}\\"))
}

#[cfg(test)]
mod path_tests {
    use super::normalize;

    #[test]
    fn folder_paths() {
        assert_eq!(normalize("f:/Anime/"), r"F:\Anime");
        assert_eq!(normalize("H:"), r"H:\");
        assert_eq!(normalize(r"H:\"), r"H:\");
        assert_eq!(normalize("H:Cartoons"), r"H:\Cartoons");
    }
}
