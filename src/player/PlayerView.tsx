// The player: mpv draws the video underneath the page; these are the controls on top.
// Its habits live in hooks beside it: saving progress (useProgress), the sleep timer (useSleepTimer), the next
// episode (useUpNext), openings (useSkips), "what did they say?" (useSaidAgain), falling asleep (useSitting)
// and subtitle fixes (useSubtitleFixes).
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { mpv } from "./mpv";
import { filler, library, watch, itemCode, itemName, reveal, type PlayItem, type TitleDetail } from "../library/api";
import { castOf } from "../library/Face";
import { getSetting, setSetting } from "../ui/settings";
import { useCopy } from "../theme/copy";
import {
  BackIcon,
  CameraIcon,
  ChaptersIcon,
  CloseIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  LeaveMiniIcon,
  MiniPlayerIcon,
  MoonIcon,
  MuteIcon,
  NextIcon,
  PauseIcon,
  PeopleIcon,
  PlayIcon,
  SaidIcon,
  Skip10Icon,
  SpeedIcon,
  SubtitlesIcon,
  VolumeIcon,
  VolumeLowIcon,
} from "../ui/icons";
import { useSeekPictures } from "./thumbs";
import { applyTrackPrefs, type Chapter, type Track, type TrackChoice, type TrackPrefs } from "./tracks";
import { isForgotten } from "./sitting";
import { applySound } from "./sound";
import { useProgress } from "./useProgress";
import { useSaidAgain } from "./useSaidAgain";
import { useSitting } from "./useSitting";
import { useSkips } from "./useSkips";
import { useSleepTimer } from "./useSleepTimer";
import { useSubtitleFixes } from "./useSubtitleFixes";
import { useUpNext } from "./useUpNext";
import { Veiled } from "../library/Veil";
import { coveredItem, useVeil } from "../library/veilRules";
import {
  AskCard,
  CastMenu,
  ChaptersMenu,
  DEFAULT_SUB_STYLE,
  formatTime,
  MenuButton,
  SleepMenu,
  SpeedMenu,
  TracksMenu,
  UpNextCard,
  VolumeControl,
  type Menu,
  type SubStyle,
} from "./controls";
import { CORNER_DEFAULT_WIDTH, CORNER_SETTING, CORNER_WIDTH_SETTING, cornerRect, type CornerRect } from "./corner";
import { PadSign } from "../controller/PadSign";
import { usePadPlayer } from "../controller/usePadPlayer";
import "./PlayerView.css";

const HIDE_CONTROLS_AFTER_MS = 2800;
/** The "next episode" card shows up this close to the end. */
const UP_NEXT_SECONDS = 40;
const ENDING_CHAPTER = /\b(ed|ending|outro|credits|preview|next episode)\b/i;
/** How far subtitles move up while the controls are showing (percent of the picture). */
const SUB_LIFT = 9;
/** How far the mouse moves on the mini player before it counts as dragging the window. */
const DRAG_THRESHOLD = 4;

interface Props {
  item: PlayItem;
  onNext: (next: PlayItem) => void;
  onBack: () => void;
  /** Playing on in the corner while the library shows (see corner.ts). */
  corner: boolean;
  onCorner: (on: boolean) => void;
  /** Where the corner box is (null when not in the corner), for the library's hole. */
  onCornerRect: (rect: CornerRect | null) => void;
}

export default function PlayerView({ item, onNext, onBack, corner, onCorner, onCornerRect }: Props) {
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(item.resume ?? 0);
  const [duration, setDuration] = useState(item.duration ?? 0);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapter, setChapter] = useState(-1);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ended, setEnded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [mini, setMini] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  // The mouse has left the window (onto another screen): only the picture shows, paused or not.
  const [away, setAway] = useState(false);
  const [menu, setMenu] = useState<Menu>(null);
  const [resumedAt, setResumedAt] = useState<number | null>(null);
  const [hover, setHover] = useState<{ x: number; time: number } | null>(null);
  const [subStyle, setSubStyle] = useState<SubStyle>(DEFAULT_SUB_STYLE);
  const [showRemaining, setShowRemaining] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [notice, setNotice] = useState<{ text: string; path?: string } | null>(null);
  const [cornerWidth, setCornerWidth] = useState(CORNER_DEFAULT_WIDTH);
  const [aspect, setAspect] = useState(16 / 9);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  const copy = useCopy();
  const veil = useVeil().of(item.titleId);
  /** The show or film it's from, for who's in it. */
  const [from, setFrom] = useState<TitleDetail | null>(null);
  useEffect(() => {
    let current = true;
    library.title(item.titleId).then((t) => current && setFrom(t)).catch(() => {});
    return () => {
      current = false;
    };
  }, [item.titleId]);
  const cast = from ? castOf(from) : [];

  const timeRef = useRef(item.resume ?? 0);
  const durationRef = useRef(item.duration ?? 0);
  const pausedRef = useRef(false);
  const draggingRef = useRef(false);
  /** This show's own choices; the ref for what happens right as a file opens. */
  const [prefs, setPrefs] = useState<TrackPrefs>({});
  const prefsRef = useRef<TrackPrefs>({});
  const hideTimer = useRef<number | undefined>(undefined);
  const clickTimer = useRef<number | undefined>(undefined);
  const seekRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef(false);
  const pressRef = useRef<{ x: number; y: number } | null>(null);
  const draggedRef = useRef(false);
  const pictures = useSeekPictures(item.path);
  /** This opening of the file: each one is kept as its own viewing. */
  const sessionRef = useRef(0);

  // ----- Loading a file -----

  useEffect(() => {
    const { fileId, titleId } = item;
    const session = Date.now();
    sessionRef.current = session;
    timeRef.current = item.resume ?? 0;
    durationRef.current = item.duration ?? 0;
    setTime(item.resume ?? 0);
    setDuration(item.duration ?? 0);
    setLoading(true);
    setEnded(false);
    setError(null);
    setChapters([]);
    setChapter(-1);
    setResumedAt(item.resume);

    // (The tracks belong to this file only: what was picked in the one before doesn't carry over.)
    const start = `start=${item.resume ? item.resume.toFixed(2) : "none"},aid=auto,sid=auto`;
    getSetting<TrackPrefs>(`ui.tracks.${titleId}`).then((p) => {
      prefsRef.current = p ?? {};
      setPrefs(prefsRef.current);
      // Each show keeps its own speed (normal unless changed for it).
      mpv.setProperty("speed", p?.speed ?? 1);
    });
    // (Playing on is asked for after it: at the end of a file mpv pauses again right after being told not to.)
    mpv
      .command("loadfile", item.path, "replace", -1, start)
      .then(() => mpv.setProperty("pause", false))
      .catch((e) => setError(String(e)));
    return () => {
      // Leaving this file (back, next episode or closing): remember where it stopped.
      if (durationRef.current > 0 && !isForgotten(session)) watch.save(fileId, timeRef.current, durationRef.current, true, session);
    };
  }, [item]);

  // ----- What mpv reports -----

  useEffect(() => {
    const offs = [
      mpv.onProperty((name, value) => {
        switch (name) {
          case "pause":
            pausedRef.current = value === true;
            setPaused(value === true);
            break;
          case "time-pos":
            if (typeof value === "number") {
              timeRef.current = value;
              if (!draggingRef.current) setTime(value);
            }
            break;
          case "duration":
            if (typeof value === "number") {
              durationRef.current = value;
              setDuration(value);
            }
            break;
          case "track-list":
            setTracks(Array.isArray(value) ? (value as Track[]) : []);
            break;
          case "chapter-list":
            setChapters(Array.isArray(value) ? (value as Chapter[]) : []);
            break;
          case "chapter":
            setChapter(typeof value === "number" ? value : -1);
            break;
          case "volume":
            if (typeof value === "number") setVolume(value);
            break;
          case "mute":
            setMuted(value === true);
            break;
          case "speed":
            if (typeof value === "number") setSpeed(value);
            break;
          case "eof-reached":
            setEnded(value === true);
            break;
        }
      }),
      mpv.onEvent((e) => {
        if (e.event === "start-file") {
          setLoading(true);
          // (At the end of a file mpv pauses, also right after being told not to: only now does it stick.)
          mpv.setProperty("pause", false).catch(() => {});
        } else if (e.event === "playback-restart") setLoading(false);
        else if (e.event === "file-loaded") {
          setError(null);
          mpv.getProperty<Track[]>("track-list").then((list) => applyTrackPrefs(list, prefsRef.current)).then(() => fileLoadedRef.current()).catch(() => {});
        } else if (e.event === "end-file" && e.reason === "error") {
          setLoading(false);
          setError(e.error ?? "This file could not be played.");
        }
      }),
    ];
    // Values that don't change on their own still need a first reading.
    mpv.getProperty<number>("volume").then((v) => typeof v === "number" && setVolume(v)).catch(() => {});
    mpv.getProperty<boolean>("mute").then((v) => setMuted(v === true)).catch(() => {});
    mpv.getProperty<number>("speed").then((v) => typeof v === "number" && setSpeed(v)).catch(() => {});
    return () => offs.forEach((p) => p.then((off) => off()));
  }, []);

  // The volume is remembered between sessions.
  useEffect(() => {
    getSetting<number>("ui.volume").then((v) => {
      if (v != null) mpv.setProperty("volume", v);
    });
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setSetting("ui.volume", Math.round(volume)), 600);
    return () => window.clearTimeout(timer);
  }, [volume]);

  useProgress(item.fileId, paused, { time: timeRef, duration: durationRef, paused: pausedRef, session: sessionRef });

  // ----- Tracks -----

  const changePrefs = useCallback(
    (change: Partial<TrackPrefs>) => {
      prefsRef.current = { ...prefsRef.current, ...change };
      setPrefs(prefsRef.current);
      setSetting(`ui.tracks.${item.titleId}`, prefsRef.current);
    },
    [item.titleId],
  );

  const said = useSaidAgain(item.fileId, time, timeRef, tracks, prefs);
  const subs = useSubtitleFixes(
    item.fileId,
    useCallback((text: string) => setNotice({ text }), []),
  );
  const fileLoadedRef = useRef(subs.onLoaded);
  fileLoadedRef.current = subs.onLoaded;

  const chooseTrack = (type: "audio" | "sub", track: Track | null) => {
    mpv.setProperty(type === "audio" ? "aid" : "sid", track ? track.id : "no");
    const choice: TrackChoice | "off" = track ? { lang: track.lang, title: track.title } : "off";
    if (type === "sub") said.keep();
    changePrefs({ [type]: choice });
  };

  const chooseSpeed = (value: number) => {
    mpv.setProperty("speed", value);
    changePrefs({ speed: value === 1 ? undefined : value });
  };

  // "Clear voices" and "Night sound", made for the kind of sound that's playing.
  const channels = tracks.find((t) => t.type === "audio" && t.selected)?.["demux-channel-count"];
  useEffect(() => {
    if (!loading) applySound(prefs.voices ?? 0, prefs.night ?? 0, channels);
  }, [loading, prefs.voices, prefs.night, channels]);
  useEffect(
    () => () => {
      applySound(0, 0, undefined);
    },
    [],
  );

  // ----- Subtitle look (the same for everything) -----

  useEffect(() => {
    getSetting<SubStyle>("ui.subs").then((s) => s && setSubStyle({ ...DEFAULT_SUB_STYLE, ...s }));
  }, []);

  const changeSubStyle = (change: Partial<SubStyle>) => {
    const next = { ...subStyle, ...change };
    setSubStyle(next);
    setSetting("ui.subs", next);
  };

  // ----- Screenshots, clock -----

  const screenshot = useCallback(async () => {
    try {
      const dir = await invoke<string>("player_screenshot_dir");
      const code = itemCode(item);
      const stamp = formatTime(timeRef.current).replace(/:/g, ".");
      const name = [item.titleName, code, stamp].filter(Boolean).join(" ").replace(/[<>:"/\\|?*]+/g, "").trim();
      const path = `${dir}\\${name}.jpg`;
      await mpv.command("screenshot-to-file", path, "subtitles");
      setNotice({ text: "Screenshot saved", path });
    } catch (e) {
      setNotice({ text: `Screenshot failed: ${e}` });
    }
  }, [item]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // ----- Controls -----

  const setWindowFullscreen = useCallback(async (on: boolean) => {
    await getCurrentWindow().setFullscreen(on);
    setFullscreen(on);
  }, []);

  /** The mini player: the window becomes a small video on top of everything, in a corner. */
  const setMiniPlayer = useCallback(async (on: boolean) => {
    if (on === miniRef.current) return;
    let aspect: number | undefined;
    if (on) {
      const size = await Promise.all([mpv.getProperty<number>("dwidth"), mpv.getProperty<number>("dheight")]).catch(() => null);
      if (size && size[0] > 0 && size[1] > 0) aspect = size[0] / size[1];
    }
    miniRef.current = on;
    setMini(on);
    setMenu(null);
    await invoke("player_mini", { on, aspect }).catch(() => {});
    setFullscreen(await getCurrentWindow().isFullscreen());
  }, []);

  // Leaving the player some other way still brings the big window back.
  useEffect(
    () => () => {
      if (miniRef.current) invoke("player_mini", { on: false });
    },
    [],
  );

  /** Stops and goes back to the library. */
  const stop = useCallback(async (full = false) => {
    await mpv.command("stop").catch(() => {});
    await setMiniPlayer(false);
    if (!full && (await getCurrentWindow().isFullscreen())) await setWindowFullscreen(false);
    onBack();
  }, [onBack, setMiniPlayer, setWindowFullscreen]);

  /** Back to the library: it plays on in the corner (unless that's turned off, or it's over).
   *  `full`: the screen stays filled (from the sofa). */
  const back = useCallback(async (full = false) => {
    const keepPlaying = (await getSetting<boolean>(CORNER_SETTING)) !== false && !ended;
    if (!keepPlaying) return stop(full);
    setMenu(null);
    await setMiniPlayer(false);
    if (!full && (await getCurrentWindow().isFullscreen())) await setWindowFullscreen(false);
    onCorner(true);
  }, [ended, stop, onCorner, setMiniPlayer, setWindowFullscreen]);

  const togglePause = useCallback(() => {
    if (ended) mpv.command("seek", 0, "absolute");
    mpv.command("cycle", "pause").catch((e) => setError(String(e)));
  }, [ended]);

  const toggleFullscreen = useCallback(async () => {
    // From the mini player straight to fullscreen.
    const fromMini = miniRef.current;
    if (fromMini) await setMiniPlayer(false);
    await setWindowFullscreen(fromMini || !(await getCurrentWindow().isFullscreen()));
  }, [setMiniPlayer, setWindowFullscreen]);

  // (The library can fill the screen too, with a controller.)
  useEffect(() => {
    getCurrentWindow().isFullscreen().then(setFullscreen).catch(() => {});
  }, [corner]);

  const seekBy = (seconds: number) => mpv.command("seek", seconds, "relative");
  const changeVolume = (delta: number) => {
    const v = Math.max(0, Math.min(100, volume + delta));
    mpv.setProperty("volume", v);
    if (muted && delta > 0) mpv.setProperty("mute", false);
  };

  // ----- Near the end: the next episode, or nobody there any more -----

  const remaining = duration > 0 ? duration - time : Infinity;
  const nearEnd = ended || remaining < UP_NEXT_SECONDS;
  const sitting = useSitting(item, sessionRef, timeRef, nearEnd, ended);
  const { next, ahead, closed: upNextClosed, close: closeUpNext, countdown, seconds: autoplaySeconds } = useUpNext(
    item,
    ended,
    sitting.asking || sitting.offer != null,
    onNext,
  );
  const playNext = useCallback(() => {
    if (next) onNext(next);
  }, [next, onNext]);
  const skips = useSkips({ item, next, loading, duration, chapters, time, prefs, onPrefs: changePrefs });
  const { sleep, minutes: sleepMinutes, choose } = useSleepTimer(ended, (atEnd) => {
    if (atEnd) closeUpNext();
    setMenu(null);
    sitting.timerRanOut();
    setNotice({ text: copy.sleepDone });
  });

  const showControls = useCallback(() => {
    setAway(false);
    setControlsVisible(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_AFTER_MS);
  }, []);

  useEffect(() => {
    showControls();
  }, [item, showControls]);

  // Keyboard shortcuts (not in the corner: the keys are the library's then).
  useEffect(() => {
    if (corner) return;
    const onKey = async (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" && e.key !== "Escape") return;
      showControls();
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === " " || k === "k") togglePause();
      else if (k === "f") toggleFullscreen();
      else if (k === "p") setMiniPlayer(!miniRef.current);
      else if (k === "Escape") {
        if (menu) setMenu(null);
        else if (miniRef.current) setMiniPlayer(false);
        else if (await getCurrentWindow().isFullscreen()) setWindowFullscreen(false);
        else back();
      } else if (k === "ArrowLeft") seekBy(e.shiftKey ? -30 : -5);
      else if (k === "ArrowRight") seekBy(e.shiftKey ? 30 : 5);
      // One frame back / forward (pauses). Forward jumps to the next frame rather than playing it,
      // so no sound slips out and the play button doesn't flicker.
      else if (k === ",") mpv.command("frame-back-step");
      else if (k === ".") mpv.setProperty("pause", true).then(() => mpv.command("frame-step", 1, "seek"));
      else if (k === "j") seekBy(-10);
      else if (k === "l") seekBy(10);
      else if (k === "ArrowUp") changeVolume(5);
      else if (k === "ArrowDown") changeVolume(-5);
      else if (k === "m") mpv.command("cycle", "mute");
      else if (k === "n") playNext();
      else if (k === "s") screenshot();
      else if (k === "w") said.again();
      else if (k === "g") subs.move(-1);
      else if (k === "h") subs.move(1);
      else return;
      e.preventDefault();
    };
    const onMouse = (e: MouseEvent) => e.button === 3 && back();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  });
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  usePadPlayer({
    corner,
    visible: !away && (controlsVisible || paused || menu != null || ended),
    menuOpen: menu != null,
    pause: togglePause,
    seek: seekBy,
    volume: changeVolume,
    chapter: (by) => mpv.command("add", "chapter", by),
    said: said.again,
    back: () => void back(true),
    closeMenu: () => setMenu(null),
    openMenu: (id) => (id !== "cast" || cast.length > 0) && setMenu(id),
    showControls,
    fullscreen: () => void toggleFullscreen(),
  });
  useEffect(() => {
    const onOut = (e: MouseEvent) => e.relatedTarget == null && setAway(true);
    document.addEventListener("mouseout", onOut);
    return () => document.removeEventListener("mouseout", onOut);
  }, []);

  // ----- The corner box -----

  useEffect(() => {
    getSetting<number>(CORNER_WIDTH_SETTING).then((w) => typeof w === "number" && setCornerWidth(w));
  }, []);
  useEffect(() => {
    if (!corner) return;
    const onResize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [corner]);
  // The box takes the picture's shape.
  useEffect(() => {
    if (!corner || loading) return;
    Promise.all([mpv.getProperty<number>("dwidth"), mpv.getProperty<number>("dheight")])
      .then(([w, h]) => w > 0 && h > 0 && setAspect(Math.min(3, Math.max(1, w / h))))
      .catch(() => {});
  }, [corner, loading, item]);
  /** Laid out small: the mini player, or the corner box. */
  const small = mini || corner;
  const rect = corner ? cornerRect(cornerWidth, aspect, view.w, view.h) : null;
  const rectKey = rect ? `${rect.x},${rect.y},${rect.w},${rect.h}` : "";
  // mpv draws the picture into the box only; the library's hole shows it.
  useEffect(() => {
    const margins = rect
      ? { left: rect.x / view.w, top: rect.y / view.h, right: (view.w - rect.x - rect.w) / view.w, bottom: (view.h - rect.y - rect.h) / view.h }
      : { left: 0, top: 0, right: 0, bottom: 0 };
    for (const [side, value] of Object.entries(margins)) mpv.setProperty(`video-margin-ratio-${side}`, Math.max(0, value)).catch(() => {});
    onCornerRect(rect);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rectKey]);
  useEffect(
    () => () => {
      for (const side of ["left", "top", "right", "bottom"]) mpv.setProperty(`video-margin-ratio-${side}`, 0).catch(() => {});
      onCornerRect(null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Resized by dragging its top-left corner (it stays in the bottom right).
  const resizeRef = useRef<{ x: number; width: number } | null>(null);
  const onResizeDown = (e: React.PointerEvent) => {
    if (!rect) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = { x: e.clientX, width: rect.w };
  };
  const onResizeMove = (e: React.PointerEvent) => {
    const start = resizeRef.current;
    if (!start) return;
    setCornerWidth(cornerRect(start.width + (start.x - e.clientX), aspect, view.w, view.h).w);
  };
  const onResizeUp = () => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    setSetting(CORNER_WIDTH_SETTING, cornerWidth);
  };

  // ----- What's on screen -----

  const clock = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const endsAt = duration > 0 && !ended ? clock(new Date(now.getTime() + (remaining / (speed || 1)) * 1000)) : null;

  // The card comes with the ending, and stays for what follows it (a preview).
  const inEnding =
    (chapter >= 0 && chapter >= chapters.length - 3 && ENDING_CHAPTER.test(chapters[chapter]?.title ?? "")) ||
    (skips.found.credits != null && time >= skips.found.credits.from);
  const showOffer = sitting.offer != null && !corner;
  const showAsking = sitting.asking && !!next && !upNextClosed && !error && !showOffer;
  const showUpNext = !!next && !upNextClosed && !error && !showOffer && !showAsking && (nearEnd || inEnding);

  // The "resumed at" note disappears after a few seconds.
  useEffect(() => {
    if (resumedAt == null) return;
    const timer = window.setTimeout(() => setResumedAt(null), 7000);
    return () => window.clearTimeout(timer);
  }, [resumedAt]);

  // ----- Seek bar -----

  const fractionAt = (clientX: number) => {
    const rect = seekRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };
  const onSeekDown = (e: React.PointerEvent) => {
    if (!duration) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = fractionAt(e.clientX) * duration;
    setTime(t);
    mpv.command("seek", t.toFixed(2), "absolute+keyframes");
  };
  const onSeekMove = (e: React.PointerEvent) => {
    if (!duration) return;
    const f = fractionAt(e.clientX);
    const rect = seekRef.current!.getBoundingClientRect();
    setHover({ x: f * rect.width, time: f * duration });
    if (draggingRef.current) {
      setTime(f * duration);
      mpv.command("seek", (f * duration).toFixed(2), "absolute+keyframes");
    }
  };
  const onSeekUp = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    mpv.command("seek", (fractionAt(e.clientX) * duration).toFixed(2), "absolute");
  };
  // The picture above the time, kept inside the bar at its ends.
  const hoverPicture = hover ? pictures.at(hover.time) : null;
  const tipLeft = (() => {
    if (!hover || !hoverPicture || !seekRef.current) return hover?.x;
    const half = small ? 70 : 110;
    return Math.max(half, Math.min(seekRef.current.clientWidth - half, hover.x));
  })();
  const chapterAt = (t: number) => {
    let found: Chapter | undefined;
    for (const c of chapters) if (c.time <= t) found = c;
    return found?.title;
  };

  // ----- Rendering -----

  const visible = !away && (controlsVisible || paused || menu != null || ended);

  // Subtitles: size, position, and moving up while the controls are showing.
  useEffect(() => {
    mpv.setProperty("sub-scale", subStyle.scale).catch(() => {});
    mpv.setProperty("sub-pos", subStyle.lift && visible ? subStyle.pos - SUB_LIFT : subStyle.pos).catch(() => {});
  }, [subStyle, visible]);
  const code = itemCode(item);
  const nextName = next && (coveredItem(veil, next).names ? itemCode(next) || "the next one" : itemName(next));
  const played = duration ? (time / duration) * 100 : 0;

  // A single click pauses; a double click goes fullscreen, or from the mini player back to the
  // big one (so the click waits a moment).
  const onStageClick = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget) return;
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    if (menu) return setMenu(null);
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(togglePause, 220);
  };
  const onStageDoubleClick = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget) return;
    window.clearTimeout(clickTimer.current);
    if (corner) onCorner(false);
    else if (miniRef.current) setMiniPlayer(false);
    else toggleFullscreen();
  };

  // The mini player moves by dragging the picture.
  const onStagePointerDown = (e: React.PointerEvent) => {
    draggedRef.current = false;
    pressRef.current = mini && e.button === 0 && e.target === e.currentTarget ? { x: e.screenX, y: e.screenY } : null;
  };
  const onStagePointerMove = (e: React.PointerEvent) => {
    const press = pressRef.current;
    if (!press || !(e.buttons & 1)) return;
    if (Math.abs(e.screenX - press.x) + Math.abs(e.screenY - press.y) < DRAG_THRESHOLD) return;
    pressRef.current = null;
    draggedRef.current = true;
    getCurrentWindow().startDragging();
  };

  return (
    <div
      className={`player ${visible ? "" : "player--hidden"} ${away ? "player--away" : ""}${small ? "player--mini" : ""} ${corner ? "player--corner" : ""} ${paused && !ended && !loading ? "player--paused" : ""}`}
      style={rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : undefined}
      onMouseMove={showControls}
      onMouseLeave={() => small && setControlsVisible(false)}
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onClick={onStageClick}
      onDoubleClick={onStageDoubleClick}
      onWheel={(e) => e.target === e.currentTarget && changeVolume(e.deltaY < 0 ? 5 : -5)}
    >
      {loading && !error && <div className="player__spinner" />}
      {error && <div className="player__error">{error}</div>}

      {corner && (
        <span
          className="player__resize"
          title="Drag to resize"
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeUp}
          onClick={(e) => e.stopPropagation()}
        />
      )}
      {small ? (
        <>
          <div className="player__top">
            {/* In the corner the top-left corner is for resizing, so "big" goes beside the cross. */}
            {corner ? (
              <>
                <span className="player__spacer" />
                <button className="player__btn" onClick={() => onCorner(false)} title="Back to the big player">
                  <LeaveMiniIcon />
                </button>
              </>
            ) : (
              <>
                <button className="player__btn" onClick={() => setMiniPlayer(false)} title="Back to the big player (Esc)">
                  <LeaveMiniIcon />
                </button>
                <span className="player__spacer" />
              </>
            )}
            <button className="player__btn" onClick={() => stop()} title={corner ? "Stop" : "Stop and go back to the library"}>
              <CloseIcon />
            </button>
          </div>
          {/* Makes way for the next-episode card, which doesn't fit beside it. */}
          {!showUpNext && (
            <div className="player__center">
              <button className="player__btn" onClick={() => seekBy(-10)} title="Back 10 seconds (J)">
                <Skip10Icon />
              </button>
              <button className="player__btn player__btn--main" onClick={togglePause} title="Play / pause (Space)">
                {paused || ended ? <PlayIcon /> : <PauseIcon />}
              </button>
              <button className="player__btn" onClick={() => seekBy(10)} title="Forward 10 seconds (L)">
                <Skip10Icon forward />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="player__top">
          <button className="player__btn" onClick={() => back()} title="Back (Esc)">
            <BackIcon />
          </button>
          <div className="player__heading">
            <div className="player__show">
              {item.role === "movie" ? "" : item.titleName}
              {item.shuffle && <span className="player__shuffled"> · Shuffled</span>}
            </div>
            <div className="player__title">
              {code && <span className="player__code">{code}</span>}
              <Veiled on={coveredItem(veil, item).names}>{itemName(item)}</Veiled>
            </div>
          </div>
          <span className="player__spacer" />
          <div className="player__clock">
            <span className="player__clock-now">{clock(now)}</span>
            {endsAt && <span className="player__clock-end">Ends at {endsAt}</span>}
          </div>
        </div>
      )}

      {notice && (
        <div className="player__notice">
          {notice.text}
          {notice.path && (
            <button className="player__toast-btn" onClick={() => reveal(notice.path!)}>
              Show
            </button>
          )}
        </div>
      )}

      {said.showing && !notice && !small && (
        <div className="player__notice player__notice--said">
          <SaidIcon />
          {said.showing === "none" ? "No subtitles in this one, so just a step back" : "What did they say?"}
        </div>
      )}
      {subs.dropping && !small && (
        <div className={`player__drop ${subs.dropping === "no" ? "is-no" : ""}`}>
          <span className="player__drop-text">
            <SubtitlesIcon />
            {subs.dropping === "yes" ? copy.dropSubtitles : "Only subtitle files can go here"}
          </span>
        </div>
      )}

      {skips.kind && !showUpNext && !showOffer && !showAsking && (
        <button className="player__skip" onClick={skips.skip}>
          <PadSign b="more" />
          {skips.kind === "intro" ? "Skip intro" : "Skip credits"}
          <NextIcon />
        </button>
      )}

      {skips.note && !small && (
        <div className="player__toast">
          {skips.note === "skipped" ? copy.openingSkipped : copy.openingOffer}
          {skips.note === "skipped" ? (
            <button className="player__toast-btn" onClick={skips.watchIt}>
              Watch it
            </button>
          ) : (
            <>
              <button className="player__toast-btn" onClick={() => skips.always(true)}>
                Always
              </button>
              <button className="player__toast-btn" onClick={skips.closeNote}>
                No thanks
              </button>
            </>
          )}
        </div>
      )}

      {resumedAt != null && !small && !skips.note && (
        <div className="player__toast">
          Picked up where you left off ({formatTime(resumedAt)})
          <button
            className="player__toast-btn"
            onClick={() => {
              mpv.command("seek", 0, "absolute");
              setResumedAt(null);
            }}
          >
            Start over
          </button>
        </div>
      )}

      {showOffer && sitting.offer && (
        <AskCard title={copy.lastAwake(`${sitting.offer.where}, at ${formatTime(sitting.offer.time)}`)} text="Going back makes what played since unwatched again.">
          <button className="upnext__filler-btn is-main" onClick={() => sitting.goBack().then((i) => i && onNext(i))}>
            <PadSign b="more" /> Go back there
          </button>
          <button className="upnext__filler-btn" onClick={sitting.sawIt}>
            I was awake
          </button>
        </AskCard>
      )}
      {showAsking && <AskCard title={copy.stillThere} text={copy.stillThereHow(sitting.episodes)} />}
      {showUpNext && next && (
        <UpNextCard
          next={next}
          countdown={countdown}
          autoplaySeconds={autoplaySeconds}
          ahead={ahead}
          onPlay={playNext}
          onSkip={() => ahead && onNext(ahead.then)}
          onAlwaysSkip={() => {
            if (!ahead) return;
            void filler.choose(item.titleId, "skip");
            onNext(ahead.then);
          }}
          onSkipCredits={skips.kind === "credits" ? skips.skip : undefined}
          onClose={closeUpNext}
        />
      )}

      <div className="player__controls">
        <div
          className="player__seek"
          ref={seekRef}
          onPointerDown={onSeekDown}
          onPointerMove={onSeekMove}
          onPointerUp={onSeekUp}
          onPointerLeave={() => setHover(null)}
        >
          <div className="player__rail">
            {hover && <div className="player__hover" style={{ width: hover.x }} />}
            <div className="player__played" style={{ width: `${played}%` }} />
          </div>
          {duration > 0 &&
            chapters.slice(1).map((c, i) => <span key={i} className="player__tick" style={{ left: `${(c.time / duration) * 100}%` }} />)}
          <div className="player__knob" style={{ left: `${played}%` }} />
          {hover && (
            <div className="player__tip" style={{ left: tipLeft }}>
              {hoverPicture && <img className="player__tip-picture" src={hoverPicture} alt="" />}
              {chapterAt(hover.time) && <span className="player__tip-chapter">{chapterAt(hover.time)}</span>}
              {formatTime(hover.time)}
            </div>
          )}
        </div>

        {small ? (
          <div className="player__bar">
            <span className="player__time">
              {formatTime(time)} <span className="player__time-sep">/</span> {formatTime(duration)}
            </span>
            <span className="player__spacer" />
            {next && (
              <button className="player__btn" onClick={playNext} title={`Next episode: ${nextName}${corner ? "" : " (N)"}`}>
                <NextIcon />
              </button>
            )}
            {corner ? (
              <VolumeControl volume={volume} muted={muted} />
            ) : (
              <button className="player__btn" onClick={() => mpv.command("cycle", "mute")} title="Mute (M)">
                {muted || volume === 0 ? <MuteIcon /> : volume < 50 ? <VolumeLowIcon /> : <VolumeIcon />}
              </button>
            )}
          </div>
        ) : (
          <div className="player__bar">
            <button className="player__btn player__btn--main" onClick={togglePause} title="Play / pause (Space)">
              {paused || ended ? <PlayIcon /> : <PauseIcon />}
            </button>
            <button className="player__btn" onClick={() => seekBy(-10)} title="Back 10 seconds (J)">
              <Skip10Icon />
            </button>
            <button className="player__btn" onClick={() => seekBy(10)} title="Forward 10 seconds (L)">
              <Skip10Icon forward />
            </button>
            {next && (
              <button className="player__btn" onClick={playNext} title={`Next episode: ${nextName} (N)`}>
                <NextIcon />
              </button>
            )}
            <VolumeControl volume={volume} muted={muted} keys />
            <button className="player__time" onClick={() => setShowRemaining((v) => !v)} title="Show time left / total length">
              {formatTime(time)} <span className="player__time-sep">/</span>{" "}
              {showRemaining && duration > 0 ? `-${formatTime(duration - time)}` : formatTime(duration)}
            </button>
            <span className="player__spacer" />
            <button className={`player__btn ${said.showing ? "is-on" : ""}`} onClick={said.again} title="What did they say? Back a few seconds, with subtitles (W)">
              <SaidIcon />
            </button>
            {(chapters.length > 1 || skips.found.intro) && (
              <MenuButton menu={menu} id="chapters" onMenu={setMenu} title={chapters.length > 1 ? "Chapters" : "Opening"}>
                <ChaptersIcon />
              </MenuButton>
            )}
            {cast.length > 0 && (
              <MenuButton menu={menu} id="cast" onMenu={setMenu} title={from?.isMovie ? "In this film" : "In this show"}>
                <PeopleIcon />
              </MenuButton>
            )}
            <MenuButton menu={menu} id="tracks" onMenu={setMenu} title="Audio & subtitles">
              <SubtitlesIcon />
            </MenuButton>
            <button className="player__btn" onClick={screenshot} title="Screenshot (S)">
              <CameraIcon />
            </button>
            <MenuButton
              menu={menu}
              id="sleep"
              onMenu={setMenu}
              title={sleep == null ? "Sleep timer" : sleep.at === "episode" ? "Sleep timer: at the end of this episode" : `Sleep timer: ${sleepMinutes} min left`}
              on={sleep != null}
            >
              {sleepMinutes != null ? <span className="player__speed">{sleepMinutes}′</span> : <MoonIcon />}
            </MenuButton>
            <MenuButton menu={menu} id="speed" onMenu={setMenu} title="Playback speed">
              {speed === 1 ? <SpeedIcon /> : <span className="player__speed">{speed}×</span>}
            </MenuButton>
            <button className="player__btn" onClick={() => setMiniPlayer(true)} title="Mini player (P)">
              <MiniPlayerIcon />
            </button>
            <button className="player__btn" onClick={toggleFullscreen} title="Fullscreen (F)">
              {fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
            </button>
          </div>
        )}

        {menu === "tracks" && (
          <TracksMenu
            tracks={tracks}
            subStyle={subStyle}
            prefs={prefs}
            delay={subs.delay}
            onTrack={chooseTrack}
            onSubStyle={changeSubStyle}
            onSound={changePrefs}
            onDelay={subs.move}
          />
        )}
        {menu === "cast" && from && <CastMenu cast={cast} title={from} voices={from.kind === "anime"} />}
        {menu === "chapters" && (
          <ChaptersMenu
            chapters={chapters}
            chapter={chapter}
            opening={skips.found.intro}
            always={prefs.openings === "always"}
            onAlways={skips.always}
          />
        )}
        {menu === "sleep" && <SleepMenu sleep={sleep} minutesLeft={sleepMinutes} onSleep={(choice) => {
              choose(choice);
              setMenu(null);
            }}
          />}
        {menu === "speed" && <SpeedMenu speed={speed} onSpeed={chooseSpeed} />}
      </div>
    </div>
  );
}
