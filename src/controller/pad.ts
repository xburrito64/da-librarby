// The controller in the page: what's held on it (told by the backend) becomes presses, repeated while a
// direction is held, and each press goes to whoever is in front: the keyboard on the screen, the player,
// or else the library (moving.ts). While it's in use the page carries `is-pad`: no mouse pointer, nothing
// lit up by a mouse lying still, the buttons' meanings along the bottom (PadHints), and everything a bit
// bigger, for the sofa.
import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { setSofaScale } from "../ui/scale";
import { getSetting, setSetting } from "../ui/settings";
import { eased, heldButtons, isDir, repeatAfter, stickDir, type Dir, type PadButton, type PadKind, type PadState } from "./rules";

export interface PadPress {
  button: PadButton;
  /** Held on, not pressed again. */
  repeat: boolean;
  /** It was only just picked up: show where you are, and press nothing yet. */
  look?: boolean;
}

/** Answers a press; false: not mine. */
type Handler = (press: PadPress) => boolean;
/** Called every frame while a stick or trigger is moved. */
type Turner = (axes: { x: number; y: number; left: number; right: number }, ms: number) => boolean;

export interface PadSettings {
  /** How strongly it vibrates. */
  rumble: "off" | "soft" | "full";
  /** How much bigger everything gets while it's used. */
  size: number;
}

const SETTING = "ui.pad";
export const PAD_DEFAULTS: PadSettings = { rumble: "full", size: 1.2 };

let settings = PAD_DEFAULTS;
let state: PadState | null = null;
/** It's what's being used right now (rather than the mouse or keyboard). */
let on = false;
let held = new Set<PadButton>();
let stick: Dir | null = null;
let lastTouch = -Infinity;

// ---------- For the page to follow ----------

export interface PadView {
  on: boolean;
  /** One is connected. */
  here: boolean;
  kind: PadKind;
  name: string;
  battery: number | null;
  settings: PadSettings;
}

let view: PadView = { on: false, here: false, kind: "xbox", name: "", battery: null, settings };
const followers = new Set<() => void>();

function tell() {
  const next: PadView = {
    on,
    here: (state?.pads ?? 0) > 0,
    kind: state?.kind ?? "xbox",
    name: state?.name ?? "",
    battery: state?.battery ?? null,
    settings,
  };
  if ((Object.keys(next) as (keyof PadView)[]).every((k) => next[k] === view[k])) return;
  view = next;
  followers.forEach((f) => f());
}

export function usePad() {
  return useSyncExternalStore(
    (f) => {
      followers.add(f);
      return () => followers.delete(f);
    },
    () => view,
  );
}

export const padView = () => view;

export function setPadSettings(change: Partial<PadSettings>) {
  settings = { ...settings, ...change };
  setSetting(SETTING, settings);
  if (on) setSofaScale(settings.size);
  tell();
}

// ---------- Who answers ----------

const handlers: Handler[] = [];
const turners: Turner[] = [];

/** The latest to ask is asked first. */
export function onPadPress(handler: Handler) {
  handlers.unshift(handler);
  return () => void handlers.splice(handlers.indexOf(handler), 1);
}

export function onPadTurn(turner: Turner) {
  turners.unshift(turner);
  return () => void turners.splice(turners.indexOf(turner), 1);
}

/** After a press; when it's picked up, put down or connected; and when the mouse is really used again. */
type PadEvent = "press" | "up" | "down" | "hello" | "mouse";
const listeners = new Set<(event: PadEvent) => void>();
export function onPad(listener: (event: PadEvent) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function press(button: PadButton, repeat: boolean) {
  // Picked up: the first press only shows where you are, unless it's a video that's playing.
  const woke = !on;
  pickUp();
  // (Lets whatever goes by "was it the keyboard?" know it wasn't the mouse.)
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Gamepad", bubbles: true }));
  const look = woke && button === "ok" && !document.querySelector(".player:not(.player--corner), .tv-over.is-big");
  handlers.some((h) => h({ button, repeat, look }));
  listeners.forEach((l) => l("press"));
}

// ---------- Picking it up and putting it down ----------

/** The size stays until the mouse is really used again, not just bumped. */
let bigger = false;

/** The pointer is out of the way: what the mouse does right then is our own doing (highest `performance.now()`). */
let ourOwn = 0;
let looked = 0;
function hidePointer() {
  // (Looked at again now and then: it can come back by itself, say after a dialog of Windows'.)
  if (performance.now() - looked < 1500) return;
  looked = performance.now();
  ourOwn = looked + 500;
  // (Once the page has said it wants none.)
  window.setTimeout(() => on && void invoke("controller_pointer", { hide: true }).catch(() => {}), 60);
}

function pickUp() {
  if (!bigger) {
    bigger = true;
    setSofaScale(settings.size);
  }
  // (Back to the page when the window's in front but something else had it.)
  if (!document.hasFocus()) getCurrentWebview().setFocus().catch(() => {});
  hidePointer();
  if (on) return;
  on = true;
  document.documentElement.classList.add("is-pad");
  listeners.forEach((l) => l("up"));
  tell();
}

function putDown() {
  if (!on) return;
  on = false;
  looked = 0;
  void invoke("controller_pointer", { hide: false }).catch(() => {});
  document.documentElement.classList.remove("is-pad");
  listeners.forEach((l) => l("down"));
  tell();
}

/** Steam can turn a controller into a mouse and keyboard of its own. What it presses along with a real press
 *  is the same press again. */
const ECHO_MS = 120;
/** How far the mouse has to go in one sweep (px); a pause this long starts a new one (ms). */
const SWEEP = 24;
const SWEEP_PAUSE_MS = 300;

/** Also in the frame of the TV, which has a window of its own. */
export function watchMouse(where: Window = window) {
  let moved = 0;
  let last = 0;
  let from: { x: number; y: number } | null = null;
  const echo = () => on && (performance.now() - lastTouch < ECHO_MS || held.size > 0 || stick != null);
  where.addEventListener(
    "mousemove",
    (e) => {
      if (!on || !e.isTrusted || echo()) return;
      if (performance.now() < ourOwn) {
        moved = 0;
        from = null;
        return;
      }
      // (A bumped table isn't the mouse being used, however often it happens in an evening.)
      if (e.timeStamp - last > SWEEP_PAUSE_MS) moved = 0;
      last = e.timeStamp;
      // (The page moving under a still mouse isn't the mouse moving.)
      if (from) moved += Math.abs(e.screenX - from.x) + Math.abs(e.screenY - from.y);
      from = { x: e.screenX, y: e.screenY };
      if (moved > SWEEP) {
        moved = 0;
        from = null;
        putDown();
      }
    },
    true,
  );
  where.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isTrusted || echo()) return;
      putDown();
      if (bigger) {
        bigger = false;
        // (After the click: it should land where it was aimed.)
        window.setTimeout(() => {
          if (bigger) return;
          setSofaScale(1);
          listeners.forEach((l) => l("mouse"));
        }, 400);
      }
    },
    true,
  );
  where.addEventListener(
    "keydown",
    (e) => {
      if (!on || !e.isTrusted) return;
      if (echo()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      } else putDown();
    },
    true,
  );
}

// ---------- What the backend tells ----------

let repeating: { button: PadButton; n: number; at: number } | null = null;
let frame = 0;
let lastFrame = 0;

/** Held-on directions, sticks and triggers, for as long as there's something held. */
function run(now: number) {
  frame = 0;
  const ms = Math.min(50, now - lastFrame);
  lastFrame = now;
  if (repeating && now >= repeating.at) {
    const { button, n } = repeating;
    repeating = { button, n: n + 1, at: now + repeatAfter(n + 1) };
    press(button, true);
  }
  const [, , x, y, left, right] = state?.axes ?? [0, 0, 0, 0, 0, 0];
  if (x || y || left || right) {
    if (x || y) pickUp();
    turners.some((t) => t({ x: eased(x), y: eased(y), left, right }, ms));
  }
  if (repeating || x || y || left || right) frame = requestAnimationFrame(run);
}

function keepGoing() {
  if (frame) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(run);
}

function hear(next: PadState) {
  const before = state;
  state = next;
  const now = heldButtons(next, held);
  const dir = stickDir(next.axes[0], next.axes[1], stick);
  if (next.fresh || !before) {
    // What was already held when the app came to the front was meant for something else.
    held = now;
    stick = dir;
    repeating = null;
    if (next.pads > (before?.pads ?? 0)) listeners.forEach((l) => l("hello"));
    return tell();
  }
  if (next.pads > before.pads) listeners.forEach((l) => l("hello"));
  if (next.pads === 0) putDown();
  const pressed = [...now].filter((b) => !held.has(b));
  const turned = dir && dir !== stick ? dir : null;
  if (pressed.length > 0 || turned || dir) lastTouch = performance.now();
  held = now;
  stick = dir;
  tell();
  if (repeating && !held.has(repeating.button) && stick !== repeating.button) repeating = null;
  for (const button of turned ? [...pressed, turned] : pressed) {
    press(button, false);
    if (isDir(button) || button === "more") repeating = { button, n: 0, at: performance.now() + repeatAfter(0) };
  }
  if (repeating || next.axes.slice(2).some((a) => a !== 0)) keepGoing();
}

export function initPad() {
  getSetting<Partial<PadSettings>>(SETTING).then((saved) => {
    settings = { ...PAD_DEFAULTS, ...saved };
    tell();
  });
  watchMouse();
  void listen<PadState>("controller", (e) => hear(e.payload));
  invoke<PadState | null>("controller_state")
    .then((s) => s && !state && hear(s))
    .catch(() => {});
}
