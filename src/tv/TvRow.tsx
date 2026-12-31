// The little TV on Home: it runs, without a sound, and a click goes to it. Beside it what's on, and other channels.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { img, type TitleSummary } from "../library/api";
import { lookAtTv, openTv, placeTv, pointAtTv, switchTv, tuneTv, unplaceTv } from "./engine";
import { onNow, showing } from "./rules";
import { useTv } from "./useTv";

const clock = (at: number) => new Date(at * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const OTHERS = 5;

export default function TvRow({ titles, shown }: { titles: TitleSummary[]; shown: boolean }) {
  const slot = useRef<HTMLDivElement>(null);
  const { tv, state, ready } = useTv();
  const [now, setNow] = useState(() => Date.now() / 1000);

  useLayoutEffect(() => {
    const el = slot.current!;
    placeTv(el);
    return () => unplaceTv(el);
  }, []);

  // It only moves while it can be seen.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "80px" });
    watcher.observe(slot.current!);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => lookAtTv(seen && shown), [seen, shown]);
  useEffect(() => {
    if (!seen || !shown) return;
    setNow(Date.now() / 1000);
    const timer = window.setInterval(() => setNow(Date.now() / 1000), 5000);
    return () => window.clearInterval(timer);
  }, [seen, shown, tv]);

  const channels = showing(tv?.channels ?? []);
  const at = Math.max(0, channels.findIndex((c) => c.key === state.channel));
  const channel = channels[at];
  const on = channel && onNow(channel, now);
  const name = (id: number) => tv?.shows.find((s) => s.id === id)?.name ?? "";
  const cover = on && titles.find((t) => t.id === on.on.title);
  // The ones that come next when zapping.
  const others = channels.length > 1 ? [...channels.slice(at + 1), ...channels.slice(0, at)].slice(0, OTHERS) : [];

  return (
    <div className="tv-row">
      <div className={`tv-row__set ${ready ? "is-ready" : ""}`}>
        {/* (Until its page is there.) */}
        <div className="tv-row__wait" style={{ backgroundImage: cover ? `url("${img(cover.banner ?? cover.thumb)}")` : undefined }} />
        <div className="tv-row__slot" ref={slot} />
        <button
          className="tv-row__go"
          aria-label={on ? `Go to the TV: ${name(on.on.title)}` : "Go to the TV"}
          onClick={() => void openTv()}
          onPointerEnter={() => pointAtTv(true)}
          onPointerLeave={() => pointAtTv(false)}
        />
      </div>
      <div className="tv-row__side">
        {channel && on && (
          <div className="tv-row__now" key={channel.key}>
            <p className="tv-row__channel">
              <b>{channel.number}</b> {channel.name}
            </p>
            {state.on ? (
              <>
                <h3 className="tv-row__name">{name(on.on.title)}</h3>
                <p className="tv-row__what">
                  {on.on.what}
                  {!channel.songs && `, since ${clock(on.on.at)}`}
                </p>
                <div className="tv-row__bar" aria-hidden="true">
                  <i style={{ transform: `scaleX(${Math.min(1, Math.max(0, (now - on.on.at) / on.on.len))})` }} />
                </div>
                {on.next && !channel.songs && (
                  <p className="tv-row__next">
                    Then, at {clock(on.next.at)}: {name(on.next.title)}
                  </p>
                )}
              </>
            ) : (
              <>
                <h3 className="tv-row__name">It&rsquo;s switched off</h3>
                <button className="btn btn--small" onClick={switchTv}>
                  Switch it on
                </button>
              </>
            )}
          </div>
        )}
        {state.on && others.length > 0 && (
          <ul className="tv-row__others" aria-label="Other channels">
            {others.map((c) => (
              <li key={c.key}>
                <button className="tv-row__other" onClick={() => tuneTv(c.key)}>
                  <b>{c.number}</b>
                  <span>{c.name}</span>
                  <em>{name(onNow(c, now)!.on.title)}</em>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
