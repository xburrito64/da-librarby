// Filler: the mark on an episode, a season's line about it, and the question when a stretch of it is
// next. Which episodes are filler, and what plays because of it, is decided in the app's other half
// (src-tauri/src/library/filler.rs and watch.rs).
import { filler, watch, type FileRow, type Filler, type TitleDetail } from "./api";
import { stretch } from "./fillerRules";
import { coveredItem, useVeil } from "./veilRules";
import { getSetting, setSetting } from "../ui/settings";
import { NextIcon, PlayIcon } from "../ui/icons";
import { useCopy } from "../theme/copy";
import Typed from "../ui/Typed";

const EXPLAINED: Record<Filler, string> = {
  filler: "Filler: made up for the anime, not part of the original story",
  mixed: "Part story, part filler: it counts as story",
};

export function FillTag({ kind }: { kind: Filler | null }) {
  const copy = useCopy();
  if (!kind) return null;
  return (
    <span className="fill-tag" data-fill={kind} title={EXPLAINED[kind]}>
      {kind === "filler" ? copy.fillerTag : copy.fillerPartTag}
    </span>
  );
}

/** A line under a season's card: how much of it is filler, and whether that's skipped. */
export function FillBar({ title, episodes }: { title: TitleDetail; episodes: FileRow[] }) {
  const count = episodes.filter((f) => f.filler === "filler").length;
  if (count === 0) return null;
  const on = title.fillerChoice === "skip";
  const all = count === episodes.length;
  return (
    <div className="fill-bar">
      <span className="fill-bar__text">
        {all ? (count === 1 ? "This one is filler" : `All ${count} are filler`) : `${count} of ${episodes.length} ${count === 1 ? "is" : "are"} filler`}
      </span>
      <button className="fill-bar__switch" role="switch" aria-checked={on} onClick={() => filler.choose(title.id, on ? null : "skip")} data-sfx={on ? "back" : "save"}>
        Skip filler in this show
        <span className={`toggle ${on ? "is-on" : ""}`} />
      </button>
    </div>
  );
}

const watchedKey = (titleId: number) => `ui.fillerWatched.${titleId}`;

/** "Watch them": this stretch. The second time in the same show it's clear, so it isn't asked again. */
export async function watchThem(titleId: number) {
  if (await getSetting<boolean>(watchedKey(titleId))) await filler.choose(titleId, "watch");
  else await setSetting(watchedKey(titleId), true);
}

/** On the show page, when filler is what's next: skip it, watch it, or always skip it. */
export function FillOffer({ title, onPlay }: { title: TitleDetail; onPlay: (fileId: number) => void }) {
  const copy = useCopy();
  const veil = useVeil().of(title.id);
  const ahead = title.fillerAhead;
  if (!ahead) return null;
  const which = stretch(ahead);
  const one = ahead.count === 1;
  // (The next part of the story's title may be under the veil.)
  const named = !!ahead.then.name && !coveredItem(veil, ahead.then).names;
  return (
    <div className="ask fill-offer" role="group" aria-label="Filler ahead">
      <Typed as="p" className="ask__title" text={copy.fillerAhead({ which, count: ahead.count })} />
      <p className="ask__text">
        {one ? "It isn't" : `Those ${ahead.count} episodes aren't`} part of the original story. That goes on with episode {ahead.then.episode}
        {named ? `, “${ahead.then.name}”` : ""}.
      </p>
      <div className="ask__actions">
        <button className="btn btn--small btn--primary" onClick={() => onPlay(ahead.then.fileId)}>
          <NextIcon />
          Skip to {ahead.then.episode}
        </button>
        <button className="btn btn--small" onClick={() => void watchThem(title.id).then(() => onPlay(ahead.first.fileId))}>
          <PlayIcon />
          Watch {one ? "it" : "them"}
        </button>
        <button className="btn btn--small" onClick={() => filler.choose(title.id, "skip")} data-sfx="save">
          Always skip in this show
        </button>
      </div>
    </div>
  );
}

/** Whether a show may be one watched before, on a drive that isn't connected or with other files. */
export function HistoryOffer({ title }: { title: TitleDetail }) {
  const offer = title.historyOffer;
  if (!offer) return null;
  const parts = [
    offer.watched > 0 ? (title.isMovie ? "watched it" : `watched ${offer.watched} episode${offer.watched === 1 ? "" : "s"}`) : null,
    offer.started > 0 ? (title.isMovie ? "stopped part-way" : `started ${offer.started}${offer.watched > 0 ? " more" : ` episode${offer.started === 1 ? "" : "s"}`}`) : null,
  ].filter(Boolean);
  return (
    <div className="ask history-offer" role="group" aria-label="Watched before?">
      <p className="ask__title">Is this the same {title.name} as before?</p>
      <p className="ask__text">
        You {parts.join(" and ")} from <span className="ask__path">{offer.from}</span>,{" "}
        {offer.away ? "on a drive that isn't connected right now." : "but those files are gone."} Your history can come along to this one.
      </p>
      <div className="ask__actions">
        <button className="btn btn--small btn--primary" onClick={() => watch.answerOffer(offer.oldTitle, offer.newTitle, true)} data-sfx="save">
          Yes, bring it over
        </button>
        <button className="btn btn--small" onClick={() => watch.answerOffer(offer.oldTitle, offer.newTitle, false)}>
          No, start fresh
        </button>
      </div>
    </div>
  );
}
