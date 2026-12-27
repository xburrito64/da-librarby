// "What shall we watch?": three cards, straight away. Which ones, and why: tonightRules.ts. How they turn
// up (doors, presents, tickets, reels...) is the theme's (theme/base/tonight.css and each theme's own).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { episodeCode, fileInfo, img, library, upNext, type TitleSummary } from "./api";
import { endsAt, LENGTHS, moodsFor, suggest, type Suggestion, type Wishes } from "./tonightRules";
import { describe as rating, toTier } from "../rating/scale";
import { useRatingSettings } from "../rating/settings";
import { CloseIcon, DiceIcon, InfoIcon, PlayIcon } from "../ui/icons";
import { useClosing } from "../ui/useClosing";
import Typed from "../ui/Typed";
import { useCopy } from "../theme/copy";
import { playSound } from "../theme/sound";

/** When the first card opens, and how long after it each next one does (ms). The themes' own movements are
 *  set to these: see --opens in base/tonight.css. */
const FIRST = 700;
const NEXT = 620;
/** Other cards can be asked for this often; after that, the app picks. */
const DEALS = 3;

/** What a card would play, and until when. */
interface Plan {
  fileId: number | null;
  facts: string[];
}

/** An episode's (or film's) length in minutes: looked up in the file itself, if it's not known yet. */
async function minutesOf(path: string, known: number | null | undefined) {
  if (known) return known;
  const now = await fileInfo.get(path).catch(() => null);
  if (now?.duration) return now.duration / 60;
  return new Promise<number | null>((done) => {
    const timer = window.setTimeout(() => done(null), 8000);
    const off = fileInfo.onReady((p, info) => {
      if (p !== path) return;
      window.clearTimeout(timer);
      done(info?.duration ? info.duration / 60 : null);
      off.then((f) => f());
    });
  });
}

function usePlan({ title }: Suggestion, evening: boolean): Plan {
  const [plan, setPlan] = useState<Plan>({ fileId: null, facts: [] });
  useEffect(() => {
    let current = true;
    (async () => {
      const detail = await library.title(title.id);
      const up = detail && upNext(detail);
      if (!detail || !up || !current) return;
      const code = up.file.role === "episode" ? episodeCode(up.file, detail.seasons.find((s) => s.id === up.file.seasonId)?.number ?? null) : "";
      setPlan({ fileId: up.file.id, facts: [code].filter(Boolean) });
      const p = up.file.progress;
      const minutes = await minutesOf(up.file.path, p?.duration ? p.duration / 60 : title.minutes);
      if (!current || !minutes) return;
      const from = up.mode === "resume" && p ? p.position / 60 : 0;
      const left = Math.max(1, Math.round(minutes - from));
      const several = evening && !title.isMovie ? Math.min(4, title.episodes - title.watched) : 1;
      const end = endsAt(left + minutes * (several - 1), new Date());
      const length = from > 0 ? `${left} min left` : left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`;
      setPlan({
        fileId: up.file.id,
        facts: [code, length, several > 1 ? `${several} episodes end at ${end.time}` : `Ends at ${end.time}${end.beforeMidnight ? ", before midnight" : ""}`].filter(Boolean),
      });
    })().catch(() => {});
    return () => {
      current = false;
    };
  }, [title, evening]);
  return plan;
}

export default function Tonight({
  titles,
  onPlay,
  onOpen,
  onClose,
}: {
  titles: TitleSummary[];
  onPlay: (fileId: number) => void;
  onOpen: (id: number) => void;
  onClose: () => void;
}) {
  const copy = useCopy().tonight;
  const { style } = useRatingSettings();
  const rated = useCallback((score: number) => (style === "tier" ? `the ${toTier(score).tier} tier` : style === "thumbs" || style === "feelings" ? `a “${rating(score, style)}”` : rating(score, style)), [style]);
  const panel = useRef<HTMLDivElement>(null);
  useClosing(panel, onClose);

  const [wishes, setWishes] = useState<Wishes>({ length: null, mood: null });
  const shown = useRef(new Set<number>());
  const deal = useCallback(
    (wanted: Wishes) => {
      const picks = suggest(titles, wanted, { now: Date.now() / 1000, rated, shown: shown.current });
      picks.forEach((p) => shown.current.add(p.title.id));
      return picks;
    },
    [titles, rated],
  );
  const [hand, setHand] = useState(() => ({ n: 1, picks: deal(wishes) }));
  /** How many cards are open. */
  const [open, setOpen] = useState(0);
  /** Picked by the app, after too many other cards. */
  const [decided, setDecided] = useState<number | null>(null);
  const moods = useMemo(() => moodsFor(titles), [titles]);

  useEffect(() => {
    setOpen(0);
    const timers = hand.picks.map((_, i) =>
      window.setTimeout(() => {
        setOpen(i + 1);
        playSound("reveal");
      }, FIRST + i * NEXT),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [hand]);

  const wish = (change: Partial<Wishes>) => {
    const next = { ...wishes, ...change };
    setWishes(next);
    setDecided(null);
    // (Another wish is a fresh start, not one of the few redeals.)
    shown.current = new Set();
    setHand({ n: 1, picks: deal(next) });
  };
  const again = () => {
    if (hand.n < DEALS) return setHand({ n: hand.n + 1, picks: deal(wishes) });
    const pick = hand.picks[Math.floor(Math.random() * hand.picks.length)];
    setOpen(hand.picks.length);
    setDecided(pick.title.id);
    playSound("save");
  };

  // Left and right go from card to card.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const plays = [...(panel.current?.querySelectorAll<HTMLElement>(".pick.is-open:not(.is-passed) .pick__play") ?? [])];
    if (plays.length === 0) return;
    e.preventDefault();
    const at = plays.indexOf(document.activeElement as HTMLElement);
    plays[at < 0 ? 0 : (at + (e.key === "ArrowRight" ? 1 : plays.length - 1)) % plays.length].focus();
    playSound("move");
  };

  const chosen = hand.picks.find((p) => p.title.id === decided);
  // (Over everything, the navigation too.)
  return createPortal(
    <div className="modal tonight" onKeyDown={onKeyDown}>
      <span className="tonight__scene" aria-hidden="true" />
      <div className="tonight__stage" ref={panel} tabIndex={-1} role="dialog" aria-label={copy.title}>
        <button className="icon-btn tonight__close" onClick={onClose} title="Close (Esc)" data-sfx="back">
          <CloseIcon />
        </button>
        <header className="tonight__head">
          <Typed key={chosen ? "decided" : "title"} as="h2" className="tonight__title" text={chosen ? copy.decided : copy.title} />
          {!chosen && (
            <div className="tonight__wishes">
              {LENGTHS.map((l) => (
                <button key={l.id} className={`filter ${wishes.length === l.id ? "is-on" : ""}`} aria-pressed={wishes.length === l.id} onClick={() => wish({ length: wishes.length === l.id ? null : l.id })}>
                  {l.label}
                </button>
              ))}
              {moods.length > 0 && <span className="tonight__gap" />}
              {moods.map((m) => (
                <button key={m.id} className={`filter ${wishes.mood === m.id ? "is-on" : ""}`} aria-pressed={wishes.mood === m.id} onClick={() => wish({ mood: wishes.mood === m.id ? null : m.id })}>
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </header>
        {hand.picks.length === 0 ? (
          <Typed as="p" className="tonight__none" text={copy.none} />
        ) : (
          <div className="tonight__cards" key={hand.picks.map((p) => p.title.id).join() + hand.n}>
            {hand.picks.map((p, i) => (
              <PickCard
                key={p.title.id}
                pick={p}
                n={i}
                open={i < open}
                state={chosen ? (chosen === p ? "is-chosen" : "is-passed") : ""}
                evening={wishes.length === "evening"}
                reel={titles}
                onPlay={(fileId) => {
                  onClose();
                  onPlay(fileId);
                }}
                onOpen={() => {
                  onClose();
                  onOpen(p.title.id);
                }}
              />
            ))}
          </div>
        )}
        <footer className="tonight__foot">
          {chosen ? (
            <button className="link" onClick={onClose} data-sfx="back">
              {copy.refuse}
            </button>
          ) : (
            hand.picks.length > 0 && (
              <button className="btn" onClick={again} disabled={open < hand.picks.length}>
                <DiceIcon />
                {hand.n < DEALS ? copy.again : copy.decide}
              </button>
            )
          )}
        </footer>
      </div>
    </div>,
    document.querySelector(".app") ?? document.body,
  );
}

function PickCard({
  pick,
  n,
  open,
  state,
  evening,
  reel,
  onPlay,
  onOpen,
}: {
  pick: Suggestion;
  n: number;
  open: boolean;
  state: string;
  evening: boolean;
  reel: TitleSummary[];
  onPlay: (fileId: number) => void;
  onOpen: () => void;
}) {
  const plan = usePlan(pick, evening);
  const { title } = pick;
  const playRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state === "is-chosen") playRef.current?.focus({ preventScroll: true });
  }, [state]);
  // What rushes past before it, where a theme has reels (elsewhere they aren't even loaded).
  const [passing] = useState(() =>
    reel
      .filter((t) => t.thumb && t.id !== title.id)
      .map((t) => ({ t, r: Math.random() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, 7)
      .map((x) => x.t),
  );
  return (
    <article className={`pick pick--${pick.slot} ${open ? "is-open" : ""} ${state}`} style={{ "--n": n, "--c": title.color ?? undefined } as React.CSSProperties}>
      <div className="pick__sheet">
      <div className="pick__box">
        <button className="pick__art" onClick={() => plan.fileId != null && onPlay(plan.fileId)} tabIndex={-1} disabled={!open} title={open ? `Play ${title.name}` : undefined}>
          {title.thumb ? <img src={img(title.thumb)} alt="" decoding="async" /> : <span className="pick__placeholder">{title.name}</span>}
        </button>
        <span className="pick__shell" aria-hidden="true">
          <span className="pick__reel">
            {passing.map((t) => (
              <img key={t.id} src={img(t.thumb)} alt="" loading="lazy" decoding="async" />
            ))}
          </span>
          <span className="pick__a" />
          <span className="pick__b" />
          <span className="pick__c" />
        </span>
      </div>
      <div className="pick__text" inert={!open}>
        <p className="pick__why">{pick.why}</p>
        <h3 className="pick__name">{title.name}</h3>
        <p className="pick__facts">{plan.facts.length > 0 ? plan.facts.join(" · ") : "\u00a0"}</p>
        <div className="pick__actions">
          <button ref={playRef} className="btn btn--primary btn--small pick__play" disabled={plan.fileId == null} onClick={() => plan.fileId != null && onPlay(plan.fileId)}>
            <PlayIcon />
            {pick.slot === "going" ? "Carry on" : "Play"}
          </button>
          <button className="icon-btn" onClick={onOpen} title="More about it">
            <InfoIcon />
          </button>
        </div>
      </div>
      </div>
    </article>
  );
}
