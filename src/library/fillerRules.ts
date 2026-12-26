// What the interface needs to know about filler, without drawing anything (filler.tsx does that).
import type { FileRow, FillerAhead, TitleDetail } from "./api";

/** Passed over: filler, in a show where that's skipped, and not watched anyway. */
export function isSkipped(file: FileRow, title: Pick<TitleDetail, "fillerChoice">) {
  return title.fillerChoice === "skip" && file.filler === "filler" && !file.progress?.watched;
}

/** "57 to 71", or "26" */
export function stretch(ahead: Pick<FillerAhead, "first" | "last">) {
  const from = ahead.first.episode;
  const to = ahead.last.episodeEnd ?? ahead.last.episode;
  if (from == null || to == null) return null;
  return from === to ? `${from}` : ahead.first.seasonNumber === ahead.last.seasonNumber || to > from ? `${from} to ${to}` : null;
}

/** "57 to 71 are filler", "26 is filler", "The next 15 are filler". */
export const areFiller = ({ which, count }: { which: string | null; count: number }) =>
  `${which ?? (count === 1 ? "The next one" : `The next ${count}`)} ${count === 1 ? "is" : "are"} filler`;
