// Going around the library with a controller: from thing to thing in the direction pressed (the arrow
// keys' own way of choosing, ui/keyboardNav.ts), in whatever is in front: a menu, a dialog, or the page.
import { getCurrentWindow } from "@tauri-apps/api/window";
import { playSound } from "../theme/sound";
import { currentTheme } from "../theme/theme";
import { findTheme } from "../theme/themes";
import { forget, libraryTargets, moveTo, nearest, READ } from "../ui/keyboardNav";
import { choose as openChoices } from "./PadChoices";
import { openKeys } from "./PadKeys";
import { onPad, onPadPress, onPadTurn, padView, type PadPress } from "./pad";
import { highlight } from "./highlight";
import { isDir, type Dir, type PadButton } from "./rules";
import { BUMP, feel } from "./rumble";

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** Anything that can be pressed or changed in a dialog. */
const CONTROLS = "button, select, input, textarea, a[href], [role='button'], [tabindex='0']";

/** What's in front: a menu, the topmost dialog (not Settings being warmed up out of sight), or nothing. */
export function layer(): HTMLElement | null {
  const menu = document.querySelector<HTMLElement>(".ctx-menu");
  if (menu) return menu;
  return [...document.querySelectorAll<HTMLElement>(".modal")].filter((m) => !m.closest(".settings-warmup, [inert]")).pop() ?? null;
}

const inSight = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true });
};

/** Everything to go to within `root`. */
export function targetsIn(root: Element, selector = CONTROLS) {
  return [...root.querySelectorAll<HTMLElement>(selector)].filter(
    (el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && !el.closest("[inert]") && inSight(el),
  );
}

const targets = () => {
  const front = layer();
  return front ? targetsIn(front) : libraryTargets(true);
};

/** Shows where you are: chosen by the page itself, it's not always drawn as chosen (after a mouse click it
 *  isn't), unless nothing was before. */
export function go(el: HTMLElement, quiet = false) {
  if (document.activeElement !== el) (document.activeElement as HTMLElement | null)?.blur?.();
  moveTo(el, quiet);
  if (!el.closest(ELSEWHERE)) lastChosen = el;
  mark();
}

/** The one that's drawn as chosen. The browser only draws it while the page has the keyboard's attention, which
 *  a window in front doesn't always have: so it's marked as well (`[data-at]`, beside every `:focus-visible`). */
let marked: Element | null = null;
function mark() {
  const at = padView().on && document.activeElement !== document.body ? document.activeElement : null;
  if (at === marked && (!at || at.hasAttribute("data-at"))) {
    // (It may have moved: a picture above it arrived, everything got bigger.)
    if (at) highlight(at as HTMLElement);
    return;
  }
  marked?.removeAttribute("data-at");
  if (marked instanceof HTMLElement) uncover(covered(marked));
  marked = at;
  at?.setAttribute("data-at", "");
  highlight(at as HTMLElement | null);
}

/** While the controller is used something is always chosen: what was chosen may be gone by itself (a row that
 *  changed, a message that closed). Only the second time it's missed, as a page may just be opening. */
let missed = 0;
function keepWatch() {
  if (!padView().on) return;
  const free = document.querySelector(".player:not(.player--corner), .tv-over.is-big, .pad-keys") == null;
  if (free && !chosen()) {
    if (++missed >= 3) {
      missed = 0;
      settle();
      comeBack();
    }
  } else missed = 0;
  mark();
}

const chosen = () => {
  const el = document.activeElement as HTMLElement | null;
  return el && el !== document.body && targets().includes(el) ? el : null;
};

/** Where to start in a dialog or menu that just opened: what it's mostly for, or what's picked in it. */
function start(root: HTMLElement) {
  const all = targetsIn(root);
  const best = ["[aria-checked='true'].ctx-menu__item", ".is-main", ".settings__nav.is-active", ".btn--primary", ".rate button", ".is-on"]
    .map((s) => all.find((el) => el.matches(s)))
    .find(Boolean);
  return best ?? all.find((el) => !/close/.test(el.className)) ?? all[0];
}

/** What was chosen under each dialog, to come back to. */
const under: { root: HTMLElement; el: HTMLElement | null }[] = [];

/** Something may have opened or closed: makes sure something in front is chosen. */
export function settle() {
  const front = layer();
  let back: HTMLElement | null = null;
  while (under.length > 0 && !under[under.length - 1].root.isConnected) back = under.pop()!.el ?? back;
  if (front && !under.some((u) => u.root === front)) under.push({ root: front, el: lastChosen });
  if (chosen()) return;
  if (front) {
    const el = (back?.isConnected && front.contains(back) && back) || start(front);
    if (el) go(el, true);
  } else if (back?.isConnected && inSight(back)) go(back, true);
}

let lastChosen: HTMLElement | null = null;
const ELSEWHERE = ".ctx-menu, .modal, .pad-keys, .player";
document.addEventListener("focusin", (e) => {
  if (!(e.target as HTMLElement).closest(ELSEWHERE)) lastChosen = e.target as HTMLElement;
  mark();
});

function settleSoon() {
  for (const ms of [40, 200, 480, 900]) window.setTimeout(settle, ms);
}

/** Back from a video: where you were, or the first thing on screen. */
export function comeBack() {
  if (layer() || chosen()) return;
  const all = libraryTargets(true);
  const to = lastChosen && all.includes(lastChosen) ? lastChosen : firstInView(all);
  if (to) go(to, true);
}

const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth + 1;
};

/** The first thing on screen, near its left top. */
function firstInView(all: HTMLElement[]) {
  const top = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
  const seen = all
    .filter((el) => !el.closest(".nav"))
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.top >= (top > window.innerHeight / 2 ? 0 : top) - 4 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth + 1)
    .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
  return seen[0]?.el ?? all.find((el) => !el.closest(".nav")) ?? all[0];
}

function bump() {
  feel(BUMP);
  return true;
}

function setValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** A slider, one step that way. */
export function slide(at: HTMLInputElement, dir: "left" | "right") {
  const step = Number(at.step) || 1;
  const value = Math.min(Number(at.max), Math.max(Number(at.min), Number(at.value) + (dir === "right" ? step : -step)));
  if (value === Number(at.value)) return bump();
  setValue(at, String(value));
  return true;
}

function move(dir: Dir) {
  const all = targets();
  if (all.length === 0) return bump();
  const at = chosen();
  const r = at?.getBoundingClientRect();
  const seen = r && r.bottom > 0 && r.top < window.innerHeight;
  if (!at || !seen) {
    // (Nothing chosen, or scrolled away from it: on from what's on screen.)
    const front = layer();
    // (From where you were, if that's still on screen: the mouse was only used in between.)
    const was = !at && lastChosen && all.includes(lastChosen) && onScreen(lastChosen) ? lastChosen : null;
    const to = front && !at ? start(front) : (was ?? firstInView(all));
    if (to) go(to);
    return true;
  }
  if (at instanceof HTMLInputElement && at.type === "range" && (dir === "left" || dir === "right")) return slide(at, dir);
  // (A small message lies over the page: only gone to when there's nothing else that way.)
  const note = (el: HTMLElement) => el.closest(".update-note") != null;
  const to = nearest(at, note(at) ? all : all.filter((el) => !note(el)), dir) ?? nearest(at, all, dir);
  if (!to) return bump();
  go(to);
  return true;
}

/** What's covered on what's chosen (the spoiler veil). */
const covered = (el: Element | null) => (el ? [...el.querySelectorAll<HTMLElement>(".veil, .veil-text")].map((v) => v.parentElement!) : []);
const uncover = (what: HTMLElement[]) => what.forEach((el) => el.classList.remove("is-peek"));

/** Looks under the veil, as resting the mouse on it does, until you look away or press again. */
function peek(el: HTMLElement) {
  const under = covered(el);
  if (under.some((u) => u.classList.contains("is-peek"))) return uncover(under);
  under.forEach((u) => u.classList.add("is-peek"));
  playSound("select");
}

/** Presses what's chosen, as a click or Enter would. */
export function press(el: HTMLElement) {
  if (el instanceof HTMLSelectElement) {
    openChoices(el, (value) => {
      setValue(el, value);
      go(el, true);
    });
  } else if (el instanceof HTMLInputElement && /^(text|search|password|url|)$/.test(el.getAttribute("type") ?? "")) openKeys(el);
  else if (el instanceof HTMLInputElement && el.type === "range") return;
  else if (el.matches("button, a, input, summary")) el.click();
  else el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  settleSoon();
}

const escape = () => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const click = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  el?.click();
  return el != null;
};
const page = () => document.querySelector<HTMLElement>(".tp") ?? document.querySelector<HTMLElement>(".people-page") ?? document.querySelector<HTMLElement>(".browse");

/** Back to where it was, one step at a time: out of a menu, a page, the search, to Home, to the top of it. */
function back() {
  if (layer() || document.querySelector(".tp, .people-page")) {
    escape();
    settleSoon();
    return true;
  }
  if (click(".nav__search-clear")) {
    playSound("back");
    void startAgain();
    return true;
  }
  const home = document.querySelector<HTMLElement>(".nav__tab");
  if (home && !home.classList.contains("is-active")) {
    home.click();
    void startAgain();
    return true;
  }
  const top = page();
  if (top && top.scrollTop > 60) {
    top.scrollTo({ top: 0, behavior: "smooth" });
    playSound("back");
    void startAgain();
    return true;
  }
  return bump();
}

/** The page being gone to: only the latest one gets to choose something. */
let going = 0;

/** On another page: starts at the first thing there. */
async function startAgain() {
  const mine = ++going;
  forget();
  const from = document.activeElement;
  for (const ms of [260, 350]) {
    await wait(ms);
    // (Gone on in the meantime.)
    if (mine !== going || layer() || (chosen() && document.activeElement !== from)) return;
    const to = firstInView(libraryTargets(false));
    if (to) return go(to, true);
  }
}

/** The menu a right click opens. */
function more() {
  const el = chosen();
  if (!el || layer()) return bump();
  const r = el.getBoundingClientRect();
  const asked = !el.dispatchEvent(
    new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + Math.min(r.width * 0.6, 140), clientY: r.top + Math.min(r.height * 0.4, 160) }),
  );
  if (!asked) return bump();
  playSound("select");
  settleSoon();
  return true;
}

/** The tabs of what's in front: Settings' parts, a show's seasons, or the library's pages. */
function tab(by: number) {
  const front = layer();
  const where = front ? (front.querySelector(".settings__nav") ? ".settings__nav" : null) : document.querySelector(".tp") ? ".seasons__tab" : ".nav__tab";
  const all = where ? [...(front ?? document).querySelectorAll<HTMLElement>(where)].filter((el) => !el.closest(".settings-warmup") || front) : [];
  const at = all.findIndex((el) => el.classList.contains("is-active"));
  const to = all[at < 0 ? 0 : at + by];
  // Settings come after the last page, with parts of their own: on to the right, and back out to the left.
  if (!to && where === ".nav__tab" && by > 0 && openSettings()) return true;
  if (!to && where === ".settings__nav" && by < 0) return back();
  if (!to) return bump();
  to.click();
  // (On the tab itself until its page is there, so there's always something chosen.)
  go(to, true);
  if (where === ".nav__tab") void startAgain();
  else settleSoon();
  return true;
}

function openSettings() {
  const gear = document.querySelector<HTMLElement>(".nav__end .icon-btn[title='Settings']");
  if (!gear) return false;
  going++;
  // (To come back to.)
  go(gear, true);
  gear.click();
  settleSoon();
  return true;
}

/** A screenful on, and what's in the middle of it is chosen. */
async function leaf(by: number) {
  const at = scroller();
  if (!at) return;
  const from = at.scrollTop;
  at.scrollBy({ top: by * at.clientHeight * 0.8, behavior: "smooth" });
  playSound("move");
  await wait(420);
  if (Math.abs(at.scrollTop - from) < 4) return void bump();
  const x = (document.activeElement as HTMLElement | null)?.getBoundingClientRect().left ?? 0;
  const middle = window.innerHeight * 0.45;
  const near = targets()
    .filter((el) => at.contains(el))
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.top > 60 && r.bottom < window.innerHeight)
    .sort((a, b) => Math.abs(a.r.top + a.r.height / 2 - middle) + Math.abs(a.r.left - x) * 0.5 - Math.abs(b.r.top + b.r.height / 2 - middle) - Math.abs(b.r.left - x) * 0.5)[0];
  if (near) {
    near.el.focus({ preventScroll: true });
    mark();
  }
}

/** What the right stick scrolls: what's around the chosen thing, or the page in front. */
function scroller(): HTMLElement | null {
  const goes = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  const front = layer();
  for (let el = chosen()?.parentElement ?? null; el && el !== front?.parentElement; el = el.parentElement) if (goes(el)) return el;
  if (front) return [front, ...front.querySelectorAll<HTMLElement>("*")].find(goes) ?? null;
  return page();
}

/** "What shall we watch?", from anywhere. */
async function tonight() {
  if (layer()) return bump();
  if (!document.querySelector(".nav__tab")?.classList.contains("is-active")) {
    click(".nav__tab");
    await wait(320);
  }
  const button = document.querySelector<HTMLElement>(".tonight-btn");
  if (!button) return bump();
  // (To come back to.)
  button.focus({ preventScroll: true });
  button.click();
  await wait(60);
  const front = layer();
  if (front) under.push({ root: front, el: button });
  // (Its cards open one after another; the first is chosen once it has.)
  for (let i = 0; i < 24; i++) {
    await wait(200);
    const card = document.querySelector<HTMLElement>(".pick.is-open .pick__play:not(:disabled)");
    if (card && inSight(card)) return go(card, true);
    if (!document.querySelector(".tonight")) return;
  }
}

function menu() {
  if (layer()) return back();
  // (Something playing in the corner: back to it.)
  if (!click(".player--corner .player__btn[title^='Back to the big']")) openSettings();
  settleSoon();
  return true;
}

const toggleFullscreen = async () => {
  const w = getCurrentWindow();
  await w.setFullscreen(!(await w.isFullscreen()));
};

export function initMoving() {
  // The library only fills the screen for the controller: with the mouse there'd be no window to close or move.
  window.setInterval(keepWatch, 250);
  onPad((event) => {
    // (Put down: the mouse shows where it is by itself, so nothing's left lit up; it's remembered, to go on from.)
    if (event === "down" && marked && document.activeElement === marked && !marked.matches("input, textarea")) (marked as HTMLElement).blur();
    if (event === "press" || event === "up" || event === "down") mark();
    if (event === "mouse" && !document.querySelector(".player:not(.player--corner)")) void getCurrentWindow().setFullscreen(false);
  });
  onPadPress(({ button, repeat, look }: PadPress) => {
    if (look) {
      if (!chosen()) {
        const front = layer();
        const to = front ? start(front) : firstInView(targets());
        if (to) go(to);
      } else go(chosen()!);
      return true;
    }
    if (isDir(button)) return move(button);
    if (repeat) return true;
    const does: Partial<Record<PadButton, () => unknown>> = {
      ok: () => {
        const el = chosen();
        if (el) press(el);
        else move("down");
      },
      back,
      more,
      search: () => {
        const box = document.querySelector<HTMLInputElement>(".nav__search input");
        if (layer() || !box) return bump();
        openKeys(box);
      },
      lb: () => tab(-1),
      rb: () => tab(1),
      lt: () => leaf(-1),
      rt: () => leaf(1),
      view: () => void tonight(),
      menu,
      r3: () => void toggleFullscreen(),
      // Peeks, or it's the theme's toy: Snowdin's sign, with the dog asleep on it.
      l3: () => (covered(chosen()).length > 0 ? peek(chosen()!) : findTheme(currentTheme())?.extras?.brandClick ? click(".nav__brand") : bump()),
    };
    does[button]?.();
    return true;
  });
  let left = 0;
  onPadTurn(({ y }, ms) => {
    const at = y ? scroller() : null;
    if (!at) return false;
    // (Whole pixels, and what's over goes to the next frame: slow turns would never get anywhere.)
    left += y * ms * 2.6;
    const whole = Math.trunc(left);
    left -= whole;
    at.scrollTop += whole;
    return true;
  });
}

// ---------- What the buttons do here ----------

/** For the line along the bottom. */
export function hintsHere(): [PadButton, string][] {
  const front = layer();
  const el = document.activeElement;
  const hints: [PadButton, string][] = [];
  if (el instanceof HTMLInputElement && el.type === "range") hints.push(["left", "Less"], ["right", "More"]);
  else if (el instanceof HTMLSelectElement) hints.push(["ok", "Choose"]);
  else if (el instanceof HTMLInputElement) hints.push(["ok", "Type"]);
  else if (el?.matches(".ep, .ccard__main, .extra, .pick__play, .upnext__card")) hints.push(["ok", "Play"]);
  else if (el?.matches(".card, .person")) hints.push(["ok", "Open"]);
  else if (el?.matches(".tv-row__go")) hints.push(["ok", "Watch TV"]);
  else if (el?.matches(".tv-row__other")) hints.push(["ok", "Switch to it"]);
  else if (!el?.matches(READ)) hints.push(["ok", "Choose"]);
  if (front) return [...hints, ["back", front.matches(".ctx-menu") ? "Never mind" : "Close"], ...(front.querySelector(".settings__nav") ? ([["rb", "Next part"]] as [PadButton, string][]) : [])];
  const deeper = document.querySelector(".tp, .people-page");
  const home = document.querySelector(".nav__tab")?.classList.contains("is-active");
  if (el?.matches(".card, .ccard__main, .ep, .extra, .tp .seasons__tab")) hints.push(["more", "More"]);
  if (covered(el).length > 0) hints.push(["l3", el!.querySelector(".is-peek") ? "Cover it" : "Peek"]);
  if (deeper || !home) hints.push(["back", deeper ? "Back" : "Home"]);
  hints.push(["search", "Search"]);
  if (deeper ? document.querySelectorAll(".seasons__tab").length > 1 : true) hints.push(["rb", deeper ? "Next season" : [...document.querySelectorAll(".nav__tab")].pop()?.classList.contains("is-active") ? "Settings" : "Next page"]);
  if (!deeper) hints.push(["view", "Pick for me"]);
  return hints;
}
