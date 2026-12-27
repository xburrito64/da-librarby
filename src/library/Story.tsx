// A show's story, beside its episodes: a film where it came out, "the story so far" after a long break, and
// watching the whole show again. What belongs where is worked out in storyRules.ts.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { convertFileSrc } from "@tauri-apps/api/core";
import { episodeCode, episodeName, img, watch, type FileRow, type TitleDetail, type TitleSummary } from "./api";
import { getSetting, setSetting } from "../ui/settings";
import { CheckIcon, CloseIcon, PlayIcon, UndoIcon } from "../ui/icons";
import { useCopy } from "../theme/copy";
import Typed from "../ui/Typed";
import { useClosing } from "../ui/useClosing";
import { clock, date } from "./details";
import { useEpisodeFrame } from "./EpisodeInfo";
import { canWatchAgain, howLong, LONG_BREAK, storySoFar, timeAround, type StorySoFar } from "./storyRules";

/** Between two episodes: a film of the show that came out then. */
export function FilmHere({ film, onOpen }: { film: TitleSummary; onOpen: (id: number, from?: HTMLElement | null) => void }) {
  const copy = useCopy();
  const seen = film.watched > 0;
  return (
    <button className={`film-here ${seen ? "is-watched" : ""}`} onClick={(e) => onOpen(film.id, e.currentTarget.querySelector<HTMLElement>(".film-here__art"))} title={`Open ${film.name}`}>
      <span className="film-here__decor" aria-hidden="true" />
      <span className="film-here__art">{film.thumb && <img src={img(film.thumb)} alt="" loading="lazy" decoding="async" />}</span>
      <span className="film-here__text">
        <span className="film-here__label">{copy.filmHere}</span>
        <span className="film-here__name">{film.name}</span>
        <span className="film-here__facts">
          {date(film.released)}
          {seen && (
            <>
              {" · "}
              <CheckIcon /> watched
            </>
          )}
        </span>
      </span>
    </button>
  );
}

const lookedKey = (titleId: number) => `ui.lookedBack.${titleId}`;

/** After more than a month away: "It's been 6 weeks. A quick look back?" Once for each break. */
export function LookBackOffer({ title, onLook }: { title: TitleDetail; onLook: () => void }) {
  const copy = useCopy();
  const story = storySoFar(title);
  const last = story?.last ?? 0;
  const [answered, setAnswered] = useState<number | null>(null);
  useEffect(() => {
    getSetting<number>(lookedKey(title.id)).then((at) => setAnswered(at ?? 0));
  }, [title.id]);
  const [now] = useState(() => Date.now() / 1000);
  if (!story || answered == null || answered >= last || now - last < LONG_BREAK) return null;
  const answer = () => {
    setAnswered(last);
    setSetting(lookedKey(title.id), last);
  };
  return (
    <div className="ask look-back" role="group" aria-label="A look back?">
      <Typed as="p" className="ask__title" text={copy.lookBack(howLong(now - last))} />
      <p className="ask__text">The last episodes you finished, and where you stopped. Nothing beyond that.</p>
      <div className="ask__actions">
        <button
          className="btn btn--small btn--primary"
          onClick={() => {
            answer();
            onLook();
          }}
        >
          Look back
        </button>
        <button className="btn btn--small" onClick={answer} data-sfx="back">
          No, I remember
        </button>
      </div>
    </div>
  );
}

/** The last few episodes finished, told by what's written about them, up to where you are. */
export function LookBack({ title, story, onPlay, onClose }: { title: TitleDetail; story: StorySoFar; onPlay: (file: FileRow) => void; onClose: () => void }) {
  const copy = useCopy();
  const panel = useRef<HTMLDivElement>(null);
  useClosing(panel, onClose);
  const code = (f: FileRow) => episodeCode(f, title.seasons.find((s) => s.id === f.seasonId)?.number ?? null);
  const next = title.files.find((f) => f.id === title.upNext?.fileId);
  const { stopped } = story;
  return createPortal(
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__panel so-far" role="dialog" aria-label="The story so far" tabIndex={-1} ref={panel}>
        <button className="epi__close" onClick={onClose} title="Close (Esc)" data-sfx="back">
          <CloseIcon />
        </button>
        <div className="epi__where">
          {title.name} · last watched {date(story.last)}
        </div>
        <h2 className="epi__name">{copy.storySoFar}</h2>
        <ol className="so-far__list">
          {story.episodes.map((f) => (
            <li key={f.id} className="so-far__ep">
              <Still file={f} />
              <div className="so-far__text">
                <span className="so-far__name">
                  <b>{code(f)}</b> {episodeName(f)}
                </span>
                {f.meta?.description && <p className="so-far__desc">{f.meta.description}</p>}
              </div>
            </li>
          ))}
        </ol>
        {next && (
          <div className="so-far__here">
            <p>
              {stopped?.progress
                ? `Then you stopped ${clock(stopped.progress.position)} into ${code(stopped)}.`
                : `That's where you are. Next is ${code(next) || episodeName(next)}.`}
            </p>
            <button
              className="btn btn--primary"
              onClick={() => {
                onClose();
                onPlay(next);
              }}
            >
              <PlayIcon />
              {[stopped ? "Resume" : "Play", code(next)].filter(Boolean).join(" ")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.querySelector(".app") ?? document.body,
  );
}

function Still({ file }: { file: FileRow }) {
  const frame = useEpisodeFrame(file.meta?.thumb ? null : file.path);
  const src = file.meta?.thumb ? img(file.meta.thumb) : frame ? convertFileSrc(frame) : null;
  return <span className="so-far__still">{src && <img src={src} alt="" decoding="async" />}</span>;
}

/** Every episode's been watched: again, from the first one. */
export function WatchAgain({ title, onPlay }: { title: TitleDetail; onPlay: (fileId: number) => void }) {
  const again = async () => {
    if (await watch.again(title.id)) onPlay(title.upNext!.fileId);
  };
  return (
    <button className="btn btn--primary" onClick={() => void again()} title="A fresh round with its own progress. What you've watched before stays as it is." data-sfx="save">
      <UndoIcon />
      Watch again
    </button>
  );
}

/** "Second time around", and the way back out of it. */
export function RoundNote({ title }: { title: TitleDetail }) {
  const [sure, setSure] = useState(false);
  if (!title.round) return null;
  const { number } = title.round;
  return (
    <span className="tp__round">
      <b>{timeAround(number)}</b>
      {canWatchAgain(title) ? null : sure ? (
        <>
          {" · "}Stop this round? The show counts as watched again, and nothing is lost.{" "}
          <button className="link" onClick={() => void watch.notAgain(title.id).then(() => setSure(false))} data-sfx="back">
            Stop it
          </button>{" "}
          <button className="link" onClick={() => setSure(false)}>
            Keep going
          </button>
        </>
      ) : (
        <>
          {" · "}
          <button className="link" onClick={() => setSure(true)}>
            Stop this round
          </button>
        </>
      )}
    </span>
  );
}
