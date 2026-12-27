// Pieces of the player's controls (PlayerView.tsx keeps the state and passes it in): the volume,
// the menu buttons and their menus (audio and subtitles, chapters, sleep timer, speed) and the
// next-episode card.
import { useState } from "react";
import { mpv } from "./mpv";
import { img, itemCode, itemName, library, type FillerAhead, type Person, type PlayItem } from "../library/api";
import { areFiller, stretch } from "../library/fillerRules";
import { CheckIcon, MuteIcon, PlayIcon, VolumeIcon, VolumeLowIcon } from "../ui/icons";
import type { Skip } from "../library/api";
import { PictureVeil, Veiled } from "../library/Veil";
import { coveredItem, useVeil } from "../library/veilRules";
import { PadSign } from "../controller/PadSign";
import { Face, playedAs } from "../library/Face";
import { delayText } from "./rules";
import type { Strength } from "./sound";
import { trackDetail, trackLabel, type Chapter, type Track, type TrackPrefs } from "./tracks";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SUB_SIZES = [
  { scale: 0.8, label: "Small" },
  { scale: 1, label: "Normal" },
  { scale: 1.2, label: "Large" },
  { scale: 1.45, label: "Huge" },
];
const SUB_POSITIONS = [
  { pos: 100, label: "Bottom" },
  { pos: 94, label: "A bit higher" },
  { pos: 88, label: "Higher" },
];

export interface SubStyle {
  scale: number;
  pos: number;
  /** Move up while the controls are showing, so the bar doesn't cover them. */
  lift: boolean;
}

export const DEFAULT_SUB_STYLE: SubStyle = { scale: 1, pos: 100, lift: true };

export type Menu = "tracks" | "cast" | "chapters" | "speed" | "sleep" | null;

/** The sleep timer: at the end of the episode playing, or at a time. */
export type Sleep = { at: "episode" } | { at: number } | null;
const SLEEP_MINUTES = [15, 30, 45, 60, 90];

export function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Mute button and volume slider. `keys`: its tooltip names the key. */
export function VolumeControl({ volume, muted, keys }: { volume: number; muted: boolean; keys?: boolean }) {
  return (
    <div className="player__volume">
      <button className="player__btn" onClick={() => mpv.command("cycle", "mute")} title={keys ? "Mute (M)" : "Mute"}>
        {muted || volume === 0 ? <MuteIcon /> : volume < 50 ? <VolumeLowIcon /> : <VolumeIcon />}
      </button>
      <input
        className="player__slider"
        type="range"
        min={0}
        max={100}
        value={muted ? 0 : volume}
        style={{ "--v": `${muted ? 0 : volume}%` } as React.CSSProperties}
        onChange={(e) => {
          mpv.setProperty("volume", Number(e.target.value));
          if (muted) mpv.setProperty("mute", false);
        }}
        aria-label="Volume"
      />
    </div>
  );
}

export function MenuButton({
  menu,
  id,
  onMenu,
  title,
  on,
  children,
}: {
  menu: Menu;
  id: Menu;
  onMenu: (m: Menu) => void;
  title: string;
  /** Something in it is switched on (e.g. the sleep timer). */
  on?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button className={`player__btn ${menu === id ? "is-active" : ""} ${on ? "is-on" : ""}`} onClick={() => onMenu(menu === id ? null : id)} title={title}>
      {children}
    </button>
  );
}

function MenuItem({ active, onClick, label, detail }: { active: boolean; onClick: () => void; label: string; detail?: string }) {
  return (
    <button className={`player__item ${active ? "is-active" : ""}`} onClick={onClick}>
      <span className="player__item-check">{active && <CheckIcon />}</span>
      <span className="player__item-label">{label}</span>
      {detail && <span className="player__item-detail">{detail}</span>}
    </button>
  );
}

const STRENGTHS: { value: Strength; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 1, label: "Soft" },
  { value: 2, label: "Strong" },
];

/** Off, soft or strong, side by side: easy to go back and forth between while listening. */
function StrengthRow({ label, hint, value, onChange }: { label: string; hint: string; value: Strength; onChange: (value: Strength) => void }) {
  return (
    <div className="player__steps" role="radiogroup" aria-label={label} title={hint}>
      <span className="player__steps-label">{label}</span>
      <span className="player__steps-row">
        {STRENGTHS.map((s) => (
          <button key={s.value} className={`player__step ${s.value === value ? "is-active" : ""}`} role="radio" aria-checked={s.value === value} onClick={() => onChange(s.value)}>
            {s.label}
          </button>
        ))}
      </span>
    </div>
  );
}

/** Audio, subtitles, and how subtitles look. */
export function TracksMenu({
  tracks,
  subStyle,
  prefs,
  delay,
  onTrack,
  onSubStyle,
  onSound,
  onDelay,
}: {
  tracks: Track[];
  subStyle: SubStyle;
  prefs: TrackPrefs;
  /** Seconds the subtitles come later. */
  delay: number;
  onTrack: (type: "audio" | "sub", track: Track | null) => void;
  onSubStyle: (change: Partial<SubStyle>) => void;
  onSound: (change: Pick<TrackPrefs, "voices" | "night">) => void;
  /** Steps later (or earlier); 0: back to how they are. */
  onDelay: (steps: number) => void;
}) {
  const audio = tracks.filter((t) => t.type === "audio");
  const subs = tracks.filter((t) => t.type === "sub");
  return (
    <div className="player__menu player__menu--tracks">
      <div className="player__menu-col">
        <div className="player__menu-title">Audio</div>
        {audio.length === 0 && <div className="player__menu-empty">None</div>}
        {audio.map((t) => (
          <MenuItem key={t.id} active={!!t.selected} onClick={() => onTrack("audio", t)} label={trackLabel(t)} detail={trackDetail(t)} />
        ))}
        {audio.length > 0 && (
          <>
            <div className="player__menu-title player__menu-title--gap">Sound, for this show</div>
            <StrengthRow
              label="Clear voices"
              hint="Voices stand out more from music and effects"
              value={prefs.voices ?? 0}
              onChange={(v) => onSound({ voices: v || undefined })}
            />
            <StrengthRow
              label="Night sound"
              hint="Loud scenes quieter, quiet scenes louder"
              value={prefs.night ?? 0}
              onChange={(v) => onSound({ night: v || undefined })}
            />
          </>
        )}
      </div>
      <div className="player__menu-col">
        <div className="player__menu-title">Subtitles</div>
        <MenuItem active={!subs.some((t) => t.selected)} onClick={() => onTrack("sub", null)} label="Off" />
        {subs.map((t) => (
          <MenuItem key={t.id} active={!!t.selected} onClick={() => onTrack("sub", t)} label={trackLabel(t)} detail={trackDetail(t)} />
        ))}
      </div>
      <div className="player__menu-col player__menu-col--style">
        <div className="player__menu-title">Subtitle size</div>
        <div className="player__timing" role="radiogroup" aria-label="Subtitle size">
          {SUB_SIZES.map((o) => (
            <button
              key={o.scale}
              className={`player__step ${subStyle.scale === o.scale ? "is-active" : ""}`}
              role="radio"
              aria-checked={subStyle.scale === o.scale}
              onClick={() => onSubStyle({ scale: o.scale })}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="player__menu-title player__menu-title--gap">Position</div>
        {SUB_POSITIONS.map((o) => (
          <MenuItem key={o.pos} active={subStyle.pos === o.pos} onClick={() => onSubStyle({ pos: o.pos })} label={o.label} />
        ))}
        <MenuItem active={subStyle.lift} onClick={() => onSubStyle({ lift: !subStyle.lift })} label="Move up while controls show" />
        <div className="player__menu-title player__menu-title--gap">Timing, for this file</div>
        <div className="player__timing">
          <button className="player__step" onClick={() => onDelay(-1)} title="Earlier (G)">
            −
          </button>
          <button className="player__timing-now" onClick={() => onDelay(0)} disabled={delay === 0} title="Back to how they are">
            {delayText(delay)}
          </button>
          <button className="player__step" onClick={() => onDelay(1)} title="Later (H)">
            +
          </button>
        </div>
      </div>
    </div>
  );
}

/** The chapters, and whether the show's opening is skipped by itself. */
export function ChaptersMenu({
  chapters,
  chapter,
  opening,
  always,
  onAlways,
}: {
  chapters: Chapter[];
  chapter: number;
  /** The opening, when there is one. */
  opening: Skip | null;
  always: boolean;
  onAlways: (on: boolean) => void;
}) {
  return (
    <div className="player__menu">
      <div className="player__menu-col">
        {(opening || always) && (
          <>
            <div className="player__menu-title">Opening{opening ? ` · ${formatTime(opening.from)} to ${formatTime(opening.to)}` : ""}</div>
            <MenuItem active={always} onClick={() => onAlways(!always)} label="Skip it in every episode" />
          </>
        )}
        {chapters.length > 1 && <div className={`player__menu-title ${opening || always ? "player__menu-title--gap" : ""}`}>Chapters</div>}
        {chapters.map((c, i) => (
          <MenuItem
            key={i}
            active={i === chapter}
            onClick={() => mpv.setProperty("chapter", i)}
            label={c.title || `Chapter ${i + 1}`}
            detail={formatTime(c.time)}
          />
        ))}
      </div>
    </div>
  );
}

/** Who's in it (not who's on screen: nobody knows that). Clicking someone shows what else of theirs is here. */
export function CastMenu({ cast, title, voices }: { cast: Person[]; title: { id: number; name: string; isMovie: boolean }; voices: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  /** The other titles of the one clicked; null while they're looked up. */
  const [others, setOthers] = useState<string[] | null>(null);
  const pick = ({ name, character }: Person) => {
    if (open === name) return setOpen(null);
    setOpen(name);
    setOthers(null);
    Promise.all([library.person(name), library.titles()]).then(([person, titles]) => {
      const names = new Map(titles.map((t) => [t.id, t.name]));
      const elsewhere = (person?.roles ?? []).filter((r) => r.titleId !== title.id && names.has(r.titleId));
      // (The same part in a show's thirteen films is one thing to know, not thirteen.)
      const part = playedAs(character);
      const same = part ? elsewhere.filter((r) => playedAs(r.character) === part) : [];
      const list = elsewhere.filter((r) => !same.includes(r)).map((r) => `${playedAs(r.character) ? `${playedAs(r.character)} in ` : ""}${names.get(r.titleId)}`);
      setOthers([
        ...list.slice(0, 6),
        ...(list.length > 6 ? [`${list.length - 6} more`] : []),
        ...(same.length === 1 ? [`${part} again in ${names.get(same[0].titleId)}`] : same.length > 1 ? [`${part} again in ${same.length} others`] : []),
      ]);
    });
  };
  return (
    <div className="player__menu">
      <div className="player__menu-col">
        <div className="player__menu-title">{voices ? "The voices" : title.isMovie ? "In this film" : "In this show"}</div>
        {cast.map((p) => (
          <button key={`${p.name}-${p.character}`} className={`player__who ${open === p.name ? "is-open" : ""}`} onClick={() => pick(p)} title="What else are they in?">
            <Face name={p.name} photo={p.photo} />
            <span className="player__who-name">{p.name}</span>
            {playedAs(p.character) && <span className="player__who-as">{playedAs(p.character)}</span>}
            {open === p.name && others && (
              <span className="player__who-else">{others.length > 0 ? `Also here: ${others.join(", ")}` : "Nothing else of theirs is here"}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SleepMenu({ sleep, minutesLeft, onSleep }: { sleep: Sleep; minutesLeft: number | null; onSleep: (choice: Sleep) => void }) {
  return (
    <div className="player__menu player__menu--narrow">
      <div className="player__menu-col">
        <div className="player__menu-title">Sleep timer</div>
        <MenuItem active={sleep == null} onClick={() => onSleep(null)} label="Off" />
        <MenuItem active={sleep?.at === "episode"} onClick={() => onSleep({ at: "episode" })} label="End of this episode" />
        {SLEEP_MINUTES.map((m) => (
          <MenuItem key={m} active={false} onClick={() => onSleep({ at: Date.now() + m * 60000 })} label={`In ${m} minutes`} />
        ))}
        {minutesLeft != null && <div className="player__menu-empty">Pausing in {minutesLeft} min</div>}
      </div>
    </div>
  );
}

export function SpeedMenu({ speed, onSpeed }: { speed: number; onSpeed: (value: number) => void }) {
  return (
    <div className="player__menu player__menu--narrow">
      <div className="player__menu-col">
        <div className="player__menu-title">Speed</div>
        {SPEEDS.map((s) => (
          <MenuItem key={s} active={Math.abs(s - speed) < 0.01} onClick={() => onSpeed(s)} label={s === 1 ? "Normal" : `${s}×`} />
        ))}
      </div>
    </div>
  );
}

/** The next episode, near the end: plays by itself after a countdown when there is one. */
export function UpNextCard({
  next,
  countdown,
  autoplaySeconds,
  ahead,
  onPlay,
  onSkip,
  onAlwaysSkip,
  onSkipCredits,
  onClose,
}: {
  next: PlayItem;
  /** Filler starts with this one, and nothing was decided about it yet. */
  ahead: FillerAhead | null;
  countdown: number | null;
  autoplaySeconds: number;
  onPlay: () => void;
  /** Past the filler: this once, or from now on in this show. */
  onSkip: () => void;
  onAlwaysSkip: () => void;
  /** Something still comes after the ending playing now. */
  onSkipCredits?: () => void;
  onClose: () => void;
}) {
  const which = ahead && stretch(ahead);
  const hidden = coveredItem(useVeil().of(next.titleId), next);
  return (
    <div className="upnext">
      <div className="upnext__label">{!ahead && <PadSign b="more" />} {countdown != null ? `Next episode in ${Math.max(countdown, 0)}` : "Next episode"}</div>
      <button className="upnext__card" onClick={onPlay}>
        <span className="upnext__still">
          {next.image && <img src={img(next.image)} alt="" />}
          {hidden.pictures && <PictureVeil src={img(next.image)} />}
          <span className="upnext__play">
            <PlayIcon />
          </span>
          {countdown != null && (
            <span className="upnext__timer" style={{ "--p": `${(1 - countdown / autoplaySeconds) * 100}%` } as React.CSSProperties} />
          )}
        </span>
        <span className="upnext__text">
          <span className="upnext__code">{itemCode(next)}</span>
          <span className="upnext__name">
            <Veiled on={hidden.names}>{itemName(next)}</Veiled>
          </span>
          {next.passed > 0 && <span className="upnext__passed">{next.passed} filler skipped</span>}
        </span>
      </button>
      {ahead && (
        <div className="upnext__filler">
          <span className="upnext__filler-text">{areFiller({ which, count: ahead.count })}</span>
          <button className="upnext__filler-btn is-main" onClick={onSkip}>
            <PadSign b="more" /> Skip to {itemCode(ahead.then) || "the story"}
          </button>
          <button className="upnext__filler-btn" onClick={onAlwaysSkip}>
            Always skip
          </button>
        </div>
      )}
      <div className="upnext__end">
        {onSkipCredits && (
          <button className="upnext__dismiss" onClick={onSkipCredits} title="To what comes after the ending">
            Skip credits
          </button>
        )}
        <button className="upnext__dismiss" onClick={onClose}>
          {countdown != null ? "Cancel" : "Hide"}
        </button>
      </div>
    </div>
  );
}

/** A question in the next-episode card's place: is anyone there, or back to where they fell asleep? */
export function AskCard({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="upnext upnext--ask" role="status">
      <div className="upnext__ask">
        <span className="upnext__ask-title">{title}</span>
        {text && <span className="upnext__ask-text">{text}</span>}
        {children && <span className="upnext__ask-buttons">{children}</span>}
      </div>
    </div>
  );
}
