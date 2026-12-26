// The sleep timer: pauses at a time, or at the end of the episode.
import { useCallback, useEffect, useRef, useState } from "react";
import { mpv } from "./mpv";
import type { Sleep } from "./controls";

/** The sound fades out over this long before the video pauses. */
const FADE_MS = 8000;

/** `onAsleep`: it ran out and paused the video (`atEnd`: at the end of the episode, so no next one). */
export function useSleepTimer(ended: boolean, onAsleep: (atEnd: boolean) => void) {
  const [sleep, setSleep] = useState<Sleep>(null);
  const [now, setNow] = useState(() => Date.now());
  const asleep = useRef(onAsleep);
  asleep.current = onAsleep;

  /** Fades the sound out, pauses, and puts the volume back for next time. */
  const fallAsleep = useCallback(async () => {
    setSleep(null);
    const start = await mpv.getProperty<number>("volume").catch(() => 100);
    const steps = 40;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => window.setTimeout(r, FADE_MS / steps));
      await mpv.setProperty("volume", Math.round(start * (1 - i / steps))).catch(() => {});
    }
    await mpv.setProperty("pause", true).catch(() => {});
    await mpv.setProperty("volume", start).catch(() => {});
    asleep.current(false);
  }, []);

  useEffect(() => {
    if (sleep == null || sleep.at === "episode") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sleep]);
  useEffect(() => {
    if (sleep != null && sleep.at !== "episode" && now >= sleep.at) fallAsleep();
  }, [sleep, now, fallAsleep]);
  // "End of this episode": no next one, just a note.
  useEffect(() => {
    if (ended && sleep?.at === "episode") {
      setSleep(null);
      asleep.current(true);
    }
  }, [ended, sleep]);

  const minutes = sleep != null && sleep.at !== "episode" ? Math.max(1, Math.ceil((sleep.at - now) / 60000)) : null;
  const choose = (choice: Sleep) => {
    setSleep(choice);
    setNow(Date.now());
  };
  return { sleep, minutes, choose };
}
