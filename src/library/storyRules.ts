// Where a show's films came out between its episodes, and what to look back at after a long break: worked
// out here, without drawing anything (Story.tsx does that).
import type { FileRow, TitleDetail, TitleSummary } from "./api";
import { isSkipped } from "./fillerRules";

/** The episodes in the show's order, without specials. */
function inOrder(title: Pick<TitleDetail, "seasons" | "files">) {
  return title.seasons.filter((s) => s.number !== 0).flatMap((s) => title.files.filter((f) => f.role === "episode" && f.seasonId === s.id));
}

/** A film this long after the last episode still belongs to it (about two years, ms). */
const AFTER_THE_END = 750 * 24 * 3600 * 1000;

/** The films that came out after an episode and before the next one, by that episode's id. Only where
 *  it's certain: both episodes' dates are known, and the show had started. */
export function filmsAfter(title: Pick<TitleDetail, "seasons" | "files">, films: TitleSummary[]) {
  const episodes = inOrder(title);
  const found = new Map<number, TitleSummary[]>();
  for (const film of films.slice().sort((a, b) => (a.released ?? "").localeCompare(b.released ?? ""))) {
    const day = film.released;
    if (!day || day.length < 10) continue;
    let at = -1;
    episodes.forEach((f, i) => {
      if (f.aired && f.aired <= day) at = i;
    });
    if (at < 0) continue;
    const next = episodes[at + 1];
    if (next && !next.aired) continue;
    // Long after the end isn't "here" any more (a film of the show that came years later).
    if (!next && Date.parse(day) - Date.parse(episodes[at].aired!) > AFTER_THE_END) continue;
    // Dates out of order (a rerun's, a different cut's): not certain any more.
    if (episodes.slice(0, at).some((f) => f.aired && f.aired > day)) continue;
    found.set(episodes[at].id, [...(found.get(episodes[at].id) ?? []), film]);
  }
  return found;
}

/** How many episodes are looked back at. */
const LOOK_BACK = 4;
const DAY = 24 * 3600;
/** Away for longer than this, it's offered. */
export const LONG_BREAK = 30 * DAY;

export interface StorySoFar {
  /** The last ones finished before where you are, oldest first. */
  episodes: FileRow[];
  /** The one stopped part-way, if that's where you are. */
  stopped: FileRow | null;
  /** When something of the show was last watched. */
  last: number;
}

/** What was watched last, up to where you are: null when nothing's left to go on with, or there's
 *  nothing to tell about it. */
export function storySoFar(title: Pick<TitleDetail, "seasons" | "files" | "upNext" | "isMovie">): StorySoFar | null {
  const up = title.upNext;
  if (title.isMovie || !up || up.mode === "start") return null;
  const order = inOrder(title);
  const here = order.findIndex((f) => f.id === up.fileId);
  if (here < 0) return null;
  const episodes = order
    .slice(0, here)
    .filter((f) => f.progress?.watched)
    .slice(-LOOK_BACK);
  if (!episodes.some((f) => f.meta?.description)) return null;
  const last = Math.max(...order.map((f) => f.progress?.updatedAt ?? 0));
  return { episodes, stopped: up.mode === "resume" ? order[here] : null, last };
}

/** "5 weeks", "3 months", "over a year" */
export function howLong(seconds: number) {
  const days = seconds / DAY;
  if (days >= 730) return `${Math.floor(days / 365)} years`;
  if (days >= 365) return "over a year";
  if (days >= 75) return `${Math.round(days / 30.4)} months`;
  const weeks = Math.max(1, Math.round(days / 7));
  return weeks === 1 ? "a week" : `${weeks} weeks`;
}

/** "Second time around" */
export function timeAround(number: number) {
  const names = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
  return `${names[number] ?? `${number}th`} time around`;
}

/** A show that's all watched (skipped filler aside), so it can be started over. */
export function canWatchAgain(title: Pick<TitleDetail, "isMovie" | "upNext" | "files" | "fillerChoice">) {
  if (title.isMovie || title.upNext?.mode !== "start") return false;
  const story = title.files.filter((f) => f.role === "episode" && !isSkipped(f, title));
  return story.length > 1 && story.every((f) => f.progress?.watched);
}
