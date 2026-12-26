// The opening and ending of what's playing (found by src-tauri/src/skips.rs): the "Skip" buttons, and
// skipping a show's opening by itself once that was chosen.
import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { skips as api, type PlayItem, type Skips } from "../library/api";
import { mpv } from "./mpv";
import { OFFER_AFTER, skipsByItself, within } from "./rules";
import type { Chapter, TrackPrefs } from "./tracks";

const NONE: Skips = { intro: null, credits: null };

export function useSkips({
  item,
  next,
  loading,
  duration,
  chapters,
  time,
  prefs,
  onPrefs,
}: {
  item: PlayItem;
  next: PlayItem | null;
  loading: boolean;
  duration: number;
  chapters: Chapter[];
  time: number;
  prefs: TrackPrefs;
  onPrefs: (change: Partial<TrackPrefs>) => void;
}) {
  const [found, setFound] = useState<Skips>(NONE);
  /** The opening was just skipped by itself (to go back to it), or it's time to offer that. */
  const [note, setNote] = useState<"skipped" | "offer" | null>(null);
  const landed = useRef(0);
  const last = useRef(0);
  /** Done with this file's opening: skipped, or watched on purpose. */
  const settled = useRef(false);
  const { fileId } = item;

  useEffect(() => {
    setFound(NONE);
    setNote((n) => (n === "offer" ? n : null));
    settled.current = false;
    landed.current = last.current = item.resume ?? 0;
  }, [item]);

  // What's known right away first; then what has to be asked or listened for.
  const length = Math.round(duration);
  useEffect(() => {
    if (loading || length <= 0) return;
    let here = true;
    const set = (s: Skips) => {
      if (here) setFound(s);
      return s;
    };
    const timer = window.setTimeout(() => {
      const ask = (online: boolean) => api.find(fileId, duration, chapters, online).then(set);
      ask(false)
        .then((s) => {
          if (here && s.intro?.source !== "named") api.listen(fileId).catch(() => {});
          return ask(true);
        })
        .then(() => (here && next ? api.ahead(next.fileId) : undefined))
        .catch(() => {});
    }, 200);
    const off = listen<{ fileId: number }>("player:heard", (e) => {
      if (e.payload.fileId === fileId) api.find(fileId, duration, chapters, false).then(set).catch(() => {});
    });
    return () => {
      here = false;
      window.clearTimeout(timer);
      off.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, loading, length, chapters, next?.fileId]);

  const skipTo = (to: number) => mpv.command("seek", to.toFixed(2), "absolute");

  // Playing into the opening of a show that skips it.
  useEffect(() => {
    if (Math.abs(time - last.current) > 1.5) landed.current = time;
    last.current = time;
    if (loading || settled.current || !skipsByItself(found.intro, time, landed.current, prefs, item.seasonStart)) return;
    settled.current = true;
    skipTo(found.intro!.to);
    setNote("skipped");
  }, [time, loading, found.intro, prefs, item.seasonStart]);

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), note === "offer" ? 14000 : 7000);
    return () => window.clearTimeout(timer);
  }, [note]);

  const kind = within(found.intro, time) ? "intro" : within(found.credits, time) ? "credits" : null;

  /** The button. */
  const skip = useCallback(() => {
    const part = kind === "intro" ? found.intro : found.credits;
    if (!part) return;
    skipTo(part.to);
    if (kind !== "intro" || settled.current) return;
    settled.current = true;
    const skipped = (prefs.skipped ?? 0) + 1;
    // Offered once, whatever is answered.
    if (skipped === OFFER_AFTER && !prefs.openings) setNote("offer");
    if (skipped <= OFFER_AFTER) onPrefs({ skipped });
  }, [kind, found, prefs, onPrefs]);

  const watchIt = () => {
    if (found.intro) skipTo(found.intro.from);
    setNote(null);
  };
  const always = (on: boolean) => {
    onPrefs({ openings: on ? "always" : undefined });
    setNote(null);
  };
  return { found, kind, skip, note, watchIt, always, closeNote: () => setNote(null) };
}
