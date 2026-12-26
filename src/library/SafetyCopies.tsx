// Safety copies of the watch history (src-tauri/src/library/backup.rs): in Settings → Library folders,
// and the one question about a second place on Home.
import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { backup, type Copies, type SafetyCopy } from "./api";
import { formatDuration } from "./WatchStats";
import { CloseIcon } from "../ui/icons";

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "212 watched · 9 ratings · 53 h" */
function inNumbers(c: { watched: number; ratings: number; seconds: number }) {
  return [`${c.watched.toLocaleString()} watched`, count(c.ratings, "rating"), c.seconds >= 60 ? formatDuration(c.seconds) : null].filter(Boolean).join(" · ");
}

function dayName(copy: SafetyCopy) {
  const day = new Date(`${copy.stamp.slice(0, 10)}T12:00`);
  const days = Math.round((new Date().setHours(12, 0, 0, 0) - day.getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  const sameYear = day.getFullYear() === new Date().getFullYear();
  return day.toLocaleDateString([], { weekday: "short", day: "numeric", month: "long", year: sameYear ? undefined : "numeric" });
}

const time = (seconds: number) => new Date(seconds * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const KINDS: Record<SafetyCopy["kind"], string | null> = {
  day: null,
  beforeGoingBack: "before going back",
  beforeUpdate: "before an app update",
  kept: "kept: much more was in it",
};

const FEW = 4;

export function SafetyCopies({ onError }: { onError: (m: string) => void }) {
  const [state, setState] = useState<Copies | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [cloud, setCloud] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(() => backup.copies().then(setState).catch((e) => onError(String(e))), [onError]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Does one thing at a time, then shows how things are. */
  const run = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setSaid(null);
    try {
      await work();
      if (done) setSaid(done);
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy(false);
      void load();
    }
  };

  const choose = (path: string) => {
    setCloud(null);
    void run(() => backup.setPlace(path), "The first copy is there already.");
  };
  const pick = async () => {
    const path = await open({ directory: true, multiple: false, title: "Where should the second copy go?" });
    if (typeof path !== "string") return;
    if (await backup.isCloud(path)) setCloud(path);
    else choose(path);
  };

  if (!state) return null;
  const { place, suggestion, copies, now } = state;
  const shown = all ? copies : copies.slice(0, FEW);
  return (
    <section className="settings__more copies">
      <h3 className="settings__title">Safety copies</h3>
      <p className="settings__text">
        Every day you watch something, the app copies its memory by itself: what you've watched, your ratings, your lists. Not the
        videos. Right now that's {inNumbers(now)}.
      </p>

      <div className="folder">
        <span className="folder__path">{place ? place.path : "No second place yet"}</span>
        <span className="folder__info">
          {place
            ? place.online
              ? place.cloud
                ? "a copy here too · uploaded by a cloud service"
                : "a copy here too"
              : "not connected: caught up on when it's back"
            : "if this drive breaks, the copies go with it"}
        </span>
        {!place && suggestion && (
          <button className="btn btn--small btn--primary" disabled={busy} onClick={() => choose(`${suggestion.drive}\\`)}>
            Use {suggestion.drive}
            {suggestion.label ? ` (${suggestion.label})` : ""}
          </button>
        )}
        <button className="btn btn--small" disabled={busy} onClick={() => void pick()}>
          {place ? "Change…" : suggestion ? "Another place…" : "Choose a place…"}
        </button>
        {place && (
          <button className="btn btn--small" disabled={busy} onClick={() => void run(() => backup.setPlace(null))}>
            Stop
          </button>
        )}
      </div>
      {cloud && (
        <div className="ask">
          <p className="ask__title">That looks like a cloud folder</p>
          <p className="ask__text">What you've watched and when would be uploaded with it. Your TMDB key never is.</p>
          <div className="ask__actions">
            <button className="btn btn--small" onClick={() => choose(cloud)}>
              Use it anyway
            </button>
            <button className="btn btn--small btn--primary" onClick={() => setCloud(null)}>
              Pick another
            </button>
          </div>
        </div>
      )}

      {shown.length > 0 && (
        <ul className="copies__list">
          {shown.map((c) => (
            <li key={c.path} className="copies__row">
              <span className="copies__day">
                {dayName(c)}
                <span className="copies__time">{[time(c.madeAt), KINDS[c.kind], c.elsewhere ? "in the second place" : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="copies__inside">{inNumbers(c.inside)}</span>
              {asking !== c.path ? (
                <button className="btn btn--small" disabled={busy} onClick={() => setAsking(c.path)}>
                  Bring back…
                </button>
              ) : (
                <div className="ask copies__ask">
                  <p className="ask__title">Go back to how it was then?</p>
                  <p className="ask__text">
                    {difference(now.watched, c.inside.watched)} How the app looks stays. A copy of today is made first, so you can undo this.
                  </p>
                  <div className="ask__actions">
                    <button
                      className="btn btn--small btn--primary"
                      disabled={busy}
                      onClick={() => {
                        setAsking(null);
                        void run(() => backup.restore(c.path), "Done. Today's copy is in the list, in case you want to go back again.");
                      }}
                    >
                      Bring it back
                    </button>
                    <button className="btn btn--small" onClick={() => setAsking(null)}>
                      Leave it
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="field-row">
        <button className="btn btn--small" disabled={busy} onClick={() => void run(backup.now, "Copied.")}>
          {busy ? "One moment…" : "Copy now"}
        </button>
        <button className="btn btn--small" onClick={() => backup.page().catch((e) => onError(String(e)))}>
          Read it in the browser
        </button>
        {copies.length > FEW && (
          <button className="btn btn--small" onClick={() => setAll((v) => !v)}>
            {all ? "Show fewer" : `Show all ${copies.length}`}
          </button>
        )}
      </div>
      {said && <p className="settings__text">{said}</p>}
    </section>
  );
}

function difference(now: number, then: number) {
  if (now === then) return "The same number of episodes and movies are watched in both.";
  const n = Math.abs(now - then);
  return now > then ? `${count(n, "episode or movie", "episodes and movies")} watched since then would count as not watched.` : `${n.toLocaleString()} more would count as watched.`;
}

/** Once, when there's enough history to miss: should a second copy go to another drive? */
export function SecondPlaceNote() {
  const [state, setState] = useState<Copies | null>(null);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => backup.copies().then(setState).catch(() => {}), 15000);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 6000);
    return () => window.clearTimeout(timer);
  }, [done]);

  if (done)
    return (
      <div className="update-note" role="status">
        <p className="update-note__title">{done}</p>
      </div>
    );
  if (!state || state.asked || state.place || !state.suggestion || state.now.watched < 10) return null;
  const drive = state.suggestion;
  const no = () => {
    setState(null);
    backup.decline().catch(() => {});
  };
  const yes = () => {
    setState(null);
    backup
      .setPlace(`${drive.drive}\\`)
      .then(() => setDone("Safe in two places now."))
      .catch((e) => setDone(String(e)));
  };
  return (
    <div className="update-note" role="status">
      <button className="icon-btn update-note__close" onClick={no} title="No thanks" data-sfx="back">
        <CloseIcon />
      </button>
      <p className="update-note__title">Keep a second copy of your history?</p>
      <p className="update-note__text">
        {state.now.watched} episodes and movies watched, and all of it is on one drive. A small copy on {drive.drive}
        {drive.label ? ` (${drive.label})` : ""} would survive that one breaking.
      </p>
      <div className="update-note__actions">
        <button className="btn btn--small btn--primary" onClick={yes} data-sfx="save">
          Yes, on {drive.drive}
        </button>
        <button className="btn btn--small" onClick={no}>
          No thanks
        </button>
      </div>
    </div>
  );
}

/** "It was found again somewhere else" for the message box. */
export function movedText(moved: { name: string; to: string }[]) {
  if (moved.length === 1) return `${moved[0].name} moved, and everything you've watched came along.`;
  return `${moved.length} shows and movies moved, and everything you've watched came along.`;
}

