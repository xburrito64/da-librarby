//! Where a video's opening and ending are, for the "Skip intro" / "Skip credits" buttons and for skipping
//! the opening by itself. Sources, most trusted first:
//!   1. chapters named like one ("Opening", "ED"),
//!   2. nameless chapters exactly as long as an opening, in the right part of the video,
//!   3. what sounds the same in the episodes around it (openings.rs), for the opening,
//!   4. the community's list (AniSkip, https://api.aniskip.com), for anime matched on AniList.
//!
//! Times on the list were taken from other releases, so they only count when the video is as long, or when
//! this video's own chapters agree. "Sure" (may be skipped without asking) needs a name, two that
//! agree, or a minute and more heard in two episodes.

use std::sync::{LazyLock, Mutex};
use std::time::Duration;

use regex::Regex;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::library::Library;
use crate::metadata::{store, USER_AGENT};
use crate::openings::{self, Stretch, WithDb};

/// Off: the list is never asked.
const SETTING: &str = "ui.aniskip";

/// An opening or ending is 1:30, give or take what's cut around it.
const LENGTH: std::ops::RangeInclusive<f64> = 84.0..=96.0;
/// An opening starts in the first part of the video, an ending in the last.
const OPENING_BEFORE: f64 = 0.35;
const ENDING_AFTER: f64 = 0.6;
/// A time on the list this close to a chapter mark means that mark.
const SNAP: f64 = 3.0;
/// The same release, or one cut the same: its times fit as they are.
const SAME_LENGTH: f64 = 2.5;
/// Another cut of the episode: only with this video's own chapters agreeing.
const LIKE_LENGTH: f64 = 45.0;
/// What follows an opening (a title card) often sounds the same too: a chapter mark this far before the end
/// of what was heard is the real end.
const HEARD_OVER: f64 = 12.0;
/// This much of the same sound in two episodes is an opening for sure.
const HEARD_SURE: f64 = openings::SURE;

/// Nothing on the list yet: asked again after this long. What was found stays good for longer.
const ASK_AGAIN_EMPTY: i64 = 14 * 86_400;
const ASK_AGAIN_FOUND: i64 = 180 * 86_400;

#[derive(Debug, Clone, Deserialize)]
pub struct Chapter {
    pub title: Option<String>,
    pub time: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Named,
    Length,
    Sound,
    Community,
    /// Two of them agree.
    Both,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Skip {
    pub from: f64,
    pub to: f64,
    /// Sure enough to skip without asking.
    pub sure: bool,
    pub source: Source,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Skips {
    pub intro: Option<Skip>,
    pub credits: Option<Skip>,
}

/// An entry of the community's list.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Known {
    /// "op", "ed", "mixed-op", "mixed-ed"
    pub kind: String,
    pub from: f64,
    pub to: f64,
    /// How long the video was it was taken from.
    pub length: f64,
}

struct Part<'a> {
    title: &'a str,
    from: f64,
    to: f64,
}

static OPENING: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(op|opening|op song|opening song|opening theme|theme song|main titles?)\s*\d*\b").unwrap());
static ENDING: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^(ed|ending|ending song|ending theme|end credits|closing credits|credits|outro)\s*\d*\b").unwrap());
/// A chapter's name that says nothing: "", "Chapter 3", "00:01:30.090", "3".
static NAMELESS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)^\s*((chapter|kapitel|part)?\s*\d*|[\d:.,]+)\s*$").unwrap());

/// Finds the opening and the ending of a video.
pub fn find(chapters: &[Chapter], duration: f64, known: &[Known], heard: Option<Stretch>) -> Skips {
    if duration < 60.0 {
        return Skips::default();
    }
    let parts: Vec<Part> = chapters
        .iter()
        .enumerate()
        .map(|(i, c)| Part {
            title: c.title.as_deref().unwrap_or("").trim(),
            from: c.time,
            to: chapters.get(i + 1).map_or(duration, |n| n.time),
        })
        .collect();
    Skips {
        intro: one(&parts, duration, known, heard, true),
        // One that runs to the very end leaves nothing to skip to: the next-episode card is there then.
        credits: one(&parts, duration, known, None, false).filter(|s| s.to < duration - 5.0),
    }
}

fn one(parts: &[Part], duration: f64, known: &[Known], heard: Option<Stretch>, opening: bool) -> Option<Skip> {
    let name = if opening { &OPENING } else { &ENDING };
    let in_place = |from: f64| if opening { from < duration * OPENING_BEFORE } else { from > duration * ENDING_AFTER };

    // (Too long to be one: labelled wrongly, and a lot of story would be skipped.)
    let named = parts.iter().filter(|p| name.is_match(p.title) && (5.0..=200.0).contains(&(p.to - p.from)));
    // (The last one named like an ending: "Credits" may come after "Ending".)
    let named = if opening { named.min_by(|a, b| a.from.total_cmp(&b.from)) } else { named.max_by(|a, b| a.from.total_cmp(&b.from)) };
    if let Some(p) = named {
        let length = p.to - p.from;
        return Some(Skip { from: p.from, to: p.to, sure: length >= 20.0, source: Source::Named });
    }

    let mut by_length: Vec<&Part> =
        parts.iter().filter(|p| NAMELESS.is_match(p.title) && LENGTH.contains(&(p.to - p.from)) && in_place(p.from)).collect();
    let listed: Vec<Skip> = known
        .iter()
        .filter(|k| k.kind.ends_with(if opening { "op" } else { "ed" }) && in_place(k.from) && (20.0..=200.0).contains(&(k.to - k.from)))
        .filter_map(|k| fit(k, parts, duration))
        .collect();
    if let Some(mut found) = heard.map(|h| hear(h, parts)) {
        let same = |from: f64, to: f64| (from - found.from).abs() <= 6.0 && (to - found.to).abs() <= HEARD_OVER;
        if let Some(p) = by_length.iter().find(|p| same(p.from, p.to)) {
            found = Skip { from: p.from, to: p.to, sure: true, source: Source::Both };
        } else if listed.iter().any(|s| same(s.from, s.to)) {
            found = Skip { sure: true, source: Source::Both, ..found };
        }
        return Some(found);
    }
    if let Some(found) = listed.iter().find(|s| s.sure) {
        return Some(found.clone());
    }
    // Two chapters that could be it: only the list can tell which.
    if by_length.len() == 1 {
        let p = by_length.remove(0);
        return Some(Skip { from: p.from, to: p.to, sure: false, source: Source::Length });
    }
    listed.into_iter().next()
}

/// What was heard, with its edges on the chapter marks close to them.
fn hear(h: Stretch, parts: &[Part]) -> Skip {
    let nearest = |t: f64, before: f64| {
        parts.iter().map(|p| p.from).filter(|m| (t - before..=t + SNAP).contains(m)).min_by(|a, b| (a - t).abs().total_cmp(&(b - t).abs())).unwrap_or(t)
    };
    let from = if h.from < 1.0 { 0.0 } else { nearest(h.from, SNAP) };
    let to = nearest(h.to, HEARD_OVER);
    Skip { from, to, sure: h.to - h.from >= HEARD_SURE, source: Source::Sound }
}

/// An entry of the list, placed in this video. None when nothing says it fits.
fn fit(k: &Known, parts: &[Part], duration: f64) -> Option<Skip> {
    let apart = (k.length - duration).abs();
    if apart > LIKE_LENGTH {
        return None;
    }
    // One of this video's chapters is this long and about there: that's the one.
    let slack = SNAP + apart;
    let chapter = parts
        .iter()
        .filter(|p| (p.from - k.from).abs() <= slack && (p.to - k.to).abs() <= slack && ((p.to - p.from) - (k.to - k.from)).abs() <= SNAP * 2.0)
        .min_by(|a, b| (a.from - k.from).abs().total_cmp(&(b.from - k.from).abs()));
    if let Some(p) = chapter {
        return Some(Skip { from: p.from, to: p.to, sure: true, source: Source::Both });
    }
    if apart > SAME_LENGTH {
        return None;
    }
    let to_mark = |t: f64| {
        parts.iter().map(|p| p.from).filter(|m| (m - t).abs() <= SNAP).min_by(|a, b| (a - t).abs().total_cmp(&(b - t).abs())).unwrap_or(t)
    };
    let (from, to) = (to_mark(k.from), to_mark(k.to).min(duration));
    (to - from >= 20.0).then_some(Skip { from: from.max(0.0), to, sure: false, source: Source::Community })
}

// ---------------------------------------------------------------------------------------------
// The community's list

fn cached(conn: &Connection, provider: &str, id: &str) -> rusqlite::Result<Option<(String, i64)>> {
    conn.query_row(
        "SELECT json, CAST(strftime('%s', 'now') AS INTEGER) - fetched_at FROM provider_cache WHERE provider = ?1 AND id = ?2",
        [provider, id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .optional()
}

fn keep(conn: &Connection, provider: &str, id: &str, json: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO provider_cache (provider, id, json, fetched_at) VALUES (?1, ?2, ?3, CAST(strftime('%s', 'now') AS INTEGER))",
        params![provider, id, json],
    )?;
    Ok(())
}

/// Which episode of which AniList entry a file is.
fn anilist_episode(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<(i64, i64)>> {
    conn.query_row(
        "SELECT fm.provider_id, fm.provider_episode FROM files f JOIN file_meta fm ON fm.file_id = f.id
         JOIN title_meta tm ON tm.title_id = f.title_id
         WHERE f.id = ?1 AND f.role = 'episode' AND f.episode_end IS NULL AND tm.provider = 'anilist' AND tm.fallback = 0",
        [file_id],
        |r| Ok((r.get::<_, Option<String>>(0)?, r.get::<_, Option<i64>>(1)?)),
    )
    .optional()
    .map(|row| row.and_then(|(id, episode)| Some((id?.parse().ok()?, episode?))))
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(12)))
        .http_status_as_error(false)
        .user_agent(USER_AGENT)
        .build()
        .into()
}

/// The entry's number on MyAnimeList, which the list goes by. Ok(None): it has none.
fn ask_mal_id(anilist: i64) -> Result<Option<i64>, String> {
    let body = json!({ "query": "query ($id: Int) { Media(id: $id) { idMal } }", "variables": { "id": anilist } });
    let mut answer = agent().post("https://graphql.anilist.co").header("Accept", "application/json").send_json(&body).map_err(|e| e.to_string())?;
    if !answer.status().is_success() {
        return Err(format!("AniList answered {}", answer.status()));
    }
    let value: Value = answer.body_mut().read_json().map_err(|e| e.to_string())?;
    Ok(value["data"]["Media"]["idMal"].as_i64())
}

/// What the list has for an episode (nothing is an answer too).
fn ask_list(mal: i64, episode: i64) -> Result<Vec<Known>, String> {
    let url = format!(
        "https://api.aniskip.com/v2/skip-times/{mal}/{episode}?types[]=op&types[]=ed&types[]=mixed-op&types[]=mixed-ed&episodeLength=0"
    );
    let mut answer = agent().get(&url).call().map_err(|e| e.to_string())?;
    // (404 is how it says "nothing known".)
    if answer.status().as_u16() == 404 {
        return Ok(Vec::new());
    }
    if !answer.status().is_success() {
        return Err(format!("AniSkip answered {}", answer.status()));
    }
    let value: Value = answer.body_mut().read_json().map_err(|e| e.to_string())?;
    Ok(read_list(&value))
}

fn read_list(value: &Value) -> Vec<Known> {
    value["results"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|r| {
            Some(Known {
                kind: r["skipType"].as_str()?.to_string(),
                from: r["interval"]["startTime"].as_f64()?,
                to: r["interval"]["endTime"].as_f64()?,
                length: r["episodeLength"].as_f64()?,
            })
        })
        .collect()
}

/// The list's entries for a file: from before, or (with `ask`) asked for now. `with_db` is only held for
/// the moments the database is needed, never while waiting for an answer.
fn known(with_db: WithDb, file_id: i64, ask: bool) -> Result<Vec<Known>, String> {
    let mut entry = None;
    let mut mal: Option<Option<i64>> = None;
    let mut listed: Option<(String, i64)> = None;
    with_db(&mut |c| {
        if store::setting(c, SETTING)?.as_deref() == Some("false") {
            return Ok(());
        }
        entry = anilist_episode(c, file_id)?;
        if let Some((anilist, episode)) = entry {
            mal = cached(c, "mal", &anilist.to_string())?.and_then(|(json, _)| serde_json::from_str(&json).ok());
            if let Some(Some(mal)) = mal {
                listed = cached(c, "aniskip", &format!("{mal}/{episode}"))?;
            }
        }
        Ok(())
    })?;
    let Some((anilist, episode)) = entry else { return Ok(Vec::new()) };
    let before: Option<(Vec<Known>, i64)> = listed.and_then(|(json, age)| Some((serde_json::from_str(&json).ok()?, age)));
    let fresh = before.as_ref().is_some_and(|(k, age)| *age < if k.is_empty() { ASK_AGAIN_EMPTY } else { ASK_AGAIN_FOUND });
    let before = before.map(|b| b.0).unwrap_or_default();
    if fresh || !ask || mal == Some(None) {
        return Ok(before);
    }

    // One question at a time, however quickly episodes are gone through.
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _guard = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let mal = match mal.flatten() {
        Some(id) => id,
        None => {
            let found = ask_mal_id(anilist)?;
            with_db(&mut |c| keep(c, "mal", &anilist.to_string(), &serde_json::to_string(&found).unwrap_or_default()))?;
            let Some(id) = found else { return Ok(before) };
            id
        }
    };
    let list = ask_list(mal, episode)?;
    with_db(&mut |c| keep(c, "aniskip", &format!("{mal}/{episode}"), &serde_json::to_string(&list).unwrap_or_default()))?;
    Ok(list)
}

/// Where the opening and ending of a file are. Without `ask` only what's known already is used, so the
/// answer is there right away.
#[tauri::command]
pub async fn player_skips(app: AppHandle, file_id: i64, duration: f64, chapters: Vec<Chapter>, ask: bool) -> Result<Skips, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let library = app.state::<Library>();
        let list = known(&|work| library.with_db(|c| work(c)), file_id, ask).unwrap_or_else(|e| {
            eprintln!("asking for skip times failed: {e}");
            Vec::new()
        });
        let heard = library.with_db(|c| openings::known(c, file_id)).unwrap_or_default();
        find(&chapters, duration, &list, heard)
    })
    .await
    .map_err(|e| e.to_string())
}

/// The same from what's known already, for the TV's channel of openings.
pub fn known_skips(app: &AppHandle, file_id: i64, duration: f64, chapters: &[Chapter]) -> Skips {
    let library = app.state::<Library>();
    let list = known(&|work| library.with_db(|c| work(c)), file_id, false).unwrap_or_default();
    let heard = library.with_db(|c| openings::known(c, file_id)).unwrap_or_default();
    find(chapters, duration, &list, heard)
}

/// Asks about the next episode ahead of time, so its answer is there when it starts.
#[tauri::command]
pub async fn player_skips_ahead(app: AppHandle, file_id: i64) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let library = app.state::<Library>();
        let _ = known(&|work| library.with_db(|c| work(c)), file_id, true);
    })
    .await;
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chapters(list: &[(&str, f64)]) -> Vec<Chapter> {
        list.iter().map(|(t, time)| Chapter { title: Some(t.to_string()), time: *time }).collect()
    }

    fn op(from: f64, to: f64, length: f64) -> Known {
        Known { kind: "op".into(), from, to, length }
    }

    #[test]
    fn a_named_chapter_is_it() {
        let c = chapters(&[("Prologue", 0.0), ("Opening", 60.0), ("Part A", 150.0), ("ED1", 1300.0), ("Preview", 1390.0)]);
        let found = find(&c, 1420.0, &[], None);
        assert_eq!(found.intro, Some(Skip { from: 60.0, to: 150.0, sure: true, source: Source::Named }));
        assert_eq!(found.credits, Some(Skip { from: 1300.0, to: 1390.0, sure: true, source: Source::Named }));
        // A scene before the opening is often called "Intro": that's not one to skip.
        // Nor is one labelled wrongly, with a third of the episode in it.
        let c = chapters(&[("Prologue", 0.0), ("Opening", 90.0), ("Part B", 556.0)]);
        assert_eq!(find(&c, 1465.0, &[], None), Skips::default());
        let c = chapters(&[("Intro", 0.0), ("Episode", 90.0)]);
        assert_eq!(find(&c, 1420.0, &[], None), Skips::default());
    }

    #[test]
    fn a_nameless_chapter_as_long_as_an_opening() {
        let c = chapters(&[("Chapter 1", 0.0), ("Chapter 2", 45.0), ("Chapter 3", 135.0), ("Chapter 4", 700.0), ("Chapter 5", 1310.0), ("Chapter 6", 1400.0)]);
        let found = find(&c, 1420.0, &[], None);
        assert_eq!(found.intro.as_ref().map(|s| (s.from, s.to, s.sure)), Some((45.0, 135.0, false)));
        assert_eq!(found.credits.as_ref().map(|s| (s.from, s.to, s.sure)), Some((1310.0, 1400.0, false)));
        // A scene with a name isn't one, however long it is.
        assert_eq!(find(&chapters(&[("The storm", 0.0), ("The ship", 90.0)]), 1420.0, &[], None), Skips::default());
        // Two that could be it: the list tells which, and then it's sure.
        let c = chapters(&[("", 0.0), ("", 90.0), ("", 180.0), ("", 700.0)]);
        assert_eq!(find(&c, 1420.0, &[], None).intro, None);
        assert_eq!(find(&c, 1420.0, &[op(91.0, 181.0, 1421.0)], None).intro, Some(Skip { from: 90.0, to: 180.0, sure: true, source: Source::Both }));
    }

    #[test]
    fn the_list_counts_only_for_a_video_as_long() {
        assert_eq!(
            find(&[], 1420.0, &[op(30.0, 120.0, 1421.0)], None).intro,
            Some(Skip { from: 30.0, to: 120.0, sure: false, source: Source::Community })
        );
        assert_eq!(find(&[], 1420.0, &[op(30.0, 120.0, 1440.0)], None).intro, None);
        // Cut differently, but a chapter of the same length is about there.
        let c = chapters(&[("", 0.0), ("", 45.0), ("", 145.0)]);
        assert_eq!(find(&c, 1420.0, &[op(30.0, 130.0, 1440.0)], None).intro, Some(Skip { from: 45.0, to: 145.0, sure: true, source: Source::Both }));
        // An opening played at the end of a last episode isn't at the start.
        assert_eq!(find(&[], 1420.0, &[op(1200.0, 1290.0, 1420.0)], None).intro, None);
    }

    #[test]
    fn what_was_heard() {
        let heard = |from, to| Some(Stretch { from, to });
        // No chapters, no list: a donghua's opening of 76 seconds.
        assert_eq!(find(&[], 2016.0, &[], heard(0.2, 75.8)).intro, Some(Skip { from: 0.0, to: 75.8, sure: true, source: Source::Sound }));
        assert!(!find(&[], 1420.0, &[], heard(10.0, 40.0)).intro.unwrap().sure);
        // The title card after it sounds the same too: the chapter knows where the opening ends.
        let c = chapters(&[("", 0.0), ("", 100.0), ("", 700.0)]);
        assert_eq!(find(&c, 1417.0, &[], heard(0.0, 104.6)).intro.map(|s| (s.from, s.to)), Some((0.0, 100.0)));
        // Two agree.
        let c = chapters(&[("", 0.0), ("", 45.0), ("", 135.0)]);
        assert_eq!(find(&c, 1417.0, &[], heard(46.0, 142.0)).intro, Some(Skip { from: 45.0, to: 135.0, sure: true, source: Source::Both }));
        // A name still counts most.
        let c = chapters(&[("", 0.0), ("Opening", 45.0), ("", 135.0)]);
        assert_eq!(find(&c, 1417.0, &[], heard(200.0, 290.0)).intro.unwrap().source, Source::Named);
    }

    #[test]
    fn an_ending_to_the_very_end_needs_no_button() {
        let ed = Known { kind: "ed".into(), from: 1330.0, to: 1420.0, length: 1420.0 };
        assert_eq!(find(&[], 1420.0, &[ed], None).credits, None);
    }

    #[test]
    fn reading_the_answer() {
        let v = json!({ "found": true, "results": [{ "interval": { "startTime": 1, "endTime": 91.5 }, "skipType": "op", "episodeLength": 1429.2 }] });
        assert_eq!(read_list(&v), vec![op(1.0, 91.5, 1429.2)]);
        assert!(read_list(&json!({ "found": false, "results": [] })).is_empty());
    }

    /// How often an opening is found. Run with: SKIPS_DB=<copy of library.db> cargo test skips_in_a_real_library
    /// -- --ignored --nocapture   (asks AniList and AniSkip; needs ffprobe; the copy keeps the answers)
    #[test]
    #[ignore]
    fn skips_in_a_real_library() {
        let Ok(path) = std::env::var("SKIPS_DB") else { return };
        let per_show: usize = std::env::var("SKIPS_EACH").ok().and_then(|n| n.parse().ok()).unwrap_or(8);
        let conn = Mutex::new(Connection::open(path).unwrap());
        let libmpv = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("lib/libmpv-2.dll");
        let prints = std::env::temp_dir().join("da-librarby-prints");
        let files: Vec<(String, i64, String, String)> = {
            let c = conn.lock().unwrap();
            let mut stmt = c
                .prepare(
                    "SELECT t.name, f.id, f.path, COALESCE('S' || s.number, '') || 'E' || CAST(f.episode AS INTEGER) FROM files f JOIN titles t ON t.id = f.title_id
                     JOIN title_meta tm ON tm.title_id = t.id JOIN libraries l ON l.id = f.library_id LEFT JOIN seasons s ON s.id = f.season_id
                     WHERE f.present = 1 AND l.online = 1 AND f.role = 'episode' AND tm.provider = 'anilist' AND s.number IS NOT NULL AND COALESCE(s.number, 1) <> 0
                     ORDER BY t.name, s.sort, f.sort",
                )
                .unwrap();
            let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))).unwrap();
            rows.collect::<rusqlite::Result<_>>().unwrap()
        };
        let mut shows: Vec<(String, Vec<_>)> = Vec::new();
        for f in files {
            match shows.last_mut().filter(|s| s.0 == f.0) {
                Some(s) => s.1.push(f),
                None => shows.push((f.0.clone(), vec![f])),
            }
        }
        let (mut all, mut found_in) = (0, 0);
        for (show, list) in shows {
            let step = (list.len() / per_show).max(1);
            let (mut lines, mut hits, mut n) = (String::new(), 0, 0);
            for (_, id, path, code) in list.iter().step_by(step).take(per_show) {
                let out = std::process::Command::new("ffprobe")
                    .args(["-v", "error", "-show_entries", "format=duration:chapter=start_time:chapter_tags=title", "-show_chapters", "-of", "json", path])
                    .output()
                    .unwrap();
                let v: Value = serde_json::from_slice(&out.stdout).unwrap_or_default();
                let duration = v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).unwrap_or(0.0);
                let chapters: Vec<Chapter> = v["chapters"].as_array().into_iter().flatten()
                    .map(|c| Chapter { title: c["tags"]["title"].as_str().map(String::from), time: c["start_time"].as_str().and_then(|t| t.parse().ok()).unwrap_or(0.0) })
                    .collect();
                let list = known(&|work| work(&conn.lock().unwrap()).map_err(|e| e.to_string()), *id, true).unwrap_or_else(|e| { println!("  {e}"); vec![] });
                if !find(&chapters, duration, &list, None).intro.is_some_and(|s| s.sure) {
                    let _ = openings::look_for(&|work| work(&conn.lock().unwrap()).map_err(|e| e.to_string()), &libmpv, &prints, *id);
                }
                let heard = openings::known(&conn.lock().unwrap(), *id).unwrap();
                let s = find(&chapters, duration, &list, heard);
                n += 1;
                hits += s.intro.is_some() as usize;
                let show = |s: &Option<Skip>| s.as_ref().map_or("-".into(), |s| format!("{:.0}-{:.0} {:?}{}", s.from, s.to, s.source, if s.sure { "!" } else { "" }));
                let raw: Vec<String> = list.iter().map(|k| format!("{} {:.0}-{:.0}/{:.0}", k.kind, k.from, k.to, k.length)).collect();
                lines += &format!("  {code:8} {duration:6.0}s ch{:<2} op {:22} ed {:24} list {}\n", chapters.len(), show(&s.intro), show(&s.credits), raw.join(", "));
            }
            println!("{show}: {hits}/{n}\n{lines}");
            all += n;
            found_in += hits;
        }
        println!("openings found in {found_in} of {all}");
    }
}
