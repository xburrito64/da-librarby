// Writes down how far a file has been played: every few seconds, on pausing, and on leaving it.
import { useEffect, type RefObject } from "react";
import { watch } from "../library/api";
import { isForgotten } from "./sitting";

const SAVE_EVERY_MS = 5000;

export function useProgress(
  fileId: number,
  paused: boolean,
  at: { time: RefObject<number>; duration: RefObject<number>; paused: RefObject<boolean>; session: RefObject<number> },
) {
  const { time, duration, paused: pausedNow, session } = at;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!pausedNow.current && duration.current > 0 && !isForgotten(session.current)) watch.save(fileId, time.current, duration.current, false, session.current);
    }, SAVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [fileId, time, duration, pausedNow, session]);
  useEffect(() => {
    if (paused && duration.current > 0 && !isForgotten(session.current)) watch.save(fileId, time.current, duration.current, false, session.current);
  }, [paused, fileId, time, duration, session]);
}
