// The player's audio and subtitle tracks and chapters as mpv reports them, how they're named in
// the menus, and picking the ones chosen last time for a show.
import { mpv } from "./mpv";

export interface Track {
  id: number;
  type: "audio" | "sub" | "video";
  title?: string;
  lang?: string;
  selected?: boolean;
  default?: boolean;
  forced?: boolean;
  external?: boolean;
  codec?: string;
  "demux-channel-count"?: number;
}

export interface Chapter {
  title?: string;
  time: number;
}

/** A remembered track choice, matched by language and name on the next file. */
export interface TrackChoice {
  lang?: string;
  title?: string;
}

export interface TrackPrefs {
  audio?: TrackChoice;
  sub?: TrackChoice | "off";
  /** Playback speed for this show. */
  speed?: number;
  /** "Clear voices" and "Night sound": 1 = soft, 2 = strong. */
  voices?: 1 | 2;
  night?: 1 | 2;
  /** Skip its opening by itself. */
  openings?: "always";
  /** How often its opening was skipped by hand (counted until it's offered to always do it). */
  skipped?: number;
}

const languageNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" });
  } catch {
    return null;
  }
})();

function languageName(code: string | undefined) {
  if (!code || code === "und") return null;
  try {
    const name = languageNames?.of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function trackLabel(t: Track) {
  const lang = languageName(t.lang);
  if (t.title && lang && !t.title.toLowerCase().includes(lang.toLowerCase())) return `${lang} · ${t.title}`;
  return t.title || lang || `Track ${t.id}`;
}

export function trackDetail(t: Track) {
  const parts: string[] = [];
  const channels = t["demux-channel-count"];
  if (t.type === "audio" && channels) parts.push(channels === 6 ? "5.1" : channels === 8 ? "7.1" : channels === 2 ? "Stereo" : `${channels} ch`);
  if (t.forced) parts.push("Forced");
  if (t.external) parts.push("File");
  return parts.join(" · ") || undefined;
}

/** For a show nobody chose subtitles for (zapping on the TV): English ones, if the file would start with others. */
export function readable(list: Track[], prefs: TrackPrefs): TrackPrefs {
  const english = (t: Track) => /^en/i.test(t.lang ?? "");
  const now = list.find((t) => t.type === "sub" && t.selected);
  if (prefs.sub || !now?.lang || english(now)) return prefs;
  const subs = list.filter((t) => t.type === "sub" && english(t) && !t.forced);
  const pick = subs.find((t) => !/sign|song/i.test(t.title ?? "")) ?? subs[0];
  return pick ? { ...prefs, sub: { lang: pick.lang, title: pick.title } } : prefs;
}

/** Picks the audio and subtitle tracks chosen last time for this show (by language and name). */
export function applyTrackPrefs(list: Track[], prefs: TrackPrefs) {
  const find = (type: "audio" | "sub", choice: TrackChoice) => {
    const ofType = list.filter((t) => t.type === type);
    return (
      ofType.find((t) => (t.lang ?? "") === (choice.lang ?? "") && (t.title ?? "") === (choice.title ?? "")) ??
      (choice.lang ? ofType.find((t) => t.lang === choice.lang) : undefined)
    );
  };
  if (prefs.audio) {
    const t = find("audio", prefs.audio);
    if (t && !t.selected) mpv.setProperty("aid", t.id);
  }
  if (prefs.sub === "off") mpv.setProperty("sid", "no");
  else if (prefs.sub) {
    const t = find("sub", prefs.sub);
    if (t && !t.selected) mpv.setProperty("sid", t.id);
  }
}
