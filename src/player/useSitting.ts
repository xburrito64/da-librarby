// Notices when nobody's there any more: episodes going by without the mouse or keyboard being touched
// (anywhere in Windows, so working with the mini player on counts as being there). Then the next episode
// waits, and whoever comes back can go back to where they were last awake.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { itemCode, itemName, watch, type PlayItem } from "../library/api";
import { getSetting } from "../ui/settings";
import { seemsAlone, sleptThroughTimer } from "./rules";
import { goBackTo, loadSitting, saveSitting, type Sitting } from "./sitting";

export const STILL_THERE_SETTING = "ui.stillThere";

const POLL_MS = 5000;
/** While it's asked whether someone's there. */
const POLL_ASKING_MS = 700;
/** Answered this soon, they were there all along. */
const AWAKE_AFTER_ALL_MS = 120_000;
/** Going back starts a little before the last touch. */
const EARLIER = 10;

interface Opened {
  item: PlayItem;
  session: number;
}

/** `nearEnd`: the next episode is about to start. */
export function useSitting(item: PlayItem, session: RefObject<number>, time: RefObject<number>, nearEnd: boolean, ended: boolean) {
  const [on, setOn] = useState(true);
  const [offer, setOffer] = useState<Sitting | null>(null);
  /** Opened since the last touch. */
  const [alone, setAlone] = useState<Opened[]>([]);
  const awake = useRef<(Opened & { time: number; at: number }) | null>(null);
  /** Since when it's been waiting for someone (ms), with what to go back to. */
  const waiting = useRef<{ since: number; sitting: Sitting } | null>(null);

  useEffect(() => {
    getSetting<boolean>(STILL_THERE_SETTING).then((v) => setOn(v !== false));
  }, [item]);

  useEffect(() => {
    const opened = { item, session: session.current };
    if (awake.current) {
      setAlone((a) => [...a, opened]);
      return;
    }
    awake.current = { ...opened, time: item.resume ?? 0, at: Date.now() };
    // Fallen asleep with this show last time, and never answered.
    loadSitting().then((s) => s?.titleId === item.titleId && setOffer(s));
  }, [item, session]);

  /** Written down right away: the computer may be off by the time somebody's back. */
  const fallenAsleep = useCallback((slept: Opened[]) => {
    const last = awake.current;
    if (!last || waiting.current) return;
    const until = Math.max(0, last.time - EARLIER);
    const sitting: Sitting = {
      titleId: last.item.titleId,
      titleName: last.item.titleName,
      fileId: last.item.fileId,
      where: itemCode(last.item) || itemName(last.item),
      time: until,
      slept: [
        { fileId: last.item.fileId, session: last.session, until, before: last.item.before },
        ...slept.map((o) => ({ fileId: o.item.fileId, session: o.session, until: null, before: o.item.before })),
      ],
      at: Date.now(),
    };
    waiting.current = { since: Date.now(), sitting };
    saveSitting(sitting);
  }, []);

  const away = () => (awake.current ? (Date.now() - awake.current.at) / 1000 : 0);
  const due = on && nearEnd && seemsAlone(alone.length, away());
  useEffect(() => {
    if (due && ended) fallenAsleep(alone);
  }, [due, ended, alone, fallenAsleep]);

  // Somebody's there.
  const touched = useCallback(() => {
    awake.current = { item, session: session.current, time: time.current, at: Date.now() };
    setAlone((a) => (a.length > 0 ? [] : a));
    const w = waiting.current;
    waiting.current = null;
    if (!w) return;
    if (Date.now() - w.since > AWAKE_AFTER_ALL_MS) setOffer(w.sitting);
    else saveSitting(null);
  }, [item, session, time]);

  useEffect(() => {
    let last = Date.now();
    const timer = window.setInterval(
      () => {
        const since = last;
        last = Date.now();
        watch
          .idle()
          .then((idle) => Date.now() - idle * 1000 > since && touched())
          .catch(() => {});
      },
      due || ended ? POLL_ASKING_MS : POLL_MS,
    );
    return () => window.clearInterval(timer);
  }, [touched, due, ended]);

  /** The sleep timer ran out. */
  const timerRanOut = () => {
    if (sleptThroughTimer(alone.length, away())) fallenAsleep(alone);
  };

  /** Back to where they were awake. Null when that's not possible any more. */
  const goBack = async () => {
    if (!offer) return null;
    setOffer(null);
    await goBackTo(offer);
    awake.current = null;
    setAlone([]);
    const item = await watch.item(offer.fileId);
    return item && { ...item, resume: offer.time > 0 ? offer.time : null };
  };
  const sawIt = () => {
    setOffer(null);
    saveSitting(null);
  };
  return { asking: due, episodes: alone.length, offer, goBack, sawIt, timerRanOut };
}
