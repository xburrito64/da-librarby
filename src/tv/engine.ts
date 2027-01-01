// Da Librarby TV in the app: one page (tv/, one a theme) in a frame, small on Home or over the whole window, and
// what it needs from here: what's on, a small moving picture (feed.rs), and, big, the real video, which is mpv's own
// under the page, seen through a hole the page leaves where its screen is.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openKeys } from "../controller/PadKeys";
import { watchMouse } from "../controller/pad";
import { img, library, watch, type PlayItem } from "../library/api";
import { DEFAULT_SUB_STYLE, type SubStyle } from "../player/controls";
import { mpv } from "../player/mpv";
import { applySound } from "../player/sound";
import { applyTrackPrefs, readable, type Track, type TrackPrefs } from "../player/tracks";
import { getSetting, setSetting } from "../ui/settings";
import { feedApi, RULES, showSetting, tvApi, type Diary, type Rules, type ShowMode, type Tv } from "./api";
import { fills, follow, onNow, showing, wholeState, type TvState } from "./rules";

/** A programme as the page tells it. */
interface On {
  /** Another one whenever something else (or the same from somewhere else) should play. */
  tag: string;
  file: number;
  path: string;
  title: number;
  channel: string;
  /** Where in the file it is right now. */
  at: number;
  start: number;
  len: number;
  songs: boolean;
}

interface Tick {
  big: boolean;
  /** Nothing moves. */
  quiet: boolean;
  /** Switched on, and on a channel there is. */
  on: boolean;
  now: On | null;
  /** While it's being switched: what's coming. */
  next: On | null;
  /** Where the screen is, as parts of the window; null: no video there now. */
  rect: { x: number; y: number; w: number; h: number; shape: number } | null;
  /** The page covers everything. */
  ground: boolean;
  /** "How old is this TV?" Very. */
  old: boolean;
  pixels: boolean;
  /** 1, going down to 0 before it switches itself off. */
  /** How much of the picture's height the words about it take up, from below: subtitles go above them. */
  words: number;
  fade: number;
}

/** What the page can do (`tvPage` in tv/app/after.js). */
interface Page {
  update(): void;
  grow(): void;
  shrink(): void;
  drop(): void;
  fit(): void;
  tune(key: string): void;
  power(): void;
  carryOn(): void;
  tell(text: string): void;
  over(): void;
  awake(): boolean;
  mode(): "options" | "guide" | "close" | "tv" | "off";
  pad(on: boolean): void;
  press(button: string, again: boolean): void;
}

type Stage = "home" | "growing" | "big" | "shrinking";

const STATE = "ui.tvState";
const LOOK = "ui.tv.";
/** Longer than this without anybody looking, and it lets go of the file. */
const LET_GO_MS = 30_000;
const LOG_MS = 10_000;

// ---------- For the app to follow ----------

export interface TvView {
  tv: Tv | null;
  /** Over the whole window (also while it grows and shrinks). */
  big: boolean;
  /** Nothing of the library can be seen any more. */
  covers: boolean;
  /** It's the page that's open: from when it's asked for (its page may still be made then) until it's left. */
  open: boolean;
  state: TvState;
}

let view: TvView = { tv: null, big: false, covers: false, open: false, state: wholeState(null) };
const followers = new Set<() => void>();
function change(next: Partial<TvView>) {
  view = { ...view, ...next };
  followers.forEach((f) => f());
}
export const tvView = () => view;
export function followTv(follower: () => void) {
  followers.add(follower);
  return () => void followers.delete(follower);
}

/** What the app does for it (App.tsx). */
interface App {
  /** Closes the video in the corner, if there's one. */
  clear: () => Promise<void>;
  /** Plays it properly: from then on it counts. */
  play: (item: PlayItem) => void;
}
let app: App | null = null;

// ---------- What's known ----------

let rules: Rules = { eps: "seen", first: "yes", off: [] };
let diary: Diary = { entries: [], seconds: 0, count: 0, today: 0, top: null, channel: null };
let pictures = new Map<number, string>();
let looks: Record<string, unknown> = {};
let loading: Promise<void> | null = null;

async function fetchAll() {
  const [tv, d, r, titles] = await Promise.all([tvApi.all(), tvApi.diary(), getSetting<Partial<Rules>>(RULES), library.titles()]);
  diary = d;
  rules = { eps: r?.eps === "new" ? "new" : "seen", first: r?.first === "no" ? "no" : "yes", off: r?.off ?? [] };
  pictures = new Map(titles.flatMap((t) => (t.banner ?? t.thumb ? [[t.id, (t.banner ?? t.thumb)!]] : [])));
  change({ tv });
  page?.update();
  makeSoon(4000);
}

/** Looks again at what's on (one at a time, and once more if it was asked for meanwhile). */
let again = false;
export function refreshTv(): Promise<void> {
  if (loading) {
    again = true;
    return loading;
  }
  loading = fetchAll()
    .catch(() => {})
    .then(() => {
      loading = null;
      if (!again) return;
      again = false;
      return refreshTv();
    });
  return loading;
}

let started = false;
async function begin() {
  if (started) return;
  started = true;
  change({ state: wholeState(await getSetting<Partial<TvState>>(STATE)) });
  await refreshTv();
  void tvApi.onChanged(refreshTv);
  void library.onChanged(refreshTv);
  // (A new day, episodes seen meanwhile, a drive that came back.)
  window.setInterval(refreshTv, 10 * 60_000);
}

let keepTimer = 0;
function setState(next: Partial<TvState>) {
  if ((Object.keys(next) as (keyof TvState)[]).every((k) => next[k] === view.state[k])) return;
  change({ state: { ...view.state, ...next } });
  window.clearTimeout(keepTimer);
  keepTimer = window.setTimeout(() => setSetting(STATE, view.state), 500);
}

// ---------- The frame it's in ----------

let frame: HTMLIFrameElement | null = null;
let page: Page | null = null;
let theme = "";
let stage: Stage = "home";
/** What it grew out of: its tab, or the little TV in the theme's drawing. */
let origin: HTMLElement | null = null;
/** Whether the little one in the drawing can be seen, and whether a video plays somewhere else. */
let inSight = false;
let busy = false;
let park: HTMLElement | null = null;
let whole: HTMLElement | null = null;
let making = 0;
/** Just made, it runs out of sight for a moment: it draws everything once, so the first way in doesn't stutter. */
let warming = false;
const WARM_MS = 2500;

/** Moves the frame without loading it again. */
function moveFrame(to: HTMLElement | null) {
  if (!frame || !to || frame.parentElement === to) return;
  const target = to as HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void };
  if (frame.isConnected && target.moveBefore) target.moveBefore(frame, null);
  else {
    page = null;
    target.appendChild(frame);
  }
}

function make() {
  if (frame || !theme || !view.tv || showing(view.tv.channels).length === 0) return;
  frame = document.createElement("iframe");
  frame.className = "tv-frame";
  frame.title = "Da Librarby TV";
  frame.tabIndex = -1;
  void getSetting<Record<string, unknown>>(LOOK + theme).then((kept) => {
    if (!frame) return;
    looks = kept ?? {};
    frame.src = `/tv/${theme}.html#tv=${typeof looks.tv === "string" ? looks.tv : ""}`;
  });
  park?.appendChild(frame);
}

/** Its page is made ahead, out of sight, so it's there at once when it's asked for. */
function makeSoon(ms: number) {
  if (frame) return;
  window.clearTimeout(making);
  // (Once everything else has started.)
  making = window.setTimeout(() => requestIdleCallback(make, { timeout: 4000 }), ms);
}

export function setTvTheme(id: string) {
  if (id === theme) return;
  theme = id;
  notNowTv();
  frame?.remove();
  frame = null;
  page = null;
  // (After the new theme is on screen.)
  makeSoon(1200);
}

/** The app's two places for it: out of sight, and over the whole window. */
export function setTvPlaces(out: HTMLElement, over: HTMLElement, does: App) {
  park = out;
  whole = over;
  app = does;
  void begin();
}

export function lookAtTv(seen: boolean) {
  inSight = seen;
  wakeUp();
}
/** A video plays properly: the TV keeps still. */
export function tvBusy(on: boolean) {
  busy = on;
  wakeUp();
}

function wakeUp() {
  little();
  if (!page) return;
  // (Out of sight, its little animations stop, too: a frame of its own goes on moving otherwise, and costs smoothness.)
  frame?.contentDocument?.documentElement.classList.toggle("still", host.pace() === 0);
  if (host.pace() > 0) page.carryOn();
}
document.addEventListener("visibilitychange", wakeUp);

// ---------- The small moving picture ----------

interface Reel {
  file: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  has: boolean;
}
/** The one before stays until it's covered. */
const reels: Reel[] = [];
const feed = { tag: "", file: 0, path: "", turn: 0, last: 0, at: 0, seenAt: 0, speed: 1, paused: true, since: 0, open: false, pixels: false };

function reelFor(file: number) {
  let r = reels.find((x) => x.file === file);
  if (r) reels.splice(reels.indexOf(r), 1);
  else {
    const old = reels.length >= 2 ? reels.shift()! : null;
    const canvas = old?.canvas ?? Object.assign(document.createElement("canvas"), { width: 640, height: 360 });
    r = { file, canvas, ctx: old?.ctx ?? canvas.getContext("2d")!, has: false };
  }
  // (What it still has is from the last time this was on.)
  r.has = false;
  reels.push(r);
}

async function runFeed(turn: number) {
  let empty = 0;
  while (turn === feed.turn && !feed.paused) {
    let data: ArrayBuffer;
    try {
      data = await feedApi.next(feed.last);
    } catch {
      return;
    }
    if (turn !== feed.turn) return;
    if (data.byteLength <= 16) {
      // (Loading, or at its end.)
      if (++empty > 25) await new Promise((r) => window.setTimeout(r, 500));
      continue;
    }
    empty = 0;
    const [number, at] = new Float64Array(data, 0, 2);
    feed.last = number;
    feed.at = at;
    feed.seenAt = performance.now();
    const reel = reels.find((r) => r.file === feed.file);
    if (!reel) return;
    reel.ctx.putImageData(new ImageData(new Uint8ClampedArray(data, 16), 640, 360), 0, 0);
    reel.has = true;
    keepUp();
  }
}

/** Where the small one should be: with the big one, or else by the clock. */
let feedWants: { at: number; asked: number } = { at: 0, asked: 0 };
let checked = 0;
function keepUp() {
  const now = performance.now();
  if (now - checked < 700 || feed.at < 0) return;
  checked = now;
  const here = feed.at + ((now - feed.seenAt) / 1000) * feed.speed;
  const want = big.ready && big.tag === feed.tag ? big.time + (now - big.timeAt) / 1000 : feedWants.at + (now - feedWants.asked) / 1000;
  const what = follow(want - here);
  if (what === "jump") {
    checked = now + 1500;
    void feedApi.set("seek", want + 0.1);
  } else if (Math.abs(what.speed - feed.speed) > 0.01) {
    feed.speed = what.speed;
    void feedApi.set("speed", what.speed);
  }
}

function playFeed(x: On) {
  feedWants = { at: x.at, asked: performance.now() };
  if (x.tag === feed.tag && feed.open) return;
  const same = feed.open && x.path === feed.path;
  feed.tag = x.tag;
  feed.file = x.file;
  feed.path = x.path;
  feed.turn++;
  feed.paused = false;
  feed.open = true;
  feed.speed = 1;
  checked = performance.now() + 600;
  reelFor(x.file);
  const turn = feed.turn;
  const asked = same ? feedApi.set("seek", x.at).then(() => feedApi.set("pause", false)) : feedApi.play(x.path, x.at + 0.15);
  void asked
    .then(() => feedApi.set("speed", 1))
    .then(() => runFeed(turn))
    .catch(() => {});
}

function pauseFeed(on: boolean) {
  if (feed.paused === on) return;
  feed.paused = on;
  if (on) {
    feed.since = performance.now();
    if (feed.open) void feedApi.set("pause", true);
  } else if (feed.open) {
    feed.turn++;
    checked = 0;
    const turn = feed.turn;
    void feedApi.set("pause", false).then(() => runFeed(turn));
  }
}

/** What's on the little TV in the drawing (only while it's switched on and can be seen). */
function little() {
  if (stage !== "home") return;
  const channels = showing(view.tv?.channels ?? []);
  const channel = channels.find((c) => c.key === view.state.channel) ?? channels[0];
  const now = Date.now() / 1000;
  const on = channel && onNow(channel, now)?.on;
  if (!on || !inSight || busy || document.hidden || !view.state.on) return pauseFeed(true);
  playFeed({
    tag: `${on.file}@${on.at}`,
    file: on.file,
    path: on.path,
    title: on.title,
    channel: channel.key,
    at: on.from + Math.max(0, now - on.at),
    start: on.at,
    len: on.len,
    songs: !!channel.songs,
  });
  pauseFeed(false);
}
window.setInterval(little, 1000);

/** Its picture right now; null while it has none yet. */
export const littlePicture = () => reels.find((r) => r.file === feed.file && r.has)?.canvas ?? null;

function stopFeed() {
  if (!feed.open) return;
  feed.open = false;
  feed.paused = true;
  feed.tag = "";
  feed.turn++;
  feed.last = 0;
  void feedApi.stop();
}

// ---------- The big one ----------

const big = {
  tag: "",
  on: null as On | null,
  /** Loads asked for that haven't begun yet: what's told before belongs to the one before. */
  waiting: 0,
  ready: false,
  /** How often it told where it is since then: it only does with its picture on the screen (until then it's the old one). */
  told: 0,
  words: -1,
  subs: DEFAULT_SUB_STYLE,
  time: 0,
  timeAt: 0,
  shape: 16 / 9,
  rect: "",
  rectAt: 0,
  volume: -1,
  old: false,
  /** This stretch of watching, for the diary. */
  session: 0,
  watched: 0,
  counted: 0,
};
let prefs: TrackPrefs = {};
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  void mpv.onProperty((name, value) => {
    if (stage === "home" || !big.tag) return;
    if (name === "time-pos" && typeof value === "number" && big.waiting === 0) {
      big.time = value;
      if (big.ready) big.told++;
      big.timeAt = performance.now();
    } else if (name === "eof-reached" && value === true && big.waiting === 0 && big.ready) ended();
  });
  void mpv.onEvent((e) => {
    if (stage === "home" || !big.tag) return;
    if (e.event === "start-file") {
      big.waiting = Math.max(0, big.waiting - 1);
      // (At the end of a file mpv pauses, also right after being told not to: only now does it stick.)
      void mpv.setProperty("pause", false);
    } else if (big.waiting > 0) return;
    else if (e.event === "file-loaded") void opened();
    else if (e.event === "playback-restart") {
      const tag = big.tag;
      void mpv.getProperty<number>("video-params/aspect").catch(() => null).then((shape) => {
        if (tag !== big.tag) return;
        if (typeof shape === "number" && shape > 0) big.shape = shape;
        big.rect = "";
        big.told = 0;
        big.ready = true;
      });
    } else if (e.event === "end-file" && e.reason === "error") page?.tell("This one won't play. Try another channel.");
  });
}

/** Its sound and subtitles as they're always watched, and how long it really is. */
async function opened() {
  const x = big.on;
  if (!x) return;
  const [list, length] = await Promise.all([mpv.getProperty<Track[]>("track-list"), mpv.getProperty<number>("duration")]).catch(() => [[], 0] as [Track[], number]);
  if (x.tag !== big.tag) return;
  applyTrackPrefs(list, readable(list, prefs));
  applySound(prefs.voices ?? 0, prefs.night ?? 0, list.find((t) => t.type === "audio" && t.selected)?.["demux-channel-count"]);
  // (What comes after it starts when it really ends.)
  if (!x.songs && length > 60 && Math.abs(length - x.len) > 1.5) void tvApi.putRight(x.channel, x.file, x.start, length).then(refreshTv).catch(() => {});
}

function ended() {
  const x = big.on;
  if (!x || x.songs) return;
  page?.over();
  const now = Date.now() / 1000;
  if (now < x.start + x.len - 1.5) void tvApi.putRight(x.channel, x.file, x.start, Math.max(1, now - x.start)).then(refreshTv).catch(() => {});
}

function playBig(x: On) {
  if (x.tag === big.tag) return;
  log(true);
  big.tag = x.tag;
  big.on = x;
  big.ready = false;
  big.time = x.at;
  big.timeAt = performance.now();
  big.waiting++;
  big.session = Date.now();
  big.watched = big.counted = 0;
  void getSetting<TrackPrefs>(`ui.tracks.${x.title}`).then((p) => (prefs = p ?? {}));
  mpv
    .command("loadfile", x.path, "replace", -1, `start=${Math.max(0, x.at + 0.2).toFixed(2)},aid=auto,sid=auto`)
    .then(() => mpv.setProperty("pause", false))
    .catch(() => {});
}

function stopBig() {
  if (!big.tag) return;
  log(true);
  big.tag = "";
  big.on = null;
  big.ready = false;
  big.waiting = 0;
  void mpv.command("stop").catch(() => {});
}

/** Back to how the player likes it. */
async function handBack() {
  stopBig();
  big.volume = -1;
  big.old = false;
  big.words = -1;
  big.rect = "";
  for (const side of ["left", "top", "right", "bottom"]) void mpv.setProperty(`video-margin-ratio-${side}`, 0).catch(() => {});
  for (const name of ["saturation", "contrast", "panscan"]) void mpv.setProperty(name, 0).catch(() => {});
  void mpv.setProperty("af", "").catch(() => {});
  void mpv.setProperty("mute", false).catch(() => {});
  const volume = await getSetting<number>("ui.volume");
  void mpv.setProperty("volume", volume ?? 100).catch(() => {});
}

/** Puts the video where the screen is. */
function fit(r: NonNullable<Tick["rect"]>) {
  const cut = fills(r.shape, big.shape);
  const key = [r.x, r.y, r.w, r.h].map((v) => v.toFixed(5)).join() + cut;
  if (key === big.rect) return;
  big.rect = key;
  big.rectAt = performance.now();
  // (And that many pictures at the new size, or the old one shines through.)
  big.told = 0;
  const sides = { left: r.x, top: r.y, right: 1 - r.x - r.w, bottom: 1 - r.y - r.h };
  for (const [side, v] of Object.entries(sides)) void mpv.setProperty(`video-margin-ratio-${side}`, Math.min(0.95, Math.max(0, v))).catch(() => {});
  void mpv.setProperty("panscan", cut ? 1 : 0).catch(() => {});
}

/** Writes the diary: what was on, big and with the picture there. */
let loggedAt = 0;
function log(end = false) {
  const now = performance.now();
  const passed = now - loggedAt;
  loggedAt = now;
  if (!big.on || !big.ready) return;
  big.watched += Math.min(2, passed / 1000);
  if (!end && big.watched - big.counted < LOG_MS / 1000) return;
  big.counted = big.watched;
  const { file, channel } = big.on;
  void tvApi
    .log(big.session, file, channel, big.watched)
    .then(() => (end ? tvApi.diary().then((d) => void (diary = d)) : undefined))
    .catch(() => {});
}

// ---------- In and out ----------

let from: DOMRect | null = null;
let filled = false;

/** Where it is small: what it grew out of, if that can still be seen. */
function smallAt() {
  const r = origin?.isConnected ? origin.getBoundingClientRect() : null;
  if (r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) {
    // (A TV's shape: a tab may be a long bar, with its name at the start of it.)
    const w = Math.min(r.width, r.height * 1.9);
    return new DOMRect(r.left + (r.width > w * 2 ? 0 : (r.width - w) / 2), r.top, w, r.height);
  }
  return new DOMRect(window.innerWidth / 2 - 48, 16, 96, 54);
}

/** Out of `el` (its tab, or the little one in the drawing) to the whole window. It stays as it was: on, or off. */
export async function openTv(el?: HTMLElement | null) {
  if (stage !== "home" || !whole) return;
  if (el) origin = el;
  if (!page || !frame) {
    change({ open: true });
    window.clearTimeout(making);
    return make();
  }
  stage = "growing";
  await app?.clear();
  // (Gone again meanwhile.)
  if (stage !== "growing") return;
  listen();
  void getSetting<Partial<SubStyle>>("ui.subs").then((s) => {
    big.subs = { ...DEFAULT_SUB_STYLE, ...s };
    big.words = -1;
    void mpv.setProperty("sub-scale", big.subs.scale).catch(() => {});
  });
  from = smallAt();
  change({ big: true, open: true });
  window.clearTimeout(putAway);
  moveFrame(whole);
  wakeUp();
  page.fit();
  frame.contentWindow?.focus();
  requestAnimationFrame(() => requestAnimationFrame(() => stage === "growing" && page?.grow()));
}

/** Gone somewhere else, maybe before its page was there: it makes way, or doesn't come any more. */
export function notNowTv() {
  if (stage !== "home") quit();
  else if (view.open) change({ open: false });
}

/** And back. */
export function leaveTv() {
  if (stage !== "big" && stage !== "growing") return;
  stage = "shrinking";
  void mpv.setProperty("volume", 0).catch(() => {});
  change({ covers: false, open: false });
  if (filled) void fillScreen(false);
  // (Once the library is laid out again: it may have changed size meanwhile.)
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      from = smallAt();
      // (The hole is closed by now.)
      void handBack();
      page?.shrink();
    }),
  );
}

/** (It fades out where it is first, see tv.css.) */
let putAway = 0;
function small() {
  stage = "home";
  change({ big: false, covers: false, open: false });
  wakeUp();
  window.focus();
  window.clearTimeout(putAway);
  putAway = window.setTimeout(() => {
    if (stage !== "home") return;
    from = null;
    moveFrame(park);
    page?.fit();
  }, 260);
}

/** Away at once: the player takes over, the theme changed, or it's on to the next page. */
export function quit() {
  if (stage === "home") return;
  void handBack();
  page?.drop();
  small();
}

async function fillScreen(on?: boolean) {
  const w = getCurrentWindow();
  const to = on ?? !(await w.isFullscreen());
  filled = to;
  await w.setFullscreen(to);
}

/** The controller, while it's big. */
export const tvPress = (button: string, again: boolean) => {
  if (stage !== "big" && stage !== "growing") return false;
  if (stage === "big") page?.press(button, again);
  return true;
};
export const tvMode = () => (stage === "home" || !page ? null : page.awake() || page.mode() === "off" ? page.mode() : "asleep");
export const tvPad = (on: boolean) => page?.pad(on);

let ghost: HTMLInputElement | null = null;

// ---------- What the page asks for ----------

let lastFit = 16 / 9;
let lastTick = 0;

const host = {
  /** How many of the screen's frames to a frame of the page; 0: it's not to be seen. */
  pace: () => (stage === "home" && !(warming && !busy && !document.hidden) ? 0 : 1),
  box: () => from,
  home: () => stage === "home",
  fit: () => lastFit,
  data: () => ({ ...view.tv!, rules, diary }),
  image: (id: number) => img(pictures.get(id)),
  picture: (x: { file: number }) => {
    const r = reels.find((q) => q.file === x.file);
    return r?.has ? r.canvas : null;
  },
  state: () => view.state,
  changed: (s: Partial<TvState>) => setState(s),
  kept: () => looks,
  keep(next: Record<string, unknown>) {
    looks = next;
    void setSetting(LOOK + theme, next);
  },
  volume(to: number | null, muted: boolean) {
    setState(to == null ? { muted } : { volume: to, muted: muted && to > 0 });
    return view.state;
  },
  open: () => void openTv(),
  leave: leaveTv,
  fullscreen: () => void fillScreen(),
  async proper(file: number, at: number | null) {
    const item = await watch.item(file).catch(() => null);
    if (!item) return page?.tell("That one isn't here right now.");
    quit();
    app?.play(at == null ? item : { ...item, resume: at });
  },
  async mode(id: number, mode: ShowMode) {
    const show = view.tv?.shows.find((s) => s.id === id);
    // (As it would be anyway: nothing to keep.)
    const usual: ShowMode = show?.anyOrder ? "all" : "seen";
    await setSetting(showSetting(id), mode === usual ? null : mode);
    await refreshTv();
  },
  async rules(eps: Rules["eps"], first: Rules["first"]) {
    await setSetting(RULES, { ...rules, eps, first });
    await refreshTv();
  },
  async away(key: string, off: boolean) {
    await setSetting(RULES, { ...rules, off: off ? [...rules.off, key] : rules.off.filter((k) => k !== key) });
    await refreshTv();
  },
  async saveChannel(id: number | null, name: string, shows: number[]) {
    const made = await tvApi.saveChannel(id, name, shows);
    await refreshTv();
    return made;
  },
  async dropChannel(id: number) {
    await tvApi.deleteChannel(id);
    await refreshTv();
  },
  /** The controller's keyboard, for a box in the page. */
  type(value: string, told: (value: string) => void) {
    ghost?.remove();
    ghost = Object.assign(document.createElement("input"), { className: "tv-ghost", value });
    ghost.addEventListener("input", (e) => told((e.target as HTMLInputElement).value));
    document.body.append(ghost);
    openKeys(ghost);
  },
  ready(win: Window) {
    page = (win as unknown as { tvPage: Page }).tvPage;
    watchMouse(win);
    page.pad(document.documentElement.classList.contains("is-pad"));
    warming = true;
    const made = page;
    window.setTimeout(() => {
      if (page !== made) return;
      warming = false;
      wakeUp();
    }, WARM_MS);
    wakeUp();
    if (view.open && stage === "home") requestAnimationFrame(() => void openTv());
  },
  /** Every frame of the page. True: the video is there, let it through. */
  tick(t: Tick): boolean {
    if (stage === "home") return false;
    if (stage === "growing" && t.big && t.ground) {
      stage = "big";
      change({ covers: true });
    } else if (stage === "shrinking" && !t.big && t.quiet) small();
    const inBig = stage === "growing" || stage === "big";
    const wants = t.on ? t.next : null;
    if (wants) {
      playFeed(wants);
      if (feed.pixels !== t.pixels) {
        feed.pixels = t.pixels;
        void feedApi.set("sid", t.pixels && inBig ? "auto" : "no");
      }
      pauseFeed(false);
    } else pauseFeed(true);
    if (!inBig) return false;
    if (t.now && t.on) playBig(t.now);
    else stopBig();
    const now = performance.now();
    if (now - lastTick > 250) {
      lastTick = now;
      log();
    }
    const volume = view.state.muted ? 0 : Math.round(view.state.volume * t.fade);
    if (volume !== big.volume) {
      big.volume = volume;
      void mpv.setProperty("volume", volume).catch(() => {});
      void mpv.setProperty("mute", false).catch(() => {});
    }
    if (t.words !== big.words) {
      big.words = t.words;
      void mpv.setProperty("sub-pos", Math.round(Math.max(20, big.subs.lift ? Math.min(big.subs.pos, 100 - t.words * 100) : big.subs.pos))).catch(() => {});
    }
    if (t.old !== big.old) {
      big.old = t.old;
      void mpv.setProperty("saturation", t.old ? 25 : 0).catch(() => {});
      void mpv.setProperty("contrast", t.old ? 8 : 0).catch(() => {});
    }
    if (!t.rect || !t.now || stage !== "big") return false;
    lastFit = fills(t.rect.shape, 16 / 9) ? t.rect.shape : 16 / 9;
    fit(t.rect);
    // (A few frames for mpv to draw it there.)
    return big.ready && big.tag === t.now.tag && big.told > 3 && now - big.rectAt > 120 && view.covers;
  },
};
export type TvHost = typeof host;
(window as unknown as { __tv: TvHost }).__tv = host;

// Nobody has looked for a while: the file is let go (its drive can sleep, or be unplugged).
window.setInterval(() => {
  if (feed.open && feed.paused && performance.now() - feed.since > LET_GO_MS) stopFeed();
}, 5000);

// Gone with the page (a reload while developing).
window.addEventListener("beforeunload", () => void feedApi.stop());

// For looking at it in the dev copy (SPEC §15.4).
if (import.meta.env.DEV) (window as unknown as { __tvState: unknown }).__tvState = () => ({ stage, feed: { ...feed }, big: { ...big, on: big.on?.title }, reels: reels.map((r) => [r.file, r.has]), inSight, busy, open: view.open });
