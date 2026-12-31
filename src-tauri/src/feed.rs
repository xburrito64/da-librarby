//! A small moving picture of what's on Da Librarby TV: for the little one on the home page, and for everything in the
//! room that the screen lights up or that mirrors it. (The big picture is mpv's own, in the window: see player.rs.)
//!
//! A second, silent mpv draws into memory; the page fetches the pictures one at a time (`feed_next`), so a page that's
//! busy simply gets fewer of them.

use std::path::Path;
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use tauri::{AppHandle, State};

use crate::mpv::{Canvas, Event, Mpv};

pub const WIDTH: usize = 640;
pub const HEIGHT: usize = 360;
/// Before the picture in every answer: its number, where in the video it is, and 1 for HDR (three f64), and padding.
const HEAD: usize = 32;

#[derive(Default)]
pub struct Feed {
    running: Mutex<Option<Running>>,
    /// Only one at a time changes what's playing.
    turn: Mutex<()>,
}

struct Running {
    mpv: Arc<Mpv>,
    shared: Arc<Shared>,
}

#[derive(Default)]
struct Shared {
    latest: Mutex<Latest>,
    bell: Condvar,
}

#[derive(Default)]
struct Latest {
    number: u64,
    at: f64,
    /// The video asked for last, and whether this picture is from it (not still from the one before).
    wanted: String,
    begun: bool,
    /// Its colours are for an HDR screen: they look pale here.
    hdr: bool,
    pixels: Vec<u8>,
    gone: bool,
}

fn options() -> Vec<(&'static str, String)> {
    [
        ("config", "no"),
        ("terminal", "no"),
        ("vo", "libmpv"),
        ("ao", "null"),
        ("aid", "no"),
        ("idle", "yes"),
        ("keep-open", "yes"),
        ("osd-level", "0"),
        // The graphics card decodes, as with the big one; if it can't, the processor does.
        ("hwdec", "auto-copy-safe"),
        ("vd-lavc-threads", "4"),
        ("vd-lavc-skiploopfilter", "nonref"),
        ("demuxer-max-bytes", "24MiB"),
        ("demuxer-max-back-bytes", "4MiB"),
        ("sws-fast", "yes"),
        ("zimg-fast", "yes"),
        ("sws-scaler", "bilinear"),
        ("zimg-scaler", "bilinear"),
        // (Too small to read.)
        ("sid", "no"),
    ]
    .into_iter()
    .map(|(k, v)| (k, v.to_string()))
    .collect()
}

fn start(libmpv: &Path) -> Result<Running, String> {
    let mpv = Arc::new(Mpv::new(libmpv, &options())?);
    let shared = Arc::new(Shared::default());
    let mut canvas = Canvas::new(mpv.clone(), WIDTH, HEIGHT)?;
    let (m, s) = (mpv.clone(), shared.clone());
    std::thread::Builder::new()
        .name("tv-feed".into())
        .spawn(move || {
            let (mut playing, mut hdr) = (String::new(), false);
            let text = |name: &str| m.get_property(name).ok().and_then(|v| v.as_str().map(str::to_string)).unwrap_or_default();
            loop {
                // (Everything that happened, before the next picture: a new file's first one comes after it began.)
                loop {
                    match m.wait_event(0.0) {
                        Event::Nothing => break,
                        Event::StartFile => playing.clear(),
                        Event::PlaybackRestart => {
                            playing = text("path");
                            hdr = matches!(text("video-params/gamma").as_str(), "pq" | "hlg");
                        }
                        Event::Shutdown => {
                            s.latest.lock().unwrap().gone = true;
                            s.bell.notify_all();
                            return;
                        }
                        _ => {}
                    }
                }
                let Some(pixels) = canvas.next(Duration::from_millis(100)) else { continue };
                for p in pixels.as_chunks_mut::<4>().0 {
                    p[3] = 255;
                }
                let at = m.get_property("time-pos").ok().and_then(|v| v.as_f64()).unwrap_or(-1.0);
                let mut latest = s.latest.lock().unwrap();
                latest.number += 1;
                latest.at = at;
                latest.begun = !playing.is_empty() && playing == latest.wanted;
                latest.hdr = hdr;
                latest.pixels.clear();
                latest.pixels.extend_from_slice(pixels);
                s.bell.notify_all();
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(Running { mpv, shared })
}

/// The next picture after number `after`, or nothing if none comes for a moment.
fn next(shared: &Shared, after: u64) -> Vec<u8> {
    let latest = shared.latest.lock().unwrap();
    let latest = shared.bell.wait_timeout_while(latest, Duration::from_millis(400), |l| l.number <= after && !l.gone).unwrap().0;
    if latest.number <= after || !latest.begun {
        return Vec::new();
    }
    let mut out = Vec::with_capacity(HEAD + latest.pixels.len());
    out.extend_from_slice(&(latest.number as f64).to_le_bytes());
    out.extend_from_slice(&latest.at.to_le_bytes());
    out.extend_from_slice(&f64::from(u8::from(latest.hdr)).to_le_bytes());
    out.resize(HEAD, 0);
    out.extend_from_slice(&latest.pixels);
    out
}

/// Plays `path` from `at` seconds on.
#[tauri::command]
pub async fn feed_play(app: AppHandle, feed: State<'_, Feed>, path: String, at: f64) -> Result<(), String> {
    let _turn = feed.turn.lock().unwrap();
    let mpv = {
        let mut running = feed.running.lock().unwrap();
        if running.is_none() {
            *running = Some(start(&crate::player::find_libmpv(&app).ok_or("libmpv is missing")?)?);
        }
        let r = running.as_ref().ok_or("not running")?;
        let mut latest = r.shared.latest.lock().unwrap();
        latest.wanted.clone_from(&path);
        latest.begun = false;
        r.mpv.clone()
    };
    mpv.command(&["loadfile", &path, "replace", "-1", &format!("start={at:.2}")])?;
    mpv.set_property("pause", &false.into())
}

#[tauri::command]
pub async fn feed_next(feed: State<'_, Feed>, after: u64) -> Result<tauri::ipc::Response, String> {
    let shared = feed.running.lock().unwrap().as_ref().map(|r| r.shared.clone());
    let Some(shared) = shared else { return Ok(tauri::ipc::Response::new(Vec::new())) };
    let picture = tauri::async_runtime::spawn_blocking(move || next(&shared, after)).await.map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(picture))
}

/// `pause`, `speed`, `sid`... and "seek", which goes to a time.
#[tauri::command]
pub async fn feed_set(feed: State<'_, Feed>, name: String, value: serde_json::Value) -> Result<(), String> {
    let mpv = feed.running.lock().unwrap().as_ref().map(|r| r.mpv.clone());
    let Some(mpv) = mpv else { return Ok(()) };
    if name == "seek" {
        return mpv.command(&["seek", &value.to_string(), "absolute"]);
    }
    mpv.set_property(&name, &value)
}

/// Lets go of the file (a drive can be unplugged then) and of everything it needed.
#[tauri::command]
pub async fn feed_stop(feed: State<'_, Feed>) -> Result<(), String> {
    let _turn = feed.turn.lock().unwrap();
    let running = feed.running.lock().unwrap().take();
    if let Some(r) = running {
        let _ = r.mpv.command(&["quit"]);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    /// `FEED_FILES` = videos, separated by `|`: how fast the first picture comes and what a second of it costs.
    #[test]
    #[ignore]
    fn what_the_feed_costs() {
        let libmpv = Path::new(env!("CARGO_MANIFEST_DIR")).join("lib").join("libmpv-2.dll");
        let running = start(&libmpv).unwrap();
        for file in std::env::var("FEED_FILES").expect("FEED_FILES").split('|') {
            let asked = Instant::now();
            running.shared.latest.lock().unwrap().wanted = file.to_string();
            running.mpv.command(&["loadfile", file, "replace", "-1", "start=300"]).unwrap();
            let mut after = running.shared.latest.lock().unwrap().number;
            let mut first = None;
            let (mut seen, mut from) = (0, Instant::now());
            let mut cpu = cpu_ms();
            while asked.elapsed().as_secs_f64() < 7.0 {
                let p = next(&running.shared, after);
                if p.is_empty() {
                    after = after.max(running.shared.latest.lock().unwrap().number.saturating_sub(1));
                    continue;
                }
                after = f64::from_le_bytes(p[0..8].try_into().unwrap()) as u64;
                if first.is_none() {
                    first = Some(asked.elapsed());
                    from = Instant::now();
                    cpu = cpu_ms();
                    seen = 0;
                }
                seen += 1;
            }
            let secs = from.elapsed().as_secs_f64();
            println!(
                "first after {:>4} ms, {:>4.1} pictures/s, {:>4.1} % of one core, {} at {}",
                first.unwrap_or_default().as_millis(),
                f64::from(seen) / secs,
                (cpu_ms() - cpu) / secs / 10.0,
                running.mpv.get_property("hwdec-current").unwrap_or_default(),
                running.mpv.get_property("video-params/h").unwrap_or_default(),
            );
        }
    }

    fn cpu_ms() -> f64 {
        #[repr(C)]
        #[derive(Default)]
        struct Time(u32, u32);
        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentProcess() -> *mut std::ffi::c_void;
            fn GetProcessTimes(p: *mut std::ffi::c_void, a: *mut Time, b: *mut Time, c: *mut Time, d: *mut Time) -> i32;
        }
        let mut t: [Time; 4] = Default::default();
        let [a, b, c, d] = &mut t;
        unsafe { GetProcessTimes(GetCurrentProcess(), a, b, c, d) };
        [&t[2], &t[3]].iter().map(|t| ((u64::from(t.1) << 32) | u64::from(t.0)) as f64 / 10_000.0).sum()
    }
}
