// What's chosen with the controller: something of the theme's own that goes from thing to thing, instead of a
// box round it. A will-o'-the-wisp in Hollow's Eve, the heart in Snowdin, a lock-on in Neon, a poster's bulbs
// in Velvet, the editor's red pencil in Paper, a ring with rabbit ears in Mochi. How they look: highlight.css.
//
// It's one and the same all the time, and follows what's chosen as if on a rubber band: the further behind,
// the faster, so it never jumps however fast you go. It lies in the page itself, so it scrolls along.
import { currentTheme } from "../theme/theme";

/** `cover`: round a picture, with all there is to show; `row`: something wide; `small`: a button, a tab. */
type Kind = "cover" | "row" | "small";

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

let mark: HTMLElement | null = null;
/** What it's on now, and its part that's lit up. */
let on: HTMLElement | null = null;
let lit: HTMLElement | null = null;
/** What's drawn: it's only drawn anew when that changes, or when it arrives somewhere in peace. */
let drawn = "";
/** Where it is now (x, y, width, height), how fast that's changing, and the size it was drawn for. */
let now = [0, 0, 0, 0];
let speed = [0, 0, 0, 0];
let size = [1, 1];
let frame = 0;
let lastFrame = 0;
let lastMove = 0;
/** Still on its way, or what it's on may be (a row that's scrolling), until then (`performance.now()`). */
let awake = 0;
/** The row it's riding in, and how far that had scrolled. */
let row: HTMLElement | null = null;
let rowAt = 0;

/** The part of it that lights up: its picture, not its name under it (Mochi's covers are one white card). */
function partOf(el: HTMLElement): HTMLElement {
  const box = el.closest<HTMLElement>(".nav__search");
  if (box) return box;
  const theme = currentTheme();
  if (theme === "mochi" || (theme === "snowdin" && el.matches(".ccard__main"))) return el;
  return el.querySelector<HTMLElement>(":scope > :is(.card__art, .ccard__art)") ?? el;
}

function kindOf(el: HTMLElement, w: number, h: number): Kind {
  if (el.matches(".card, .ccard__main")) return "cover";
  return w <= 340 && h <= 84 ? "small" : "row";
}

const PAGES = ".browse, .tp, .people-page, .settings__main";

/** What it's laid in: the page or list that scrolls up and down around it, or what floats. Not the row it's in:
 *  that would cut it off on its way to the next one. */
function groundOf(el: HTMLElement) {
  let ground = el.parentElement;
  for (; ground && ground !== document.body; ground = ground.parentElement) {
    const s = getComputedStyle(ground);
    if (/auto|scroll/.test(s.overflowY) && (ground.scrollHeight > ground.clientHeight + 1 || ground.matches(PAGES))) {
      // (Things are placed from it only when it's positioned itself.)
      if (s.position === "static") ground.setAttribute("data-pad-ground", "");
      return ground;
    }
    if (/fixed|absolute|sticky/.test(s.position)) return ground;
  }
  return document.body;
}

/** Where `el` lies in `ground`, as laid out: a cover that's just rising doesn't count. */
function placeIn(ground: HTMLElement, el: HTMLElement) {
  let x = 0;
  let y = 0;
  let up: HTMLElement | null = el;
  while (up && up !== ground) {
    x += up.offsetLeft;
    y += up.offsetTop;
    const next: Element | null = up.offsetParent;
    if (next instanceof HTMLElement && next !== ground) {
      x += next.clientLeft;
      y += next.clientTop;
    }
    up = next as HTMLElement | null;
  }
  if (!up) {
    const a = el.getBoundingClientRect();
    const b = ground.getBoundingClientRect();
    return [a.left - b.left - ground.clientLeft + ground.scrollLeft, a.top - b.top - ground.clientTop + ground.scrollTop];
  }
  // (A row in between has scrolled by itself.)
  for (let row = el.parentElement; row && row !== ground; row = row.parentElement) {
    x -= row.scrollLeft;
    y -= row.scrollTop;
  }
  return [x, y];
}

/** Whether it can be seen yet: a card that's still opening fades its buttons in. */
function showing(el: HTMLElement) {
  let seen = 1;
  for (let up: HTMLElement | null = el; up && seen > 0.3; up = up.parentElement) seen *= Number(getComputedStyle(up).opacity);
  return seen > 0.3;
}

// ---------- What each theme draws ----------

/** Drawn by hand: an oval round something small (made to its size)... */
const oval = (w: number, h: number) =>
  "M 22 6 C 60 -14 105 8 103 50 C 101 96 52 114 18 103 C -10 92 -9 26 26 4 C 42 -5 72 -7 92 6".replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${((x * w) / 100).toFixed(1)} ${((y * h) / 100).toFixed(1)}`);
/** ...and once round the corners of anything bigger, a bit past where it began. No line is quite straight, but
 *  a long one isn't any wobblier than a short one. */
const loop = (w: number, h: number) =>
  `M -4 -9 C ${w * 0.3} -14 ${w * 0.7} -8 ${w + 8} -10 C ${w + 13} ${h * 0.3} ${w + 6} ${h * 0.7} ${w + 9} ${h + 8} C ${w * 0.7} ${h + 13} ${w * 0.3} ${h + 6} -9 ${h + 9} C -13 ${h * 0.7} -6 ${h * 0.3} -10 -6 C ${w * 0.15} -13 ${w * 0.4} -16 ${Math.min(w * 0.75, 260)} -14`;

const FLAME = `<svg class="pm-wisp" viewBox="0 0 44 58" aria-hidden="true">
  <path class="pm-wisp__out" d="M23 1c2 9 15 16 17 31 2 14-7 25-18 25S2 47 4 33C5 25 11 22 12 14c4 2 6 5 6 9 4-5 6-13 5-22z"/>
  <path class="pm-wisp__in" d="M23 19c1 6 10 11 10 21 0 8-5 13-11 13s-11-5-11-12c0-5 3-8 5-12 2 1 3 3 3 5 3-4 4-9 4-15z"/>
  <path class="pm-wisp__face" d="M17 37.500v4M27 37.500v4M18.500 46q3.500 3 7 0"/>
</svg>`;

const HEART = `<svg class="pm-heart" viewBox="0 0 9 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z"/></svg>`;
const STAR = `<svg class="pm-star" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 0h1v2h1v1h2v1H5v1H4v2H3V5H2V4H0V3h2V2h1z"/></svg>`;

const EAR = `<svg class="pm-ear" viewBox="0 0 34 56" aria-hidden="true"><path class="pm-ear__out" d="M6 56C1 36 3 6 14 3c12-3 18 30 14 53"/><path class="pm-ear__in" d="M12 52c-3-15-1-35 3-37s9 20 7 37"/></svg>`;

function draw(theme: string, kind: Kind, w: number, h: number, radius: string) {
  switch (theme) {
    case "hollow":
      return `<i class="pm-glow"></i>${kind === "small" ? "" : `<i class="pm-embers">${"<b></b>".repeat(6)}</i>`}${FLAME}`;
    case "snowdin":
      return kind === "cover" ? `${STAR.repeat(3)}${HEART}` : `<i class="pm-frame"></i>`;
    case "neon":
      return `<i class="pm-scan"></i>${"<b></b>".repeat(4)}${kind === "small" ? "" : `<em>P1</em>`}`;
    case "paper":
      return `<svg class="pm-pencil" aria-hidden="true"><path pathLength="1" d="${kind === "small" ? oval(w, h) : loop(w, h)}"/></svg>`;
    case "mochi":
      return `<i class="pm-ears">${EAR}${EAR}</i><i class="pm-ring"></i>`;
    default: {
      if (kind !== "cover") return `<i class="pm-ring"></i>`;
      // A poster's box of bulbs: just as many as fit evenly round it, every other one lit in turn.
      const gap = 9;
      const r = (parseFloat(radius) || 0) + gap;
      const bulbs = Math.round((2 * (w + h + gap * 4) - 1.72 * r) / 34) * 2;
      const box = (cls: string, more = "") => `<rect class="${cls}" x="${-gap}" y="${-gap}" width="${w + gap * 2}" height="${h + gap * 2}" rx="${r}" ${more}/>`;
      return `<i class="pm-ring"></i><svg class="pm-bulbs" aria-hidden="true">${box("pm-box")}${box("pm-dark", `pathLength="${bulbs}"`)}${box("pm-lit", `pathLength="${bulbs}"`)}${box("pm-lit pm-lit--b", `pathLength="${bulbs}"`)}</svg>`;
    }
  }
}

// ---------- Following ----------

/** How each one follows: how hard it's pulled, and how much it's held back (1: it stops dead, less: it bounces). */
const PULL: Record<string, [number, number]> = {
  hollow: [620, 0.9],
  snowdin: [900, 1],
  neon: [1500, 1],
  mochi: [620, 0.68],
  velvet: [800, 1],
  paper: [900, 1],
};

function put() {
  if (!mark) return;
  mark.style.transform = `translate(${now[0].toFixed(2)}px,${now[1].toFixed(2)}px) scale(${(now[2] / size[0]).toFixed(4)},${(now[3] / size[1]).toFixed(4)})`;
}

/** A row that slides takes it along with its covers: only the way from one to the next is its own. */
function ride() {
  const track = lit?.closest<HTMLElement>(".row__track") ?? null;
  const at = track?.scrollLeft ?? 0;
  if (track && track === row) now[0] -= at - rowAt;
  row = track;
  rowAt = at;
}

function goal(): number[] | null {
  const ground = mark?.parentElement;
  if (!ground || !lit?.isConnected) return null;
  return [...placeIn(ground, lit), lit.offsetWidth, lit.offsetHeight];
}

function follow(time: number) {
  frame = 0;
  const to = goal();
  if (!to) return;
  ride();
  const [pull, hold] = PULL[currentTheme()] ?? PULL.velvet;
  const drag = 2 * Math.sqrt(pull) * hold;
  // (After a hiccup it carries on from where it was, rather than making up for it in one jump.)
  let left = Math.min(0.018, (time - lastFrame) / 1000);
  lastFrame = time;
  // (In small steps, so it behaves the same on every screen.)
  for (; left > 0; left -= 0.004) {
    const dt = Math.min(0.004, left);
    for (let i = 0; i < 4; i++) {
      speed[i] += (pull * (to[i] - now[i]) - drag * speed[i]) * dt;
      now[i] += speed[i] * dt;
    }
  }
  const there = to.every((t, i) => Math.abs(t - now[i]) < 0.3 && Math.abs(speed[i]) < 4);
  if (there) {
    now = to;
    speed = [0, 0, 0, 0];
  }
  put();
  if (!there || time < awake) frame = requestAnimationFrame(follow);
}

function wake(ms: number) {
  awake = Math.max(awake, performance.now() + ms);
  if (frame) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(follow);
}

// (The row it's in scrolls: along with it.)
document.addEventListener("scroll", (e) => mark && on && (e.target as Node).contains(on) && e.target !== mark.parentElement && wake(150), { capture: true, passive: true });

/** Puts it on `el`; null: nothing's chosen with the controller any more. */
export function highlight(el: HTMLElement | null) {
  if (!el || !el.isConnected || !showing(el)) {
    // (Looked at again in a moment: moving.ts's keepWatch.)
    mark?.remove();
    mark = null;
    on = lit = row = null;
    drawn = "";
    return;
  }
  const theme = currentTheme();
  const part = partOf(el);
  const w = part.offsetWidth;
  const h = part.offsetHeight;
  if (!w || !h) return;
  const ground = groundOf(part);
  const moved = on !== el;
  const before = mark?.isConnected ? mark.getBoundingClientRect() : null;
  const fresh = !mark;
  if (!mark) {
    mark = document.createElement("span");
    mark.setAttribute("aria-hidden", "true");
  }
  on = el;
  lit = part;

  let there = fresh || still.matches;
  if (mark.parentElement !== ground) {
    ground.append(mark);
    // From one page or dialog to another: from where it was on the screen, unless that's far off.
    const box = ground.getBoundingClientRect();
    const x = (before?.left ?? 0) - box.left - ground.clientLeft + ground.scrollLeft;
    const y = (before?.top ?? 0) - box.top - ground.clientTop + ground.scrollTop;
    const to = placeIn(ground, part);
    if (!before || Math.hypot(x - to[0], y - to[1]) > window.innerWidth * 0.8) there = true;
    else now = [x, y, now[2], now[3]];
  }

  // Going fast it's only carried along; when it gets somewhere in peace it arrives in style.
  const quick = moved && performance.now() - lastMove < 240;
  if (moved) lastMove = performance.now();
  const style = getComputedStyle(part);
  const radius = style.borderTopLeftRadius;
  const kind = kindOf(el, w, h);
  const bordered = parseFloat(style.borderTopWidth) >= 2;
  const picture = [theme, kind, w, h, radius, bordered].join(" ");
  if (picture !== drawn || (moved && !quick && /paper|neon/.test(theme))) {
    mark.className = `pad-mark pad-mark--${kind}${moved && !quick ? "" : " is-there"}${bordered ? " has-border" : ""}`;
    mark.style.cssText = `width:${w}px;height:${h}px;--r:${radius.endsWith("%") ? "999px" : radius}`;
    mark.innerHTML = draw(theme, kind, w, h, radius);
    size = [w, h];
    drawn = picture;
  }
  ride();
  if (there) {
    now = goal() ?? now;
    speed = [0, 0, 0, 0];
  }
  put();
  wake(moved ? 400 : 0);
}
