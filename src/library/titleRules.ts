// Where you are with a title, and what the cover pages can be narrowed down to. No drawing here, so it
// can be tested (tonight.test.ts).
import { sortName, type TitleSummary } from "./api";

export type Status = "all" | "new" | "started" | "unstarted" | "finished";

const DAY = 24 * 60 * 60;

/** Films and episodes that count (skipped filler doesn't). */
export const partsOf = (t: TitleSummary) => Math.max(1, t.episodes + t.movies - t.skipped);

export function statusOf(t: TitleSummary): Exclude<Status, "all" | "new"> {
  const total = Math.max(1, t.episodes + t.movies);
  if (t.watched >= total) return "finished";
  // Being watched again, however far along.
  if (t.round != null) return "started";
  // Only what's really been watched counts: opening something for a moment, or progress taken
  // away again ("Mark as unwatched", "Play from the beginning"), doesn't.
  return t.watched > 0 || t.started > 0 ? "started" : "unstarted";
}

export function matches(t: TitleSummary, status: Status) {
  if (status === "all") return true;
  if (status === "new") return t.isNew || t.newCount > 0;
  return statusOf(t) === status;
}

/** Films by how long they are, shows by how many episodes they have. */
export interface Length {
  id: string;
  label: string;
  fits: (t: TitleSummary) => boolean;
}

export const FILM_LENGTHS: Length[] = [
  { id: "short", label: "Under 90 min", fits: (t) => t.minutes != null && t.minutes < 90 },
  { id: "normal", label: "90 min to 2 h", fits: (t) => t.minutes != null && t.minutes >= 90 && t.minutes <= 120 },
  { id: "long", label: "Over 2 hours", fits: (t) => t.minutes != null && t.minutes > 120 },
];

export const SHOW_LENGTHS: Length[] = [
  { id: "short", label: "Up to 13 episodes", fits: (t) => t.episodes > 0 && t.episodes <= 13 },
  { id: "normal", label: "14 to 50 episodes", fits: (t) => t.episodes > 13 && t.episodes <= 50 },
  { id: "long", label: "Over 50 episodes", fits: (t) => t.episodes > 50 },
];

/** "1990s"; null when the year isn't known. */
export const decadeOf = (t: TitleSummary) => (t.year == null ? null : Math.floor(t.year / 10) * 10);

/** Watched to the end, and not touched for half a year. */
export const longAgo = (t: TitleSummary, now: number) => statusOf(t) === "finished" && t.lastWatched != null && now - t.lastWatched > 182 * DAY;

/** The films of a series (or a show's follow-up in a folder of its own) that come before this one and
 *  haven't been seen: it isn't a good place to start. */
export function unseenBefore(t: TitleSummary, all: TitleSummary[]) {
  const year = (x: TitleSummary) => x.released ?? (x.year != null ? String(x.year) : "9999");
  return all
    .filter((o) => o.id !== t.id && statusOf(o) !== "finished")
    .filter(
      (o) =>
        (t.collectionId != null && o.collectionId === t.collectionId && year(o) < year(t)) ||
        // "Naruto Shippuden" after "Naruto"; a show's film after the show.
        (t.parentId == null ? o.kind === t.kind && !o.isMovie && !t.isMovie && t.name.toLowerCase().startsWith(`${o.name.toLowerCase()} `) : o.id === t.parentId),
    )
    .sort((a, b) => year(a).localeCompare(year(b)) || sortName(a.name).localeCompare(sortName(b.name)));
}
