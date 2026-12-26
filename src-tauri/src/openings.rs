//! Finds an opening by ear: the part near the start that sounds the same in two episodes of a season.
//! Works without chapters and without anyone having written it down, for anime and cartoons alike.
//!
//! Each episode's first minutes are turned into a "sound print" (how loud each of 24 pitch bands is, five
//! times a second) by a hidden mpv that writes the sound to a small file as fast as it can read it. Two
//! prints are laid over each other at every shift; the longest stretch that agrees is the opening.
//! Prints are kept (`<app data>/sound-prints`), what was found is in `provider_cache` ('sound', file id).

use std::collections::VecDeque;
use std::f32::consts::PI;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};

use crate::library::Library;
use crate::mpv::{Event, Mpv};
use crate::player::find_libmpv;
use crate::thumbnails::video_key;

/// How much of an episode is listened to. An opening that starts later is missed.
const LISTEN: f64 = 420.0;
const RATE: usize = 8000;
/// Prints a second.
const FPS: usize = 5;
const WINDOW: usize = 2048;
const BANDS: usize = 24;
/// The band from about 30 to 780 Hz, where tunes and voices are and small differences in sound quality aren't.
const FIRST_BIN: usize = 8;
const BINS_PER_BAND: usize = 8;

/// Alike enough (0 = nothing in common, 1 = the same), over four seconds.
const ALIKE: f32 = 0.6;
const OVER: usize = 4 * FPS;
/// ...and over the whole stretch.
const ALIKE_ALL: f32 = 0.75;
const SHORTEST: f64 = 20.0;
const LONGEST: f64 = 170.0;
/// This much of the same sound in two episodes is an opening for sure. Less: other episodes are asked too
/// (one of the two may start in the middle of it).
pub const SURE: f64 = 60.0;
/// A short one only counts near the start: further in, it's music the show uses more than once.
const SHORT: f64 = 45.0;
const SHORT_BEFORE: f64 = 120.0;
/// Quieter than this is silence, which sounds the same everywhere: it's left out (share of full loudness).
const SILENCE: f32 = 0.001;

/// Prints kept.
const KEEP: usize = 80;

type Frame = [f32; BANDS];

/// Marks a moment both are silent in.
const BOTH_QUIET: f32 = -9.0;

/// A stretch of a video, in seconds.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Stretch {
    pub from: f64,
    pub to: f64,
}

impl Stretch {
    fn length(&self) -> f64 {
        self.to - self.from
    }
}

// ---------------------------------------------------------------------------------------------
// Listening

/// In-place FFT (length a power of two).
fn fft(re: &mut [f32], im: &mut [f32]) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let step = -2.0 * PI / len as f32;
        for k in 0..len / 2 {
            let (s, c) = (step * k as f32).sin_cos();
            let mut i = k;
            while i < n {
                let m = i + len / 2;
                let (tr, ti) = (re[m] * c - im[m] * s, re[m] * s + im[m] * c);
                (re[m], im[m]) = (re[i] - tr, im[i] - ti);
                re[i] += tr;
                im[i] += ti;
                i += len;
            }
        }
        len *= 2;
    }
}

/// The print of a piece of mono sound at `RATE`.
fn print_of(samples: &[i16]) -> Vec<Frame> {
    let hop = RATE / FPS;
    if samples.len() < WINDOW {
        return Vec::new();
    }
    let window: Vec<f32> = (0..WINDOW).map(|i| 0.5 - 0.5 * (2.0 * PI * i as f32 / WINDOW as f32).cos()).collect();
    let (mut re, mut im) = (vec![0f32; WINDOW], vec![0f32; WINDOW]);
    let mut silent = Vec::new();
    let mut frames: Vec<Frame> = (0..=(samples.len() - WINDOW) / hop)
        .map(|k| {
            let piece = &samples[k * hop..k * hop + WINDOW];
            let loud = (piece.iter().map(|&s| (s as f32 / 32768.0).powi(2)).sum::<f32>() / WINDOW as f32).sqrt();
            silent.push(loud < SILENCE);
            for i in 0..WINDOW {
                re[i] = piece[i] as f32 / 32768.0 * window[i];
                im[i] = 0.0;
            }
            fft(&mut re, &mut im);
            std::array::from_fn(|b| {
                let bins = FIRST_BIN + b * BINS_PER_BAND..FIRST_BIN + (b + 1) * BINS_PER_BAND;
                (bins.map(|i| (re[i] * re[i] + im[i] * im[i]).sqrt()).sum::<f32>() / BINS_PER_BAND as f32 + 2e-4).ln()
            })
        })
        .collect();
    let sounding = silent.iter().filter(|s| !**s).count().max(1) as f32;
    // What every moment has in common says nothing; what's left is compared by its shape, not its loudness.
    for b in 0..BANDS {
        let mean = frames.iter().zip(&silent).filter(|(_, s)| !**s).map(|(f, _)| f[b]).sum::<f32>() / sounding;
        frames.iter_mut().for_each(|f| f[b] -= mean);
    }
    for (f, silent) in frames.iter_mut().zip(silent) {
        if silent {
            *f = [0.0; BANDS];
            continue;
        }
        let size = f.iter().map(|v| v * v).sum::<f32>().sqrt() + 1e-6;
        f.iter_mut().for_each(|v| *v /= size);
    }
    frames
}

/// Listens to the start of a video.
fn listen(libmpv: &Path, video: &str, wav: &Path) -> Result<Vec<Frame>, String> {
    let options: Vec<(&str, String)> = [
        ("config", "no".to_string()),
        ("terminal", "no".into()),
        ("idle", "yes".into()),
        ("vid", "no".into()),
        ("sid", "no".into()),
        ("aid", "1".into()),
        ("audio-display", "no".into()),
        ("ao", "pcm".into()),
        ("ao-pcm-file", wav.to_string_lossy().into_owned()),
        ("ao-pcm-waveheader", "no".into()),
        ("audio-channels", "mono".into()),
        ("audio-samplerate", RATE.to_string()),
        ("audio-format", "s16".into()),
        ("end", LISTEN.to_string()),
        ("sub-auto", "no".into()),
        ("audio-file-auto", "no".into()),
    ]
    .into_iter()
    .collect();
    let mpv = Mpv::new(libmpv, &options)?;
    mpv.command(&["loadfile", video])?;
    let started = std::time::Instant::now();
    let ended = loop {
        match mpv.wait_event(1.0) {
            Event::EndFile { error: None, .. } => break Ok(()),
            Event::EndFile { error: Some(e), .. } => break Err(e),
            Event::Shutdown => break Err("mpv closed".into()),
            _ if started.elapsed().as_secs() > 120 => break Err("took too long".into()),
            _ => {}
        }
    };
    drop(mpv);
    let bytes = fs::read(wav);
    let _ = fs::remove_file(wav);
    ended?;
    let samples: Vec<i16> = bytes.map_err(|e| e.to_string())?.as_chunks::<2>().0.iter().map(|b| i16::from_le_bytes(*b)).collect();
    Ok(print_of(&samples))
}

/// The print of a video, from before or listened to now.
fn print_for(libmpv: &Path, folder: &Path, video: &str) -> Result<Vec<Frame>, String> {
    let kept = folder.join(format!("{}.print", video_key(Path::new(video))));
    if let Ok(bytes) = fs::read(&kept) {
        if !bytes.is_empty() && bytes.len().is_multiple_of(BANDS) {
            return Ok(bytes.as_chunks::<BANDS>().0.iter().map(|f| f.map(|b| b as i8 as f32 / 127.0)).collect());
        }
    }
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let print = listen(libmpv, video, &folder.join("listening.pcm"))?;
    let bytes: Vec<u8> = print.iter().flatten().map(|v| (v * 127.0).round() as i8 as u8).collect();
    let _ = fs::write(&kept, bytes);
    tidy(folder);
    Ok(print)
}

/// Keeps the newest prints.
fn tidy(folder: &Path) {
    let Ok(entries) = fs::read_dir(folder) else { return };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = entries
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "print"))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    files.sort_unstable_by_key(|f| std::cmp::Reverse(f.0));
    for (_, path) in files.into_iter().skip(KEEP) {
        let _ = fs::remove_file(path);
    }
}

// ---------------------------------------------------------------------------------------------
// Comparing

/// The longest stretch that sounds the same in both, with where it is in each.
fn common(a: &[Frame], b: &[Frame]) -> Option<(Stretch, Stretch)> {
    if a.len() < OVER || b.len() < OVER {
        return None;
    }
    let silent = |f: &[Frame]| f.iter().map(|f| f.iter().all(|v| *v == 0.0)).collect::<Vec<bool>>();
    let (quiet_a, quiet_b) = (silent(a), silent(b));
    // Silence in both neither speaks for it nor against it: a tune may hold its breath.
    let alike = |i: usize, j: usize| if quiet_a[i] && quiet_b[j] { BOTH_QUIET } else { a[i].iter().zip(&b[j]).map(|(x, y)| x * y).sum::<f32>() };
    let mut best: Option<(usize, usize, usize)> = None; // start in a, start in b, length
    let mut row = Vec::new();
    for shift in -(a.len() as isize - OVER as isize)..=(b.len() as isize - OVER as isize) {
        let (i0, j0) = ((-shift).max(0) as usize, shift.max(0) as usize);
        let n = (a.len() - i0).min(b.len() - j0);
        if best.is_some_and(|(.., len)| n <= len) {
            continue;
        }
        row.clear();
        row.extend((0..n).map(|k| alike(i0 + k, j0 + k)));
        let worth = |v: f32| if v == BOTH_QUIET { (0.0, 0) } else { (v, 1) };
        let (mut sum, mut heard) = row[..OVER].iter().fold((0.0, 0), |(s, n), &v| (s + worth(v).0, n + worth(v).1));
        let mut from: Option<usize> = None;
        for k in 0..=n - OVER {
            if k > 0 {
                let (new, old) = (worth(row[k + OVER - 1]), worth(row[k - 1]));
                sum += new.0 - old.0;
                heard = heard + new.1 - old.1;
            }
            // (Hardly anything to hear: whatever it was before.)
            let good = if heard < FPS { from.is_some() } else { sum > ALIKE * heard as f32 };
            if good && from.is_none() {
                from = Some(k);
            }
            if let Some(s) = from.filter(|_| !good || k == n - OVER) {
                let len = k - s + OVER;
                if best.is_none_or(|(.., l)| len > l) {
                    // The four seconds reach over the edges: cut back to where it really agrees.
                    let near = |k: usize| {
                        let (sum, heard) = row[k.saturating_sub(2)..(k + 3).min(n)].iter().fold((0.0, 0), |(s, n), &v| (s + worth(v).0, n + worth(v).1));
                        if heard == 0 { 0.0 } else { sum / heard as f32 }
                    };
                    let mut e = s + len;
                    let mut s = s;
                    while s < e && near(s) < ALIKE {
                        s += 1;
                    }
                    while e > s && near(e - 1) < ALIKE {
                        e -= 1;
                    }
                    let (sum, heard) = row[s..e].iter().fold((0.0, 0), |(s, n), &v| (s + worth(v).0, n + worth(v).1));
                    // Silence doesn't count: enough of it has to be something heard.
                    let sure = heard as f64 >= SHORTEST * FPS as f64 && sum >= ALIKE_ALL * heard as f32;
                    if sure && best.is_none_or(|(.., l)| e - s > l) {
                        best = Some((i0 + s, j0 + s, e - s));
                    }
                }
                from = None;
            }
        }
    }
    let (i, j, len) = best?;
    let at = |k: usize| k as f64 / FPS as f64;
    let length = at(len);
    let late = length < SHORT && at(i).max(at(j)) > SHORT_BEFORE;
    (!late && (SHORTEST..=LONGEST).contains(&length)).then(|| (Stretch { from: at(i), to: at(i + len) }, Stretch { from: at(j), to: at(j + len) }))
}

// ---------------------------------------------------------------------------------------------
// What's known about a file

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Heard {
    /// The video's size: a replaced file is listened to again.
    size: i64,
    found: Option<Stretch>,
    /// Compared with these.
    #[serde(default)]
    tried: Vec<i64>,
}

fn heard(conn: &Connection, file_id: i64) -> rusqlite::Result<Heard> {
    let size: i64 = conn.query_row("SELECT size FROM files WHERE id = ?1", [file_id], |r| r.get(0)).optional()?.unwrap_or(0);
    let json: Option<String> =
        conn.query_row("SELECT json FROM provider_cache WHERE provider = 'sound' AND id = ?1", [file_id.to_string()], |r| r.get(0)).optional()?;
    let known: Option<Heard> = json.and_then(|j| serde_json::from_str(&j).ok()).filter(|h: &Heard| h.size == size);
    Ok(known.unwrap_or(Heard { size, ..Heard::default() }))
}

fn remember(conn: &Connection, file_id: i64, heard: &Heard) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO provider_cache (provider, id, json, fetched_at) VALUES ('sound', ?1, ?2, CAST(strftime('%s', 'now') AS INTEGER))",
        params![file_id.to_string(), serde_json::to_string(heard).unwrap_or_default()],
    )?;
    Ok(())
}

/// The opening heard in a file before.
pub fn known(conn: &Connection, file_id: i64) -> rusqlite::Result<Option<Stretch>> {
    Ok(heard(conn, file_id)?.found)
}

/// An episode: its file id and path.
type Episode = (i64, String);

/// The episodes to compare one with, nearest first (openings change now and then), and the one after it.
fn neighbours(conn: &Connection, file_id: i64) -> rusqlite::Result<(Vec<Episode>, Option<i64>)> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.path FROM files f JOIN files me ON me.id = ?1
         WHERE f.title_id = me.title_id AND f.season_id IS me.season_id AND f.role = 'episode' AND me.role = 'episode' AND f.present = 1
         ORDER BY f.sort",
    )?;
    let all: Vec<Episode> = stmt.query_map([file_id], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
    let Some(at) = all.iter().position(|f| f.0 == file_id) else { return Ok((Vec::new(), None)) };
    let near = [1isize, -1, 2, -2].iter().filter_map(|d| all.get(usize::try_from(at as isize + d).ok()?).cloned()).collect();
    Ok((near, all.get(at + 1).map(|f| f.0)))
}

/// Lends the database for a moment: it's never held while waiting for a file or an answer.
pub type WithDb<'a> = &'a dyn Fn(&mut dyn FnMut(&Connection) -> rusqlite::Result<()>) -> Result<(), String>;

/// Listens for a file's opening, unless it's known. True when it was found now.
pub fn look_for(with_db: WithDb, libmpv: &Path, folder: &Path, file_id: i64) -> Result<bool, String> {
    let (mut mine, mut near, mut path) = (Heard::default(), Vec::new(), None);
    with_db(&mut |c| {
        mine = heard(c, file_id)?;
        near = neighbours(c, file_id)?.0;
        path = c.query_row("SELECT path FROM files WHERE id = ?1", [file_id], |r| r.get::<_, String>(0)).optional()?;
        Ok(())
    })?;
    let sure = |h: &Heard| h.found.is_some_and(|f| f.length() >= SURE);
    let longer = |new: Stretch, old: Option<Stretch>| old.is_none_or(|old| new.length() > old.length());
    let Some(path) = path.filter(|_| !sure(&mine)) else { return Ok(false) };
    let mut news = false;
    for (other, other_path) in near {
        if mine.tried.contains(&other) {
            continue;
        }
        let found = common(&print_for(libmpv, folder, &path)?, &print_for(libmpv, folder, &other_path)?);
        with_db(&mut |c| {
            let mut theirs = heard(c, other)?;
            if let Some((here, there)) = found {
                if longer(here, mine.found) {
                    mine.found = Some(here);
                    news = true;
                }
                if longer(there, theirs.found) {
                    theirs.found = Some(there);
                }
            }
            mine.tried.push(other);
            theirs.tried.push(file_id);
            remember(c, file_id, &mine)?;
            remember(c, other, &theirs)
        })?;
        if sure(&mine) {
            break;
        }
    }
    Ok(news)
}

// ---------------------------------------------------------------------------------------------
// The worker

#[derive(Default)]
pub struct Listener {
    wanted: Arc<Mutex<(VecDeque<i64>, bool)>>,
}

/// Listens for the opening of a file and the one after it, in the background. `player:heard` { fileId }
/// follows when it's found.
#[tauri::command]
pub async fn player_listen(app: AppHandle, file_id: i64) -> Result<(), String> {
    let next = app.state::<Library>().with_db(|c| Ok(neighbours(c, file_id)?.1))?;
    let wanted = app.state::<Listener>().wanted.clone();
    {
        let mut w = wanted.lock().unwrap();
        // Only what's playing now matters.
        w.0 = std::iter::once(file_id).chain(next).collect();
        if std::mem::replace(&mut w.1, true) {
            return Ok(());
        }
    }
    let Some(libmpv) = find_libmpv(&app) else { return Ok(()) };
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("sound-prints");
    std::thread::Builder::new()
        .name("openings".into())
        .spawn(move || loop {
            let id = {
                let mut w = wanted.lock().unwrap();
                let id = w.0.pop_front();
                w.1 = id.is_some();
                id
            };
            let Some(id) = id else { break };
            let library = app.state::<Library>();
            match look_for(&|work| library.with_db(|c| work(c)), &libmpv, &folder, id) {
                Ok(true) => drop(app.emit("player:heard", json!({ "fileId": id }))),
                Ok(false) => {}
                Err(e) => eprintln!("listening for an opening failed: {e}"),
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A tune no other seed has, a new note every fifth of a second.
    fn tune(seed: u32, seconds: f64) -> Vec<i16> {
        let mut x = seed.wrapping_mul(2_654_435_761) | 1;
        let mut out = Vec::new();
        for _ in 0..(seconds * 5.0) as usize {
            let mut next = || {
                x ^= x << 13;
                x ^= x >> 17;
                x ^= x << 5;
                60.0 + (x % 640) as f32
            };
            let (f, g) = (next(), next());
            out.extend((0..RATE / 5).map(|i| {
                let t = i as f32 / RATE as f32 * 2.0 * PI;
                (((f * t).sin() + (g * t).sin()) * 6000.0) as i16
            }));
        }
        out
    }

    fn episode(parts: &[(u32, f64)]) -> Vec<Frame> {
        print_of(&parts.iter().flat_map(|&(seed, s)| tune(seed, s)).collect::<Vec<_>>())
    }

    #[test]
    fn the_part_both_have() {
        let (a, b) = (episode(&[(1, 30.0), (99, 76.0), (2, 60.0)]), episode(&[(99, 76.0), (3, 90.0)]));
        let (here, there) = common(&a, &b).unwrap();
        assert!((here.from - 30.0).abs() < 1.0 && (here.to - 106.0).abs() < 1.0, "{here:?}");
        assert!(there.from < 1.0 && (there.to - 76.0).abs() < 1.0, "{there:?}");
    }

    #[test]
    fn nothing_in_common_or_only_a_jingle() {
        assert_eq!(common(&episode(&[(1, 120.0)]), &episode(&[(2, 120.0)])), None);
        assert_eq!(common(&episode(&[(1, 60.0), (99, 6.0), (2, 60.0)]), &episode(&[(99, 6.0), (3, 90.0)])), None);
        // Or a piece of music used again in the middle.
        assert_eq!(common(&episode(&[(1, 150.0), (99, 26.0)]), &episode(&[(2, 160.0), (99, 26.0)])), None);
        assert_eq!(common(&[], &episode(&[(3, 90.0)])), None);
        // Nor is a long silence both have; a short one inside an opening doesn't cut it in two.
        let quiet = |seed| print_of(&[tune(seed, 30.0), vec![3; RATE * 40], tune(seed + 50, 30.0)].concat());
        assert_eq!(common(&quiet(1), &quiet(2)), None);
        let breath = |seed| print_of(&[tune(seed, 20.0), tune(99, 25.0), vec![3; RATE * 9], tune(98, 25.0), tune(seed + 50, 30.0)].concat());
        let (here, _) = common(&breath(1), &breath(2)).unwrap();
        assert!((here.from - 20.0).abs() < 1.0 && (here.to - 79.0).abs() < 1.0, "{here:?}");
    }

    /// Against chapters named "Opening", and what it says where there are none. Run with:
    /// SKIPS_DB=<copy of library.db> cargo test --release openings_in_a_real_library -- --ignored --nocapture
    #[test]
    #[ignore]
    fn openings_in_a_real_library() {
        let Ok(db) = std::env::var("SKIPS_DB") else { return };
        let each: usize = std::env::var("SKIPS_EACH").ok().and_then(|n| n.parse().ok()).unwrap_or(2);
        let only = std::env::var("SKIPS_SHOW").unwrap_or_default();
        let conn = Connection::open(db).unwrap();
        let libmpv = Path::new(env!("CARGO_MANIFEST_DIR")).join("lib/libmpv-2.dll");
        let folder = std::env::temp_dir().join("da-librarby-prints");
        let mut stmt = conn
            .prepare(
                "SELECT t.name, f.id, f.path, COALESCE('S' || s.number, '') || 'E' || CAST(f.episode AS INTEGER) FROM files f JOIN titles t ON t.id = f.title_id
                 JOIN libraries l ON l.id = f.library_id LEFT JOIN seasons s ON s.id = f.season_id
                 WHERE f.present = 1 AND l.online = 1 AND f.role = 'episode' AND COALESCE(s.number, 1) <> 0 AND t.name LIKE '%' || ?1 || '%' ORDER BY t.name, s.sort, f.sort",
            )
            .unwrap();
        let files: Vec<(String, i64, String, String)> =
            stmt.query_map([only], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))).unwrap().collect::<rusqlite::Result<_>>().unwrap();
        let mut shows: Vec<Vec<(String, i64, String, String)>> = Vec::new();
        for f in files {
            match shows.last_mut().filter(|s| s[0].0 == f.0) {
                Some(s) => s.push(f),
                None => shows.push(vec![f]),
            }
        }
        for show in shows.iter().filter(|s| s.len() > 1) {
            for k in 0..each {
                let (_, id, path, code) = &show[(show.len() * (2 * k + 1) / (2 * each)).min(show.len() - 1)];
                let started = std::time::Instant::now();
                let before = heard(&conn, *id).unwrap();
                if before.found.is_none() {
                    let _ = conn.execute("DELETE FROM provider_cache WHERE provider = 'sound' AND id = ?1", [id.to_string()]);
                }
                let result = look_for(&|work| work(&conn).map_err(|e| e.to_string()), &libmpv, &folder, *id);
                let found = known(&conn, *id).unwrap();
                let out = std::process::Command::new("ffprobe").args(["-v", "error", "-show_chapters", "-of", "json", path]).output().unwrap();
                let v: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap_or_default();
                let marks: Vec<String> = v["chapters"].as_array().into_iter().flatten().take(4)
                    .map(|c| format!("{:.0} {}", c["start_time"].as_str().and_then(|t| t.parse::<f64>().ok()).unwrap_or(0.0), c["tags"]["title"].as_str().unwrap_or("")))
                    .collect();
                println!(
                    "{:26} {code:9} {:16} {:4.1}s  {}{}",
                    show[0].0.chars().take(26).collect::<String>(),
                    found.map_or("-".into(), |s| format!("{:.1} to {:.1}", s.from, s.to)),
                    started.elapsed().as_secs_f32(),
                    marks.join(" | "),
                    result.err().map(|e| format!("  ERROR {e}")).unwrap_or_default()
                );
            }
        }
    }
}
