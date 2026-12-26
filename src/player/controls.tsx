// Pieces of the player's controls (PlayerView.tsx keeps the state and passes it in): the volume,
// the menu buttons and their menus (audio and subtitles, chapters, sleep timer, speed) and the
// next-episode card.
import { mpv } from "./mpv";
import { img, itemCode, itemName, type FillerAhead, type PlayItem } from "../library/api";
import { areFiller, stretch } from "../library/fillerRules";
import { CheckIcon, MuteIcon, PlayIcon, VolumeIcon, VolumeLowIcon } from "../ui/icons";
import { trackDetail, trackLabel, type Chapter, type Track } from "./tracks";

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

export type Menu = "tracks" | "chapters" | "speed" | "sleep" | null;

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

/** Audio, subtitles, and how subtitles look. */
export function TracksMenu({
  tracks,
  subStyle,
  onTrack,
  onSubStyle,
}: {
  tracks: Track[];
  subStyle: SubStyle;
  onTrack: (type: "audio" | "sub", track: Track | null) => void;
  onSubStyle: (change: Partial<SubStyle>) => void;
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
        {SUB_SIZES.map((o) => (
          <MenuItem key={o.scale} active={subStyle.scale === o.scale} onClick={() => onSubStyle({ scale: o.scale })} label={o.label} />
        ))}
        <div className="player__menu-title player__menu-title--gap">Position</div>
        {SUB_POSITIONS.map((o) => (
          <MenuItem key={o.pos} active={subStyle.pos === o.pos} onClick={() => onSubStyle({ pos: o.pos })} label={o.label} />
        ))}
        <MenuItem active={subStyle.lift} onClick={() => onSubStyle({ lift: !subStyle.lift })} label="Move up while controls show" />
      </div>
    </div>
  );
}

export function ChaptersMenu({ chapters, chapter }: { chapters: Chapter[]; chapter: number }) {
  return (
    <div className="player__menu">
      <div className="player__menu-col">
        <div className="player__menu-title">Chapters</div>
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
  onClose: () => void;
}) {
  const which = ahead && stretch(ahead);
  return (
    <div className="upnext">
      <div className="upnext__label">{countdown != null ? `Next episode in ${Math.max(countdown, 0)}` : "Next episode"}</div>
      <button className="upnext__card" onClick={onPlay}>
        <span className="upnext__still">
          {next.image && <img src={img(next.image)} alt="" />}
          <span className="upnext__play">
            <PlayIcon />
          </span>
          {countdown != null && (
            <span className="upnext__timer" style={{ "--p": `${(1 - countdown / autoplaySeconds) * 100}%` } as React.CSSProperties} />
          )}
        </span>
        <span className="upnext__text">
          <span className="upnext__code">{itemCode(next)}</span>
          <span className="upnext__name">{itemName(next)}</span>
          {next.passed > 0 && <span className="upnext__passed">{next.passed} filler skipped</span>}
        </span>
      </button>
      {ahead && (
        <div className="upnext__filler">
          <span className="upnext__filler-text">{areFiller({ which, count: ahead.count })}</span>
          <button className="upnext__filler-btn is-main" onClick={onSkip}>
            Skip to {itemCode(ahead.then) || "the story"}
          </button>
          <button className="upnext__filler-btn" onClick={onAlwaysSkip}>
            Always skip
          </button>
        </div>
      )}
      <button className="upnext__dismiss" onClick={onClose}>
        {countdown != null ? "Cancel" : "Hide"}
      </button>
    </div>
  );
}
