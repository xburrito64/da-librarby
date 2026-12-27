// What's chosen with the controller: something of the theme's own that goes from thing to thing, instead of a
// box round it. A will-o'-the-wisp in Hollow's Eve, the heart in Snowdin, a lock-on in Neon, a poster's bulbs
// in Velvet, the editor's red pencil in Paper, a ring with rabbit ears in Mochi. How they look: highlight.css.
//
// It lies beside the chosen thing, in whatever scrolls it, so it moves along with it by itself and isn't cut
// off by a button's corners; and it stays one and the same while you move, so it can travel.
import { currentTheme } from "../theme/theme";

/** `cover`: round a picture, with all there is to show; `row`: something wide; `small`: a button, a tab. */
type Kind = "cover" | "row" | "small";

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

let mark: HTMLElement | null = null;
/** What it's on now, and where that was: it's only drawn again when that changes. */
let at = "";
let on: HTMLElement | null = null;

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

/** What it's laid in: the nearest thing around it that scrolls or floats. */
function groundOf(el: HTMLElement) {
  let ground = el.parentElement;
  for (; ground && ground !== document.body; ground = ground.parentElement) {
    const s = getComputedStyle(ground);
    if (/auto|scroll/.test(s.overflowX + s.overflowY)) {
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
    x = a.left - b.left - ground.clientLeft + ground.scrollLeft;
    y = a.top - b.top - ground.clientTop + ground.scrollTop;
  }
  return { x, y };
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

// ---------- Going there ----------

/** How long it's on its way (ms), and how: some fly, some hop, some are simply there. */
const TRAVEL: Record<string, [number, string]> = {
  hollow: [260, "cubic-bezier(0.3, 0.9, 0.3, 1)"],
  snowdin: [170, "steps(6)"],
  neon: [110, "cubic-bezier(0.2, 0.9, 0.3, 1)"],
  mochi: [260, "cubic-bezier(0.3, 1.45, 0.5, 1)"],
  velvet: [190, "cubic-bezier(0.2, 0.8, 0.2, 1)"],
};

/** Puts it on `el`; null: nothing's chosen with the controller any more. */
export function highlight(el: HTMLElement | null) {
  if (!el || !el.isConnected || !showing(el)) {
    // (Looked at again in a moment: moving.ts's keepWatch.)
    mark?.remove();
    mark = null;
    on = null;
    at = "";
    return;
  }
  const theme = currentTheme();
  const part = partOf(el);
  const w = part.offsetWidth;
  const h = part.offsetHeight;
  const ground = groundOf(part);
  const { x, y } = placeIn(ground, part);
  const now = `${theme} ${x} ${y} ${w} ${h}`;
  if (on === el && now === at && mark?.parentElement === ground) return;

  const before = mark?.isConnected ? mark.getBoundingClientRect() : null;
  const moved = on !== el || !mark?.isConnected || !at.startsWith(theme);
  if (!mark) {
    mark = document.createElement("span");
    mark.setAttribute("aria-hidden", "true");
  }
  if (mark.parentElement !== ground) ground.append(mark);
  const kind = kindOf(el, w, h);
  const radius = getComputedStyle(part).borderTopLeftRadius;
  // (Only just grown or moved a little: it doesn't arrive all over again. With a border of its own, that's lit up.)
  mark.className = `pad-mark pad-mark--${kind}${moved ? "" : " is-there"}${parseFloat(getComputedStyle(part).borderTopWidth) >= 2 ? " has-border" : ""}`;
  mark.style.cssText = `width:${w}px;height:${h}px;transform:translate(${x}px,${y}px);--r:${radius.endsWith("%") ? "999px" : radius}`;
  mark.innerHTML = draw(theme, kind, w, h, radius);
  on = el;
  at = now;

  const travel = TRAVEL[theme];
  if (!moved || !before || !travel || still.matches) return;
  const here = mark.getBoundingClientRect();
  const dx = before.left - here.left;
  const dy = before.top - here.top;
  // (From another page or far down this one it's simply there.)
  if (Math.hypot(dx, dy) > window.innerWidth * 0.8) return;
  mark.animate([{ transform: `translate(${x + dx}px,${y + dy}px)` }, { transform: `translate(${x}px,${y}px)` }], { duration: travel[0], easing: travel[1] });
}
