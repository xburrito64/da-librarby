//! Owns the single embedded mpv instance and exposes it to the frontend.
//!
//! Frontend -> mpv: the `player_*` commands below.
//! mpv -> frontend: a background thread forwards mpv events as Tauri events:
//!   `mpv:property` { name, value }   for observed properties
//!   `mpv:event`    { event, ... }    for file-loaded, end-file, shutdown, ...

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use crate::mpv::{Event, Mpv};

const LIBMPV_DLL: &str = "libmpv-2.dll";

#[derive(Default)]
pub struct Player {
    mpv: Mutex<Option<Arc<Mpv>>>,
    observed: Mutex<HashSet<String>>,
    closing: AtomicBool,
}

impl Player {
    fn get(&self) -> Result<Arc<Mpv>, String> {
        self.mpv
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| "The player is not running".to_string())
    }
}

#[derive(Clone, Serialize)]
struct PropertyPayload {
    name: String,
    value: Value,
}

/// Starts mpv inside `window` (if not already running) and observes `observe`.
/// Safe to call repeatedly, e.g. after a frontend reload.
#[tauri::command]
pub async fn player_init(
    app: AppHandle,
    window: WebviewWindow,
    player: State<'_, Player>,
    observe: Vec<String>,
) -> Result<(), String> {
    let mpv = {
        let mut slot = player.mpv.lock().unwrap();
        match slot.as_ref() {
            Some(mpv) => mpv.clone(),
            None => {
                let mpv = Arc::new(start_mpv(&app, &window)?);
                spawn_event_thread(app.clone(), mpv.clone());
                player.observed.lock().unwrap().clear();
                player.closing.store(false, Ordering::SeqCst);
                *slot = Some(mpv.clone());
                mpv
            }
        }
    };

    let mut observed = player.observed.lock().unwrap();
    for name in observe {
        if !observed.contains(&name) {
            mpv.observe(&name)?;
            observed.insert(name);
        }
    }
    Ok(())
}

/// What the page may set. mpv has settings that write files or run scripts, too: a new one the app needs is added here.
const SETS: [&str; 18] = [
    "af",
    "aid",
    "chapter",
    "contrast",
    "mute",
    "panscan",
    "pause",
    "saturation",
    "sid",
    "speed",
    "sub-delay",
    "sub-pos",
    "sub-scale",
    "video-margin-ratio-bottom",
    "video-margin-ratio-left",
    "video-margin-ratio-right",
    "video-margin-ratio-top",
    "volume",
];

/// A file on a drive or the network, not an address or one of mpv's own kinds of source.
pub fn is_file(path: &str) -> bool {
    Path::new(path).is_absolute() && !path.contains("://")
}

/// Whether the page may set this, to this.
pub fn sets(name: &str, value: &Value) -> bool {
    SETS.contains(&name)
        && match value {
            Value::Bool(_) | Value::Number(_) => name != "af",
            Value::String(text) if name == "af" => filters(text),
            Value::String(text) => ["auto", "no", "yes"].contains(&text.as_str()),
            _ => false,
        }
}

/// The filters of "Clear voices" and "Night sound" (src/player/sound.ts), or none.
fn filters(text: &str) -> bool {
    const KINDS: [&str; 5] = ["acompressor", "aformat", "alimiter", "equalizer", "pan"];
    let known = |chain: &str| {
        !chain.contains(['[', ']', '"', '\'', '\\', '%', ';']) && chain.split(',').all(|f| KINDS.contains(&f.split('=').next().unwrap_or_default()))
    };
    text.is_empty()
        || text.strip_suffix(']').is_some_and(|text| {
            text.split("],").all(|one| one.strip_prefix("@voices:lavfi=[").or_else(|| one.strip_prefix("@night:lavfi=[")).is_some_and(known))
        })
}

/// "start=12.5,aid=auto,sid=auto" and nothing else.
fn opening(options: &str) -> bool {
    options.split(',').all(|o| match o.split_once('=') {
        Some(("start", v)) => v == "none" || !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == '.'),
        Some(("aid" | "sid", v)) => v == "auto" || v == "no" || !v.is_empty() && v.chars().all(|c| c.is_ascii_digit()),
        _ => false,
    })
}

/// Whether this is one of the commands the app itself uses, the way it uses it: mpv also knows some that start programs.
fn takes(args: &[String]) -> bool {
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        ["stop"] | ["frame-step" | "frame-back-step", ..] | ["seek", ..] => true,
        ["cycle", name] => SETS.contains(name),
        ["add", name, _] => SETS.contains(name),
        ["loadfile", path, "replace"] => is_file(path),
        ["loadfile", path, "replace", "-1", options] => is_file(path) && opening(options),
        ["sub-add", path, "select"] => is_file(path),
        ["screenshot-to-file", path, "subtitles" | "video"] => {
            let to = Path::new(path);
            is_file(path) && to.extension().is_some_and(|e| e == "jpg") && to.parent().is_some_and(|d| d.ends_with("Da Librarby"))
        }
        _ => false,
    }
}

#[tauri::command]
pub async fn player_command(player: State<'_, Player>, args: Vec<String>) -> Result<(), String> {
    if !takes(&args) {
        return Err("The player doesn't take this command".into());
    }
    player.get()?.command(&args)
}

#[tauri::command]
pub async fn player_set_property(
    player: State<'_, Player>,
    name: String,
    value: Value,
) -> Result<(), String> {
    if !sets(&name, &value) {
        return Err("The player doesn't take this setting".into());
    }
    player.get()?.set_property(&name, &value)
}

#[tauri::command]
pub async fn player_get_property(player: State<'_, Player>, name: String) -> Result<Value, String> {
    player.get()?.get_property(&name)
}

/// The folder screenshots go to (Pictures\Da Librarby), created if needed.
#[tauri::command]
pub async fn player_screenshot_dir(app: AppHandle) -> Result<String, String> {
    let dir = app.path().picture_dir().map_err(|e| e.to_string())?.join("Da Librarby");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Called when the main window is asked to close. If mpv is running, asks it to
/// quit and returns true (the window must stay open until mpv has let go of it;
/// the event thread closes the window once mpv has shut down).
pub fn begin_close(app: &AppHandle) -> bool {
    let player = app.state::<Player>();
    let Ok(mpv) = player.get() else {
        return false;
    };
    if !player.closing.swap(true, Ordering::SeqCst) {
        let _ = mpv.command(&["quit"]);
        // Safety net in case mpv never reports shutdown.
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(3));
            app.exit(0);
        });
    }
    true
}

fn start_mpv(app: &AppHandle, window: &WebviewWindow) -> Result<Mpv, String> {
    let lib_path = find_libmpv(app).ok_or_else(|| {
        format!("{LIBMPV_DLL} was not found. Run scripts/setup-mpv.ps1 to download it.")
    })?;

    let handle = window.window_handle().map_err(|e| e.to_string())?;
    let wid = match handle.as_raw() {
        RawWindowHandle::Win32(h) => h.hwnd.get() as i64,
        other => return Err(format!("Unsupported window type: {other:?}")),
    };

    let options: Vec<(&str, String)> = [
        ("wid", wid.to_string()),
        // Ignore any mpv.conf on the machine so behaviour is predictable.
        ("config", "no".into()),
        ("terminal", "no".into()),
        ("vo", "gpu-next".into()),
        ("hwdec", "auto-safe".into()),
        ("keep-open", "yes".into()),
        ("idle", "yes".into()),
        ("force-window", "yes".into()),
        // Our own UI handles all input and on-screen display.
        ("osd-level", "0".into()),
        ("input-default-bindings", "no".into()),
        ("input-vo-keyboard", "no".into()),
        ("input-cursor", "no".into()),
        ("cursor-autohide", "no".into()),
        // Subtitle files next to the video with a similar name are picked up too.
        ("sub-auto", "fuzzy".into()),
        ("volume-max", "100".into()),
        ("screenshot-jpeg-quality", "92".into()),
    ]
    .into_iter()
    .collect();

    Mpv::new(&lib_path, &options)
}

pub fn find_libmpv(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(dir) = app.path().resource_dir() {
        candidates.push(dir.join("lib").join(LIBMPV_DLL));
    }
    if let Some(dir) = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)) {
        candidates.push(dir.join("lib").join(LIBMPV_DLL));
        candidates.push(dir.join(LIBMPV_DLL));
    }
    if cfg!(debug_assertions) {
        candidates.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("lib").join(LIBMPV_DLL));
    }
    candidates.into_iter().find(|p| p.exists())
}

fn spawn_event_thread(app: AppHandle, mpv: Arc<Mpv>) {
    std::thread::Builder::new()
        .name("mpv-events".into())
        .spawn(move || {
            // The playback position changes every frame; a few updates a second are plenty
            // for the interface (jumps, like after seeking, still go through right away).
            let mut last_time: Option<(Instant, f64)> = None;
            loop {
                let event = match mpv.wait_event(-1.0) {
                    Event::Shutdown => break,
                    Event::Nothing => continue,
                    Event::PropertyChange { name, value } => {
                        if name == "time-pos" {
                            let t = value.as_f64().unwrap_or(0.0);
                            if let Some((at, prev)) = last_time {
                                if at.elapsed() < Duration::from_millis(250) && (t - prev).abs() < 1.5 {
                                    continue;
                                }
                            }
                            last_time = Some((Instant::now(), t));
                        }
                        let _ = app.emit("mpv:property", PropertyPayload { name, value });
                        continue;
                    }
                    Event::StartFile => json!({ "event": "start-file" }),
                    Event::FileLoaded => json!({ "event": "file-loaded" }),
                    Event::Seek => json!({ "event": "seek" }),
                    Event::PlaybackRestart => json!({ "event": "playback-restart" }),
                    Event::EndFile { reason, error } => {
                        json!({ "event": "end-file", "reason": reason, "error": error })
                    }
                };
                let _ = app.emit("mpv:event", event);
            }

            // mpv has shut down: release it (the last Arc frees it), then finish
            // closing the window if that is what triggered the shutdown.
            let player = app.state::<Player>();
            player.mpv.lock().unwrap().take();
            drop(mpv);
            if player.closing.load(Ordering::SeqCst) {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.close();
                }
            } else {
                let _ = app.emit("mpv:event", json!({ "event": "shutdown" }));
            }
        })
        .expect("failed to spawn mpv event thread");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_apps_own_commands() {
        let ok = |args: &[&str]| takes(&args.iter().map(|a| a.to_string()).collect::<Vec<_>>());
        assert!(ok(&["stop"]) && ok(&["seek", "-10", "relative"]) && ok(&["cycle", "pause"]) && ok(&["add", "chapter", "1"]) && ok(&["frame-step", "1", "seek"]));
        assert!(ok(&["loadfile", r"D:\Shows\A, b = c\01.mkv", "replace", "-1", "start=12.50,aid=auto,sid=auto"]));
        assert!(ok(&["loadfile", r"\\nas\shows\01.mkv", "replace"]));
        assert!(ok(&["sub-add", r"D:\Shows\01.srt", "select"]));
        assert!(ok(&["screenshot-to-file", r"C:\Pictures\Da Librarby\Show S1E1 1.02.jpg", "subtitles"]));

        assert!(!ok(&[]) && !ok(&["run", "calc.exe"]) && !ok(&["subprocess", "calc.exe"]) && !ok(&["load-script", r"C:\a.lua"]));
        assert!(!ok(&["cycle", "log-file"]) && !ok(&["add", "input-ipc-server", "1"]));
        assert!(!ok(&["loadfile", "https://example.com/a.mkv", "replace"]) && !ok(&["loadfile", "edl://a", "replace"]) && !ok(&["loadfile", "a.mkv", "replace"]));
        assert!(!ok(&["loadfile", r"D:\01.mkv", "replace", "-1", "start=1,script=C:/a.lua"]));
        assert!(!ok(&["loadfile", r"D:\01.mkv", "replace", "-1", "start=1:log-file=C:/a"]) && !ok(&["loadfile", r"D:\01.mkv", "replace", "-1", "start"]));
        assert!(!ok(&["screenshot-to-file", r"C:\Windows\a.jpg", "subtitles"]) && !ok(&["screenshot-to-file", r"C:\Pictures\Da Librarby\a.exe", "video"]));
    }
    #[test]
    fn only_the_apps_own_settings() {
        assert!(sets("volume", &json!(55)) && sets("pause", &json!(true)) && sets("sid", &json!("no")) && sets("af", &json!("")));
        assert!(sets("af", &json!("@voices:lavfi=[aformat=channel_layouts=stereo,pan=3.0|FL=0.5*FL-0.5*FR,alimiter=limit=0.95:level=0],@night:lavfi=[acompressor=threshold=0.03:ratio=2]")));
        assert!(!sets("log-file", &json!("C:/a")) && !sets("volume", &json!("C:/a")) && !sets("aid", &json!({})));
        assert!(!sets("af", &json!("@voices:lavfi=[amovie=C:/a]")) && !sets("af", &json!("scaletempo")) && !sets("af", &json!("@night:lavfi=[pan=1],lavfi=[amovie=a]")));
    }
}
