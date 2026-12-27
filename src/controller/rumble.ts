// What a controller feels like: small moments of the app's own worlds, in the hands. Most go along with the
// interface sounds (they're felt even with those off), each theme's three cards in their own way.
import { invoke } from "@tauri-apps/api/core";
import { onSound, type SoundName } from "../theme/sound";
import { currentTheme, onTheme } from "../theme/theme";
import { padView } from "./pad";

/** The heavy motor, the light one (0 to 1), for how long, and the quiet after it (ms). */
type Beat = [low: number, high: number, ms: number, pause?: number];

const FEELS: Partial<Record<SoundName, Beat[]>> = {
  save: [[0, 0.35, 45, 60], [0.25, 0.5, 80]],
  nope: [[0.35, 0, 60, 50], [0.35, 0, 90]],
  // Snowdin: the heart flickers, and flies into the battle.
  "encounter-flicker": [[0.3, 0.3, 40]],
  "encounter-fly": [[0.15, 0.3, 120], [0.5, 0.6, 140], [0.9, 0.8, 160]],
  // Hollow's Eve.
  treat: [[0, 0.4, 60, 60], [0, 0.6, 90]],
  trick: [[0.8, 0.3, 90, 40], [0.8, 0.3, 160]],
  snuff: [[0, 0.25, 140]],
  ignite: [[0, 0.15, 60], [0.1, 0.45, 160]],
  boo: [[1, 0.8, 380]],
  flutter: [[0, 0.35, 35, 35], [0, 0.35, 35, 35], [0, 0.3, 35, 35], [0, 0.2, 35]],
  skitter: [[0, 0.3, 22, 24], [0, 0.4, 22, 24], [0, 0.3, 22, 24], [0, 0.4, 22, 24], [0, 0.3, 22]],
  bonk: [[0.8, 0.2, 90]],
  // (A door sticks, gives way, and sticks again.)
  creak: [[0.12, 0.1, 150], [0.3, 0.12, 130], [0.14, 0.05, 220], [0.42, 0.1, 140], [0.1, 0, 200]],
  rattle: [[0.2, 0.6, 40, 30], [0.2, 0.6, 40, 30], [0.2, 0.6, 40, 30], [0.2, 0.5, 60]],
  scrape: [[0.45, 0.25, 480]],
  moan: [[0.2, 0, 220], [0.45, 0.05, 420], [0.15, 0, 260]],
  gust: [[0.05, 0.12, 200], [0.2, 0.2, 300], [0.05, 0.1, 240]],
  whirl: [[0.1, 0.25, 160], [0.2, 0.35, 220], [0.1, 0.2, 160]],
  // (The cat: it purrs.)
  mrrp: [[0.28, 0, 90, 34], [0.34, 0, 90, 34], [0.28, 0, 90, 34], [0.34, 0, 90, 34], [0.24, 0, 90, 34], [0.16, 0, 120]],
};

/** One of the three cards opening. */
const CARDS: Record<string, Beat[]> = {
  // Printed line by line, and torn off.
  velvet: [[0, 0.3, 30, 22], [0, 0.3, 30, 22], [0, 0.3, 30, 22], [0, 0.3, 30, 90], [0.5, 0.4, 60]],
  // A page turns; the stamp comes down.
  paper: [[0, 0.12, 180, 420], [0.9, 0.3, 80]],
  // The reel stops dead.
  neon: [[0.7, 0.7, 60, 40], [0.2, 0.4, 90]],
  mochi: [[0, 0.7, 40, 50], [0.25, 0.2, 90]],
  // Something moves in there, and the lid flies off.
  snowdin: [[0.15, 0.1, 60, 70], [0.2, 0.1, 60, 90], [0.6, 0.6, 110]],
  hollow: FEELS.creak!,
};

/** The end of the line: nothing that way. */
export const BUMP: Beat[] = [[0.22, 0, 38]];
export const HELLO: Beat[] = [[0.2, 0.2, 70, 90], [0.4, 0.4, 120]];
/** Chosen for you. */
const CHOSEN: Beat[] = [[0.3, 0.3, 80, 70], [0.5, 0.4, 90, 70], [0.9, 0.7, 240]];

let playing = 0;

/** Plays it on the controller, if one's being used. A new one takes the place of what's still going. */
export function feel(beats: Beat[], always = false) {
  const { on, settings } = padView();
  if ((!on && !always) || settings.rumble === "off") return;
  const strength = settings.rumble === "soft" ? 0.45 : 1;
  const mine = ++playing;
  let at = 0;
  for (const [low, high, ms, pause = 0] of beats) {
    window.setTimeout(() => {
      if (mine === playing) invoke("controller_rumble", { low: low * strength, high: high * strength, ms }).catch(() => {});
    }, at);
    at += ms + pause;
  }
}

/** The theme's colour, for the light on a PlayStation controller. */
function shine() {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const c = probe.getContext("2d", { willReadFrequently: true });
  if (!c) return;
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  c.fillRect(0, 0, 1, 1);
  const [red, green, blue] = c.getImageData(0, 0, 1, 1).data;
  invoke("controller_light", { red, green, blue }).catch(() => {});
}

export function initRumble() {
  onSound((name) => {
    if (name === "reveal") feel(CARDS[currentTheme()] ?? CARDS.mochi);
    else if (name === "save" && document.querySelector(".pick.is-open")) feel(CHOSEN);
    else if (FEELS[name]) feel(FEELS[name]);
  });
  onTheme(() => window.setTimeout(shine, 300));
  window.setTimeout(shine, 3000);
}
