// What plays after this: looks it up, and once the file has ended counts down to it.
import { useEffect, useRef, useState } from "react";
import { filler, watch, type FillerAhead, type PlayItem } from "../library/api";
import { getSetting } from "../ui/settings";

/** Seconds before the next episode starts by itself; 0 = it doesn't. */
export const AUTOPLAY_SETTING = "ui.autoplay";
export const AUTOPLAY_SECONDS = 10;

/** `wait`: don't count down (nobody seems to be there). */
export function useUpNext(item: PlayItem, ended: boolean, wait: boolean, onNext: (next: PlayItem) => void) {
  const [next, setNext] = useState<PlayItem | null>(null);
  /** Filler starting with the next episode, when nothing was decided about it. */
  const [ahead, setAhead] = useState<FillerAhead | null>(null);
  const [closed, setClosed] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(AUTOPLAY_SECONDS);
  const play = useRef(onNext);
  play.current = onNext;

  useEffect(() => {
    setNext(null);
    setAhead(null);
    setClosed(false);
    setCountdown(null);
    getSetting<number>(AUTOPLAY_SETTING).then((s) => setSeconds(typeof s === "number" ? s : AUTOPLAY_SECONDS));
    // Shuffled: the next episode is the next one in the shuffled order.
    const queue = item.shuffle;
    const upcoming = queue
      ? queue.length > 0
        ? watch.item(queue[0]).then((n) => (n ? { ...n, shuffle: queue.slice(1) } : null))
        : Promise.resolve(null)
      : watch.next(item.fileId);
    let here = true;
    upcoming
      .then((n) => {
        if (!here) return;
        setNext(n);
        if (n?.filler === "filler" && !queue) return filler.ahead(n.fileId).then((a) => here && setAhead(a));
      })
      .catch(() => {});
    return () => {
      here = false;
    };
  }, [item]);

  // When the file ends, count down and move on.
  useEffect(() => {
    if (!ended || !next || closed || wait || seconds <= 0) {
      setCountdown(null);
      return;
    }
    setCountdown(seconds);
    const timer = window.setInterval(() => setCountdown((c) => (c == null ? null : c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [ended, next, closed, wait, seconds]);
  useEffect(() => {
    if (countdown != null && countdown <= 0 && next) play.current(next);
  }, [countdown, next]);

  return { next, ahead, closed, close: () => setClosed(true), countdown, seconds };
}
