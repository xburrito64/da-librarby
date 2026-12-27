//! Game controllers (Xbox, PlayStation, Switch, Steam, ...), through SDL, loaded from `SDL3.dll`.
//!
//! A thread of its own reads them and tells the page what's held (`controller` events); what a button
//! does is decided there (src/controller). They're only held while the app is the window in front: SDL
//! switches some of them out of their everyday mode, and a game or Steam should have them for itself.

use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use libloading::Library;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

const INIT_GAMEPAD: u32 = 0x2000;
/// The buttons told to the page: the first fifteen of SDL's (see `BITS` in src/controller/rules.ts).
const BUTTONS: c_int = 15;
const AXES: usize = 6;
/// Sticks and triggers rest a little beside zero.
const DEAD: f32 = 0.16;
/// How often they're read, and how often it's looked whether one was plugged in.
const EVERY: Duration = Duration::from_millis(8);
const EVERY_WITHOUT: Duration = Duration::from_millis(120);
const LOOK_AGAIN: Duration = Duration::from_millis(700);
/// In the background for this long, they're let go of.
const LET_GO: Duration = Duration::from_secs(2);

type Pad = *mut c_void;

/// SDL_VirtualJoystickDesc: a pretend controller, to try things without one (dev copy only).
#[repr(C)]
struct VirtualDesc {
    version: u32,
    kind: u16,
    padding: u16,
    vendor: u16,
    product: u16,
    axes: u16,
    buttons: u16,
    balls: u16,
    hats: u16,
    touchpads: u16,
    sensors: u16,
    padding2: [u16; 2],
    button_mask: u32,
    axis_mask: u32,
    name: *const c_char,
    touchpad_list: *const c_void,
    sensor_list: *const c_void,
    userdata: *mut c_void,
    update: *const c_void,
    set_player: *const c_void,
    rumble: Option<unsafe extern "C" fn(*mut c_void, u16, u16) -> bool>,
    rumble_triggers: *const c_void,
    set_led: Option<unsafe extern "C" fn(*mut c_void, u8, u8, u8) -> bool>,
    send_effect: *const c_void,
    set_sensors: *const c_void,
    cleanup: *const c_void,
}

macro_rules! api {
    ($($field:ident = $symbol:literal: fn($($arg:ty),*) $(-> $ret:ty)?;)*) => {
        struct Api {
            $($field: unsafe extern "C" fn($($arg),*) $(-> $ret)?,)*
            // Must outlive the functions above.
            _lib: Library,
        }
        impl Api {
            fn load(path: &Path) -> Result<Api, String> {
                unsafe {
                    let lib = Library::new(path).map_err(|e| format!("{}: {e}", path.display()))?;
                    Ok(Api {
                        $($field: *lib.get(concat!($symbol, "\0").as_bytes()).map_err(|e| e.to_string())?,)*
                        _lib: lib,
                    })
                }
            }
        }
    };
}

api! {
    set_hint = "SDL_SetHint": fn(*const c_char, *const c_char) -> bool;
    init = "SDL_InitSubSystem": fn(u32) -> bool;
    quit = "SDL_QuitSubSystem": fn(u32);
    pump = "SDL_PumpEvents": fn();
    flush = "SDL_FlushEvents": fn(u32, u32);
    free = "SDL_free": fn(*mut c_void);
    update = "SDL_UpdateGamepads": fn();
    list = "SDL_GetGamepads": fn(*mut c_int) -> *mut u32;
    open = "SDL_OpenGamepad": fn(u32) -> Pad;
    close = "SDL_CloseGamepad": fn(Pad);
    connected = "SDL_GamepadConnected": fn(Pad) -> bool;
    kind = "SDL_GetRealGamepadType": fn(Pad) -> c_int;
    name = "SDL_GetGamepadName": fn(Pad) -> *const c_char;
    button = "SDL_GetGamepadButton": fn(Pad, c_int) -> bool;
    axis = "SDL_GetGamepadAxis": fn(Pad, c_int) -> i16;
    power = "SDL_GetGamepadPowerInfo": fn(Pad, *mut c_int) -> c_int;
    rumble = "SDL_RumbleGamepad": fn(Pad, u16, u16, u32) -> bool;
    light = "SDL_SetGamepadLED": fn(Pad, u8, u8, u8) -> bool;
    joystick = "SDL_GetGamepadJoystick": fn(Pad) -> *mut c_void;
    attach = "SDL_AttachVirtualJoystick": fn(*const VirtualDesc) -> u32;
    detach = "SDL_DetachVirtualJoystick": fn(u32) -> bool;
    set_button = "SDL_SetJoystickVirtualButton": fn(*mut c_void, c_int, bool) -> bool;
    set_axis = "SDL_SetJoystickVirtualAxis": fn(*mut c_void, c_int, i16) -> bool;
}

/// What's held on the controller used last.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    /// How many are connected.
    pads: usize,
    /// `xbox`, `playstation`, `switch` or `steam`: which signs its buttons carry.
    kind: &'static str,
    name: String,
    /// A bit per button, in SDL's order.
    buttons: u32,
    /// Left stick, right stick (x, y; down is positive), left and right trigger.
    axes: [f32; AXES],
    /// Percent, when it runs on one.
    battery: Option<i32>,
    /// Only just picked up again: what's held now was pressed for something else.
    fresh: bool,
}

enum Ask {
    Rumble(f32, f32, u32),
    Light(u8, u8, u8),
    Pretend(Option<Pretend>),
}

struct Pretend {
    kind: String,
    buttons: u32,
    axes: Vec<f32>,
}

static ASKS: OnceLock<Mutex<Sender<Ask>>> = OnceLock::new();
static STATE: Mutex<Option<State>> = Mutex::new(None);
/// When a controller was last touched (milliseconds since `started`; 0 = never).
static TOUCHED: AtomicU64 = AtomicU64::new(0);
/// What a pretend controller was asked to do.
static FELT: Mutex<Vec<String>> = Mutex::new(Vec::new());

fn started() -> Instant {
    static AT: OnceLock<Instant> = OnceLock::new();
    *AT.get_or_init(Instant::now)
}

/// Seconds since a controller was last touched. (To Windows that isn't somebody being there.)
pub fn idle_seconds() -> f64 {
    match TOUCHED.load(Ordering::Relaxed) {
        0 => f64::INFINITY,
        at => (started().elapsed().as_millis() as u64).saturating_sub(at) as f64 / 1000.0,
    }
}

fn ask(ask: Ask) {
    if let Some(asks) = ASKS.get() {
        let _ = asks.lock().unwrap().send(ask);
    }
}

/// What a page that just opened starts with.
#[tauri::command]
pub fn controller_state() -> Option<State> {
    STATE.lock().unwrap().clone()
}

/// Vibrates the controller used last: the slow, heavy motor and the quick, light one (0 to 1).
#[tauri::command]
pub fn controller_rumble(low: f32, high: f32, ms: u32) {
    ask(Ask::Rumble(low, high, ms.min(3000)));
}

/// The colour of a PlayStation controller's light.
#[tauri::command]
pub fn controller_light(red: u8, green: u8, blue: u8) {
    ask(Ask::Light(red, green, blue));
}

/// Dev copy only: a pretend controller with these buttons and sticks (no kind: put it away). Answers with
/// what it was asked to do since the last time.
#[tauri::command]
pub fn controller_pretend(kind: Option<String>, buttons: u32, axes: Vec<f32>) -> Vec<String> {
    if cfg!(debug_assertions) {
        ask(Ask::Pretend(kind.map(|kind| Pretend { kind, buttons, axes })));
    }
    std::mem::take(&mut *FELT.lock().unwrap())
}

/// The app's own copy; the project's folder only counts while developing (as for mpv).
fn dll(app: &AppHandle) -> Option<PathBuf> {
    let mut places: Vec<PathBuf> = app.path().resource_dir().into_iter().collect();
    if cfg!(debug_assertions) {
        places.push(Path::new(env!("CARGO_MANIFEST_DIR")).to_path_buf());
    }
    places.into_iter().map(|dir| dir.join("lib").join("SDL3.dll")).find(|p| p.exists())
}

pub fn start(app: AppHandle) {
    started();
    let Some(dll) = dll(&app) else {
        eprintln!("No controllers: SDL3.dll isn't there");
        return;
    };
    let (send, asks) = std::sync::mpsc::channel();
    let _ = ASKS.set(Mutex::new(send));
    std::thread::spawn(move || match Api::load(&dll) {
        Ok(api) => Reader { api, pads: Vec::new(), last: 0, told: State::default(), light: None, pretend: None }.run(&app, &asks),
        Err(e) => eprintln!("No controllers: {e}"),
    });
}

struct Held {
    id: u32,
    pad: Pad,
    kind: &'static str,
    name: String,
    buttons: u32,
    axes: [f32; AXES],
    battery: Option<i32>,
}

struct Reader {
    api: Api,
    pads: Vec<Held>,
    /// The id of the one used last.
    last: u32,
    told: State,
    light: Option<(u8, u8, u8)>,
    /// The pretend one: its id, kind.
    pretend: Option<(u32, String)>,
}

impl Reader {
    fn run(mut self, app: &AppHandle, asks: &Receiver<Ask>) {
        for (name, value) in [
            // (There's no window of SDL's own; whether ours is in front is looked at here.)
            (c"SDL_JOYSTICK_ALLOW_BACKGROUND_EVENTS", c"1"),
            // The older Steam Controller too.
            (c"SDL_JOYSTICK_HIDAPI_STEAM", c"1"),
            // PlayStation controllers over Bluetooth only leave their everyday mode when they're to vibrate.
            (c"SDL_JOYSTICK_ENHANCED_REPORTS", c"auto"),
            (c"SDL_NO_SIGNAL_HANDLERS", c"1"),
        ] {
            unsafe { (self.api.set_hint)(name.as_ptr(), value.as_ptr()) };
        }
        let mut on = false;
        let mut front_at = Instant::now();
        let mut looked: Option<Instant> = None;
        let mut fresh = true;
        loop {
            let front = in_front() || self.pretend.is_some();
            if front {
                front_at = Instant::now();
            }
            if front && !on {
                on = unsafe { (self.api.init)(INIT_GAMEPAD) };
                looked = None;
                fresh = true;
                if !on {
                    std::thread::sleep(Duration::from_secs(5));
                    continue;
                }
            } else if on && front_at.elapsed() > LET_GO {
                self.let_go();
                unsafe { (self.api.quit)(INIT_GAMEPAD) };
                on = false;
            }
            let mut pretend = None;
            while let Ok(ask) = asks.try_recv() {
                match ask {
                    Ask::Pretend(p) => pretend = Some(p),
                    Ask::Light(r, g, b) => {
                        self.light = Some((r, g, b));
                        self.shine();
                    }
                    Ask::Rumble(low, high, ms) if front => self.vibrate(low, high, ms),
                    Ask::Rumble(..) => {}
                }
            }
            if let Some(p) = pretend {
                if !on {
                    on = unsafe { (self.api.init)(INIT_GAMEPAD) };
                }
                self.act(p);
                looked = None;
            }
            if !on {
                std::thread::sleep(Duration::from_millis(150));
                continue;
            }
            unsafe {
                (self.api.pump)();
                (self.api.update)();
                // (Nobody reads SDL's own queue.)
                (self.api.flush)(0, 0xFFFF);
            }
            if looked.is_none_or(|at| at.elapsed() > LOOK_AGAIN) {
                looked = Some(Instant::now());
                self.look();
            }
            if front {
                self.read(app, fresh);
                fresh = false;
            } else {
                fresh = true;
            }
            std::thread::sleep(if self.pads.is_empty() { EVERY_WITHOUT } else { EVERY });
        }
    }

    /// Which ones are there: opens new ones, and forgets those that went.
    fn look(&mut self) {
        let api = &self.api;
        self.pads.retain(|p| unsafe {
            let there = (api.connected)(p.pad);
            if !there {
                (api.close)(p.pad);
            }
            there
        });
        let mut count = 0;
        let list = unsafe { (self.api.list)(&mut count) };
        if list.is_null() {
            return;
        }
        let ids = unsafe { std::slice::from_raw_parts(list, count.max(0) as usize) }.to_vec();
        unsafe { (self.api.free)(list.cast()) };
        for id in ids {
            if self.pads.iter().any(|p| p.id == id) {
                continue;
            }
            let pad = unsafe { (self.api.open)(id) };
            if pad.is_null() {
                continue;
            }
            let name = unsafe { (self.api.name)(pad) };
            let name = if name.is_null() { String::new() } else { unsafe { CStr::from_ptr(name) }.to_string_lossy().into_owned() };
            let kind = kind_of(unsafe { (self.api.kind)(pad) }, &name);
            self.pads.push(Held { id, pad, kind, name, buttons: 0, axes: [0.0; AXES], battery: None });
            self.shine();
        }
        for p in &mut self.pads {
            let mut percent = -1;
            // (1: running on its battery.)
            let state = unsafe { (self.api.power)(p.pad, &mut percent) };
            p.battery = (state == 1 && percent >= 0).then_some(percent);
        }
    }

    fn read(&mut self, app: &AppHandle, fresh: bool) {
        for p in &mut self.pads {
            let buttons = (0..BUTTONS).filter(|b| unsafe { (self.api.button)(p.pad, *b) }).fold(0, |all, b| all | 1 << b);
            let axes = std::array::from_fn(|i| level(unsafe { (self.api.axis)(p.pad, i as c_int) }));
            if (buttons != p.buttons || axes != p.axes) && !fresh {
                self.last = p.id;
                TOUCHED.store((started().elapsed().as_millis() as u64).max(1), Ordering::Relaxed);
            }
            p.buttons = buttons;
            p.axes = axes;
        }
        let used = self.pads.iter().find(|p| p.id == self.last).or(self.pads.first());
        let state = State {
            pads: self.pads.len(),
            kind: used.map_or("xbox", |p| p.kind),
            name: used.map(|p| p.name.clone()).unwrap_or_default(),
            buttons: used.map_or(0, |p| p.buttons),
            axes: used.map_or([0.0; AXES], |p| p.axes),
            battery: used.and_then(|p| p.battery),
            fresh,
        };
        if state == self.told {
            return;
        }
        if state.buttons != self.told.buttons {
            stay_awake();
        }
        self.told = state.clone();
        *STATE.lock().unwrap() = Some(state.clone());
        let _ = app.emit("controller", state);
    }

    fn used(&self) -> Option<&Held> {
        self.pads.iter().find(|p| p.id == self.last).or(self.pads.first())
    }

    fn vibrate(&self, low: f32, high: f32, ms: u32) {
        let strength = |x: f32| (x.clamp(0.0, 1.0) * 65535.0) as u16;
        if let Some(p) = self.used() {
            unsafe { (self.api.rumble)(p.pad, strength(low), strength(high), ms) };
        }
    }

    fn shine(&self) {
        let Some((r, g, b)) = self.light else { return };
        for p in &self.pads {
            unsafe { (self.api.light)(p.pad, r, g, b) };
        }
    }

    fn let_go(&mut self) {
        for p in self.pads.drain(..) {
            unsafe {
                (self.api.rumble)(p.pad, 0, 0, 0);
                (self.api.close)(p.pad);
            }
        }
    }

    /// Does with the pretend controller what was asked.
    fn act(&mut self, want: Option<Pretend>) {
        if self.pretend.as_ref().map(|p| &p.1) != want.as_ref().map(|w| &w.kind) {
            if let Some((id, _)) = self.pretend.take() {
                unsafe { (self.api.detach)(id) };
            }
            if let Some(w) = &want {
                let (vendor, product, name) = match w.kind.as_str() {
                    "playstation" => (0x054c, 0x0ce6, "Pretend DualSense"),
                    "switch" => (0x057e, 0x2009, "Pretend Pro Controller"),
                    "steam" => (0x28de, 0x1302, "Pretend Steam Controller"),
                    _ => (0x045e, 0x028e, "Pretend Xbox Controller"),
                };
                let name = CString::new(name).unwrap();
                let desc = VirtualDesc {
                    version: size_of::<VirtualDesc>() as u32,
                    kind: 1,
                    padding: 0,
                    vendor,
                    product,
                    axes: AXES as u16,
                    buttons: BUTTONS as u16,
                    balls: 0,
                    hats: 0,
                    touchpads: 0,
                    sensors: 0,
                    padding2: [0; 2],
                    button_mask: (1 << BUTTONS) - 1,
                    axis_mask: (1 << AXES) - 1,
                    name: name.as_ptr(),
                    touchpad_list: std::ptr::null(),
                    sensor_list: std::ptr::null(),
                    userdata: std::ptr::null_mut(),
                    update: std::ptr::null(),
                    set_player: std::ptr::null(),
                    rumble: Some(felt_rumble),
                    rumble_triggers: std::ptr::null(),
                    set_led: Some(felt_light),
                    send_effect: std::ptr::null(),
                    set_sensors: std::ptr::null(),
                    cleanup: std::ptr::null(),
                };
                let id = unsafe { (self.api.attach)(&desc) };
                if id != 0 {
                    self.pretend = Some((id, w.kind.clone()));
                }
            }
            self.look();
        }
        let (Some(w), Some((id, _))) = (want, &self.pretend) else { return };
        let Some(p) = self.pads.iter().find(|p| p.id == *id) else { return };
        unsafe {
            let stick = (self.api.joystick)(p.pad);
            for b in 0..BUTTONS {
                (self.api.set_button)(stick, b, w.buttons >> b & 1 == 1);
            }
            for i in 0..AXES {
                let v = w.axes.get(i).copied().unwrap_or(0.0);
                // (A trigger at rest is all the way down on a virtual one.)
                let v = if i >= 4 { v * 2.0 - 1.0 } else { v };
                (self.api.set_axis)(stick, i as c_int, (v.clamp(-1.0, 1.0) * 32767.0) as i16);
            }
        }
    }
}

unsafe extern "C" fn felt_rumble(_: *mut c_void, low: u16, high: u16) -> bool {
    FELT.lock().unwrap().push(format!("rumble {:.2} {:.2}", low as f32 / 65535.0, high as f32 / 65535.0));
    true
}

unsafe extern "C" fn felt_light(_: *mut c_void, r: u8, g: u8, b: u8) -> bool {
    FELT.lock().unwrap().push(format!("light {r} {g} {b}"));
    true
}

/// -1 to 1, nothing near the middle, in steps (so a trembling thumb isn't news a hundred times a second).
fn level(raw: i16) -> f32 {
    let v = (raw as f32 / 32767.0).clamp(-1.0, 1.0);
    if v.abs() < DEAD {
        return 0.0;
    }
    let past = (v.abs() - DEAD) / (1.0 - DEAD);
    (past * 40.0).ceil() / 40.0 * v.signum()
}

/// Which signs the buttons carry, by SDL_GamepadType.
fn kind_of(sdl: c_int, name: &str) -> &'static str {
    match sdl {
        4..=6 => "playstation",
        7..=10 => "switch",
        12 => "steam",
        _ if name.contains("Steam") => "steam",
        _ => "xbox",
    }
}

#[cfg(windows)]
#[link(name = "user32")]
extern "system" {
    fn GetForegroundWindow() -> *mut c_void;
    fn GetWindowThreadProcessId(window: *mut c_void, process: *mut u32) -> u32;
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn SetThreadExecutionState(flags: u32) -> u32;
}

// ---------- The mouse pointer ----------

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Point {
    x: i32,
    y: i32,
}

#[repr(C)]
struct CursorInfo {
    size: u32,
    flags: u32,
    cursor: *mut c_void,
    at: Point,
}

#[repr(C)]
#[derive(Default)]
struct MonitorInfo {
    size: u32,
    monitor: [i32; 4],
    work: [i32; 4],
    flags: u32,
}

#[link(name = "user32")]
extern "system" {
    fn GetCursorInfo(info: *mut CursorInfo) -> i32;
    fn SetCursorPos(x: i32, y: i32) -> i32;
    fn WindowFromPoint(at: Point) -> *mut c_void;
    fn GetAncestor(window: *mut c_void, which: u32) -> *mut c_void;
    fn MonitorFromPoint(at: Point, otherwise: u32) -> *mut c_void;
    fn GetMonitorInfoW(monitor: *mut c_void, info: *mut MonitorInfo) -> i32;
}

/// Where the pointer was before it was tucked away.
static TUCKED: Mutex<Option<Point>> = Mutex::new(None);

/// Where the pointer is, if it can be seen over our own window.
fn pointer_showing() -> Option<Point> {
    let mut info = CursorInfo { size: std::mem::size_of::<CursorInfo>() as u32, flags: 0, cursor: std::ptr::null_mut(), at: Point::default() };
    let mut process = 0;
    unsafe {
        if GetCursorInfo(&mut info) == 0 || info.flags & 1 == 0 || info.cursor.is_null() {
            return None;
        }
        // (The page is drawn by a process of its own, in our window.)
        GetWindowThreadProcessId(GetAncestor(WindowFromPoint(info.at), 2), &mut process);
    }
    (process == std::process::id()).then_some(info.at)
}

/// Takes the pointer away while a controller is used, and gives it back. The page hides it by itself, but Windows
/// only asks the page again once the mouse moves: so it's moved by a hair. If it can still be seen then, it's
/// tucked into the corner of the screen. Returns what it took (for the dev copy).
#[tauri::command]
pub async fn controller_pointer(hide: bool) -> &'static str {
    if !hide {
        if let Some(at) = TUCKED.lock().unwrap().take() {
            unsafe { SetCursorPos(at.x, at.y) };
            return "back";
        }
        return "untouched";
    }
    let front = in_front() || cfg!(debug_assertions);
    let Some(at) = pointer_showing().filter(|_| front && TUCKED.lock().unwrap().is_none()) else { return "nothing to hide" };
    let pause = |ms| std::thread::sleep(Duration::from_millis(ms));
    unsafe { SetCursorPos(at.x + 1, at.y) };
    pause(40);
    unsafe { SetCursorPos(at.x, at.y) };
    pause(160);
    let Some(now) = pointer_showing() else { return "nudged" };
    if (now.x - at.x).abs() + (now.y - at.y).abs() > 2 {
        return "somebody's using it";
    }
    let mut info = MonitorInfo { size: std::mem::size_of::<MonitorInfo>() as u32, ..Default::default() };
    if unsafe { GetMonitorInfoW(MonitorFromPoint(at, 2), &mut info) } == 0 {
        return "couldn't";
    }
    *TUCKED.lock().unwrap() = Some(at);
    unsafe { SetCursorPos(info.monitor[2] - 1, info.monitor[3] - 1) };
    "tucked away"
}

/// Whether the window in front is one of ours.
fn in_front() -> bool {
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(GetForegroundWindow(), &mut process) };
    process == std::process::id()
}

/// A press counts as somebody being there, so the screen doesn't go dark on them.
fn stay_awake() {
    // (The system and the display, once.)
    unsafe { SetThreadExecutionState(0x1 | 0x2) };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sticks_rest_and_reach_the_end() {
        assert_eq!(level(0), 0.0);
        assert_eq!(level(4000), 0.0);
        assert_eq!(level(-5000), 0.0);
        assert_eq!(level(i16::MAX), 1.0);
        assert_eq!(level(i16::MIN), -1.0);
        assert!(level(20000) > 0.4 && level(20000) < 0.7);
        // A tremble isn't news.
        assert_eq!(level(20000), level(20040));
    }

    #[test]
    fn knows_whose_buttons_they_are() {
        assert_eq!([2, 3, 5, 6, 7, 10, 12].map(|k| kind_of(k, "")), ["xbox", "xbox", "playstation", "playstation", "switch", "switch", "steam"]);
        assert_eq!(kind_of(1, "Steam Controller"), "steam");
        assert_eq!(kind_of(0, "Some pad"), "xbox");
    }
}
