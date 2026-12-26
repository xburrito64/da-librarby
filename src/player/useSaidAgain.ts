// "What did they say?": a few seconds back, with subtitles until that moment is reached again.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { mpv } from "./mpv";
import { isPartial, subtitlesFor } from "./rules";
import type { Track, TrackPrefs } from "./tracks";

const BACK = 8;

export function useSaidAgain(fileId: number, time: number, at: RefObject<number>, tracks: Track[], prefs: TrackPrefs) {
  /** Until when, and the subtitles to put back then (null: they were on already, or there are none). */
  const said = useRef<{ until: number; from: number; before: number | "no" | null } | null>(null);
  const [showing, setShowing] = useState<"subtitles" | "back" | "none" | null>(null);

  const finish = useCallback((restore: boolean) => {
    const s = said.current;
    said.current = null;
    setShowing(null);
    if (restore && s?.before != null) mpv.setProperty("sid", s.before).catch(() => {});
  }, []);

  const again = useCallback(() => {
    const now = at.current;
    const to = Math.max(0, now - BACK);
    if (said.current) said.current.from = to;
    else {
      const on = tracks.find((t) => t.type === "sub" && t.selected);
      const pick = on && !isPartial(on) ? null : subtitlesFor(tracks, prefs);
      if (pick) mpv.setProperty("sid", pick.id).catch(() => {});
      said.current = { until: now, from: to, before: pick ? (on?.id ?? "no") : null };
      setShowing(pick ? "subtitles" : on && !isPartial(on) ? "back" : "none");
    }
    mpv.command("seek", to.toFixed(2), "absolute").catch(() => {});
    mpv.setProperty("pause", false).catch(() => {});
  }, [at, tracks, prefs]);

  // Back where it was asked (or gone somewhere else altogether): the subtitles go again.
  useEffect(() => {
    const s = said.current;
    if (s && (time > s.until + 0.4 || time < s.from - 4)) finish(true);
  }, [time, finish]);
  // Another file, or out of the player.
  useEffect(() => () => finish(true), [fileId, finish]);

  return { again, showing, /** Subtitles were picked by hand: they stay. */ keep: () => finish(false) };
}
