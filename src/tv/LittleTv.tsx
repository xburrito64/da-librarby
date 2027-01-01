// The little TV standing in a theme's drawing on Home: it shows what's really on while it's switched on, tells it when
// pointed at, and a click goes to the big one. (Themes without a drawing have the tab at the top.)
import { useEffect, useRef, useState } from "react";
import { useThemeInfo } from "../theme/theme";
import { littlePicture, lookAtTv, openTv } from "./engine";
import { onNow, showing } from "./rules";
import { useTv } from "./useTv";

/** When it was switched off. (At the start it has been for a while.) */
let offSince = performance.now() - 4 * 60_000;
let wasOn = false;

export default function LittleTv({ shown }: { shown: boolean }) {
  const Drawing = useThemeInfo()?.extras?.TvDrawing;
  const { tv, state } = useTv();
  const channels = showing(tv?.channels ?? []);
  const there = Drawing != null && channels.length > 0;
  const button = useRef<HTMLButtonElement>(null);
  const [inView, setInView] = useState(false);
  const seen = there && inView && shown;

  useEffect(() => {
    if (!there) return;
    const watcher = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    watcher.observe(button.current!);
    return () => watcher.disconnect();
  }, [there]);
  useEffect(() => {
    lookAtTv(seen);
    return () => lookAtTv(false);
  }, [seen]);

  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!seen || !state.on) return;
    setNow(Date.now() / 1000);
    const timer = window.setInterval(() => setNow(Date.now() / 1000), 5000);
    return () => window.clearInterval(timer);
  }, [seen, state.on, state.channel, tv]);

  if (!there) return null;
  if (wasOn && !state.on) offSince = performance.now();
  wasOn = state.on;
  const channel = channels.find((c) => c.key === state.channel) ?? channels[0];
  const on = state.on ? onNow(channel, now)?.on : undefined;
  const name = on && (tv!.shows.find((s) => s.id === on.title)?.name ?? channel.name);
  return (
    <button
      ref={button}
      className={`hero__tv ${state.on ? "is-on" : ""}`}
      aria-label={name ? `To the TV: ${name}` : "To the TV. It's off."}
      onClick={(e) => void openTv(e.currentTarget)}
    >
      <Drawing on={state.on} seen={seen} offSince={offSince} picture={littlePicture} />
      <span className="hero__tv-says" aria-hidden="true">
        {name ?? "It’s off"}
        {name && (
          <small>
            {channel.number} {channel.name}
          </small>
        )}
      </span>
    </button>
  );
}
