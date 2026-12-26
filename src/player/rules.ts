// The player's decisions, apart from the screen: which subtitles answer "what did they say?", whether an
// opening is skipped by itself, and when nobody seems to be watching any more.
import type { Track, TrackPrefs } from "./tracks";
import type { Skip } from "../library/api";

// ----- What did they say? -----

/** Codes that mean the same language ("ger", "deu", "de"...), as one. */
export function language(code: string | undefined) {
  const c = (code ?? "").toLowerCase();
  if (!c || c === "und") return "";
  const old: Record<string, string> = { ger: "de", fre: "fr", dut: "nl", chi: "zh", cze: "cs", gre: "el", per: "fa", rum: "ro", slo: "sk", jp: "ja" };
  try {
    return old[c] ?? new Intl.Locale(c).language;
  } catch {
    return c;
  }
}

/** Only signs, songs or a commentary: no help with what was said. */
export const isPartial = (t: Track) => !!t.forced || /\b(signs?|songs?|forced|karaoke|commentary)\b/i.test(t.title ?? "");

/** The subtitles to show for a moment: in the language spoken, else the show's own choice, else English. */
export function subtitlesFor(tracks: Track[], prefs: TrackPrefs): Track | null {
  const full = tracks.filter((t) => t.type === "sub" && !isPartial(t));
  const spoken = language(tracks.find((t) => t.type === "audio" && t.selected)?.lang);
  const chosen = typeof prefs.sub === "object" ? language(prefs.sub.lang) : "";
  for (const lang of [spoken, chosen, "en"]) {
    const t = lang && full.find((t) => language(t.lang) === lang);
    if (t) return t;
  }
  return full[0] ?? null;
}

// ----- Skipping the opening -----

/** After this many presses of "Skip intro" in a show, it's offered to do it every time. */
export const OFFER_AFTER = 3;

/** Whether `time` is in a part that can be skipped (with something left worth skipping). */
export const within = (skip: Skip | null, time: number) => !!skip && time >= skip.from - 0.3 && time < skip.to - 2;

/** Skip it without asking: chosen for the show, sure about where it is, and played into (not jumped into).
 *  `landed`: where playing on last started (the start, or after a jump). */
export function skipsByItself(skip: Skip | null, time: number, landed: number, prefs: TrackPrefs, seasonStart: boolean) {
  return !!skip?.sure && prefs.openings === "always" && !seasonStart && within(skip, time) && landed <= skip.from + 1.5;
}

// ----- Is anyone there? -----

/** Untouched for this many episodes and this long, the next one waits for a sign of life. */
const EPISODES_ALONE = 3;
const MINUTES_ALONE = 60;
/** The sleep timer ran out: this long untouched, with another episode begun since, was sleep too. */
const MINUTES_ALONE_TIMER = 25;

export const seemsAlone = (episodes: number, seconds: number) => episodes >= EPISODES_ALONE && seconds >= MINUTES_ALONE * 60;
export const sleptThroughTimer = (episodes: number, seconds: number) => episodes >= 1 && seconds >= MINUTES_ALONE_TIMER * 60;

// ----- Subtitle timing -----

/** "0.3 s later", "0.3 s earlier", "as they are". */
export function delayText(delay: number) {
  const d = Math.round(delay * 10) / 10;
  return d === 0 ? "as they are" : `${Math.abs(d).toFixed(1)} s ${d > 0 ? "later" : "earlier"}`;
}

export const SUBTITLE_FILE = /\.(srt|ass|ssa|vtt|sub|sup)$/i;
