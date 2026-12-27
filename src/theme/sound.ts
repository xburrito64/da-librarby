// Interface sounds of the current theme (see `extras.sounds` in themes.ts): made up on the spot,
// or recordings (several for one sound take turns at random). Themes without sounds are silent.
// Sounds never play over a video, nor while the app is in the background (another window in
// front, or minimized): what's still playing then fades out quickly. Sound files the owner added for the theme (see ownFiles.ts) play
// instead of the theme's own.
import { findTheme, type Theme } from "./themes";
import { currentTheme } from "./theme";
import { themeOption } from "./options";

export type SoundName =
  | "move"
  | "select"
  | "back"
  | "save"
  | "nope"
  | "text"
  /** One of the three cards of "What shall we watch?" opens. */
  | "reveal"
  /** The battle start: the heart flashing (once per flash), then flying off. */
  | "encounter-flicker"
  | "encounter-fly"
  /** Hollow's Eve: trick or treat, candles, bats, the spider, the ghost, pumpkins. */
  | "treat"
  | "trick"
  | "snuff"
  | "ignite"
  | "boo"
  | "flutter"
  | "skitter"
  | "bonk"
  /** The haunted house's door, the skeleton underground, the coffin's lid and whoever's inside. */
  | "creak"
  | "rattle"
  | "scrape"
  | "moan"
  /** A falling leaf flicked away; a gust of wind; a little whirlwind. */
  | "rustle"
  | "gust"
  | "whirl"
  /** The black cat on the cemetery gate, clicked. */
  | "mrrp";

/** Plays a sound into `out`, which carries the chosen volume. */
export type SoundPlayer = (ctx: AudioContext, out: AudioNode) => void;

const VOLUMES: Record<string, number> = { quiet: 0.03, normal: 0.06, loud: 0.11 };
/** Sound files are recorded much louder than the made-up blips. */
const FILE_VOLUMES: Record<string, number> = { quiet: 0.2, normal: 0.4, loud: 0.75 };
/** A theme's own recordings are levelled already (each as loud as it should be next to the others). */
const RECORDING_VOLUMES: Record<string, number> = { quiet: 0.5, normal: 1, loud: 1.3 };
/** Pointing at things in quick succession only blips once in a while. */
const MOVE_GAP_MS = 70;

let ctx: AudioContext | null = null;
/** Everything plays through this, so it can all be faded out at once. */
let master: GainNode | null = null;
/** How quickly sounds fade out when the app goes to the background (s), and when the audio is
 *  paused after that. */
const AWAY_FADE = 0.12;
const AWAY_PAUSE_MS = 700;
let awayTimer = 0;
let muted = false;
let lastMove = 0;
/** The owner's sound files, decoded the first time they play. */
let own = new Map<SoundName, { data: ArrayBuffer; buffer?: Promise<AudioBuffer> }>();
/** The themes' recordings, by address, loaded and decoded the first time one is needed. */
const recordings = new Map<string, Promise<AudioBuffer>>();
/** Which of a sound's recordings played last, so the next one is a different one. */
const lastTake = new Map<SoundName, number>();

function recording(audio: AudioContext, url: string) {
  let buffer = recordings.get(url);
  if (!buffer) {
    buffer = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => audio.decodeAudioData(data));
    buffer.catch(() => recordings.delete(url));
    recordings.set(url, buffer);
  }
  return buffer;
}

/** One of a sound's recordings, at random (never the same one twice in a row). */
function take(name: SoundName, urls: string[]) {
  if (urls.length === 1) return urls[0];
  let i = Math.floor(Math.random() * (urls.length - 1));
  if (i >= (lastTake.get(name) ?? -1)) i++;
  lastTake.set(name, i);
  return urls[i];
}

/** Plays a recording; resolves with how long it is (seconds), or null if it couldn't play. */
function playBuffer(audio: AudioContext, out: AudioNode, buffer: Promise<AudioBuffer>, failed: () => void) {
  return buffer
    .then((b) => {
      const source = audio.createBufferSource();
      source.buffer = b;
      source.connect(out);
      source.start();
      return b.duration;
    })
    .catch(() => {
      failed();
      return null;
    });
}

export function setOwnSounds(files: Map<SoundName, ArrayBuffer>) {
  own = new Map([...files].map(([name, data]) => [name, { data }]));
}

/** Silences everything while the player is showing. */
export function setSoundsMuted(on: boolean) {
  muted = on;
}

/** Silences everything while the stress test runs (src/perf). */
let silenced = false;

export function silenceSounds(on: boolean) {
  silenced = on;
}

/** Whether the app is the window in front (sounds are only heard then). */
export function appInFront() {
  return document.visibilityState === "visible" && document.hasFocus();
}

/** Call once at startup: going to the background fades out what's playing (and then pauses the
 *  audio); coming back, sounds play again. */
export function installSoundFocus() {
  const update = () => {
    if (!ctx || !master) return;
    window.clearTimeout(awayTimer);
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    if (appInFront()) {
      ctx.resume().catch(() => {});
      master.gain.setTargetAtTime(1, now, 0.02);
    } else {
      master.gain.setTargetAtTime(0, now, AWAY_FADE);
      const audio = ctx;
      awayTimer = window.setTimeout(() => {
        if (!appInFront()) audio.suspend().catch(() => {});
      }, AWAY_PAUSE_MS);
    }
  };
  window.addEventListener("focus", update);
  window.addEventListener("blur", update);
  document.addEventListener("visibilitychange", update);
}

/** The sound engine, made the first time it's needed. */
function engine() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Gets the theme's recordings ready (once), so they play without a delay when it's their turn. */
function loadRecordings(audio: AudioContext, theme: Theme) {
  if (recordings.size < 2)
    for (const urls of Object.values(theme.extras?.sounds ?? {})) if (Array.isArray(urls)) urls.forEach((u) => recording(audio, u));
}

/** Call once at startup: a little later, while nothing else is going on, makes the sound engine and
 *  loads the theme's recordings. (Done by the first sound, that held up the click it was for.) */
export function warmSounds() {
  window.setTimeout(
    () =>
      requestIdleCallback(() => {
        const theme = findTheme(currentTheme());
        if (silenced || !theme?.extras?.sounds || themeOption(theme.id, "sounds") === false) return;
        try {
          const audio = engine();
          // (Asleep until a sound plays.)
          audio.suspend().catch(() => {});
          loadRecordings(audio, theme);
        } catch {
          // No audio device.
        }
      }),
    6000,
  );
}

const listening = new Set<(name: SoundName) => void>();

/** Calls `listener` for every sound's moment in the library, heard or not (a controller is felt then). */
export function onSound(listener: (name: SoundName) => void) {
  listening.add(listener);
  return () => void listening.delete(listener);
}

/** Plays one of the theme's sounds. Resolves with how long it lasts (seconds) when that's known (a
 *  recording), else null (made-up sounds, or none played). */
export function playSound(name: SoundName): Promise<number | null> {
  if (muted || silenced || !appInFront()) return Promise.resolve(null);
  listening.forEach((l) => l(name));
  const theme = findTheme(currentTheme());
  const sound = theme?.extras?.sounds?.[name];
  const file = own.get(name);
  if (!theme || !(sound || file) || themeOption(theme.id, "sounds") === false) return Promise.resolve(null);
  if (name === "move") {
    const now = performance.now();
    if (now - lastMove < MOVE_GAP_MS) return Promise.resolve(null);
    lastMove = now;
  }
  try {
    const audio = engine();
    if (audio.state === "suspended") audio.resume().catch(() => {});
    const out = audio.createGain();
    const recorded = !file && Array.isArray(sound);
    const levels = file ? FILE_VOLUMES : recorded ? RECORDING_VOLUMES : VOLUMES;
    out.gain.value = levels[String(themeOption(theme.id, "volume") ?? "normal")] ?? levels.normal;
    out.connect(master ?? audio.destination);
    if (file) {
      file.buffer ??= audio.decodeAudioData(file.data.slice(0));
      return playBuffer(audio, out, file.buffer, () => own.delete(name));
    }
    if (Array.isArray(sound)) {
      loadRecordings(audio, theme);
      return playBuffer(audio, out, recording(audio, take(name, sound)), () => {});
    }
    sound!(audio, out);
  } catch {
    // No audio device: stay quiet.
  }
  return Promise.resolve(null);
}

const POINTABLE = "button, [role='button'], [role='tab'], select, .card";

/** Blips when pointing at and picking things anywhere in the library, and on Esc. */
export function installInterfaceSounds() {
  document.addEventListener("pointerover", (e) => {
    const el = (e.target as Element).closest?.(POINTABLE);
    if (!el || el.contains(e.relatedTarget as Node) || (el as HTMLButtonElement).disabled) return;
    if (el.closest(".player")) return;
    playSound("move");
  });
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element).closest?.(POINTABLE + ", [data-sfx]") as HTMLElement | null;
      if (!el || el.closest(".player")) return;
      const named = el.dataset.sfx;
      if (named === "none") return;
      playSound((named as SoundName) ?? "select");
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.querySelector(".player")) playSound("back");
  });
}
