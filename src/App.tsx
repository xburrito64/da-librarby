import { useCallback, useEffect, useRef, useState } from "react";
import LibraryView from "./library/LibraryView";
import PlayerView from "./player/PlayerView";
import PadScreen from "./controller/PadScreen";
import { mpv } from "./player/mpv";
import { cornerHole, type CornerRect } from "./player/corner";
import { library, watch, type PlayItem } from "./library/api";
import { shuffledEpisodes } from "./library/shuffle";
import { playSound, setSoundsMuted } from "./theme/sound";
import { holdMusic, setMusicLevel } from "./theme/music";
import { useTheme } from "./theme/theme";
import { findTheme } from "./theme/themes";
import { useThemeOptions } from "./theme/options";
import { loadOwnFiles } from "./theme/ownFiles";
import TvScreen from "./tv/TvScreen";
import { useTv } from "./tv/useTv";

const OBSERVED = [
  "pause",
  "time-pos",
  "duration",
  "track-list",
  "chapter-list",
  "chapter",
  "volume",
  "mute",
  "speed",
  "eof-reached",
];

export default function App() {
  const [playing, setPlaying] = useState<PlayItem | null>(null);
  /** Playing on in the corner while the library shows, and where its box is. */
  const [corner, setCorner] = useState(false);
  const [cornerRect, setCornerRect] = useState<CornerRect | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The theme's play intro, running: where it starts and what plays once the screen is covered. */
  const [intro, setIntro] = useState<{ x: number; y: number; item: PlayItem } | null>(null);
  /** Where the last click was, so the intro can start there. */
  const lastPointer = useRef({ x: 0, y: 0, at: 0 });
  /** When a key was last pressed (a start from the keyboard begins at the chosen element). */
  const lastKey = useRef(0);

  // The current theme's own-files folder (a font and sounds the owner added), if it has one.
  const theme = useTheme();
  useEffect(() => {
    loadOwnFiles(theme);
  }, [theme]);

  // Lets the theme act on its options (e.g. recolour its artwork).
  const options = useThemeOptions();
  const optionsKey = JSON.stringify(options);
  useEffect(() => {
    findTheme(theme)?.extras?.apply?.(JSON.parse(optionsKey));
    setMusicLevel(JSON.parse(optionsKey).music);
  }, [theme, optionsKey]);

  /** Da Librarby TV over the whole window. */
  const { big: tvBig, covers: tvCovers } = useTv();

  // A theme's interface sounds stay quiet over a video.
  const watching = playing != null || tvBig;
  useEffect(() => {
    setSoundsMuted(watching);
    holdMusic("video", watching);
  }, [watching]);

  // Start mpv right away so playback begins instantly when something is picked.
  useEffect(() => {
    mpv.init(OBSERVED).catch((e) => setError(`Player failed to start: ${e}`));
  }, []);

  useEffect(() => {
    const onDown = (e: PointerEvent) => (lastPointer.current = { x: e.clientX, y: e.clientY, at: performance.now() });
    const onKey = () => (lastKey.current = performance.now());
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);

  const Intro = findTheme(theme)?.extras?.PlayIntro;
  const useIntro = Intro != null && options.intro !== false && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const useIntroRef = useRef(useIntro);
  useIntroRef.current = useIntro;

  /** Plays `item` big (from the corner too). */
  const show = useCallback((item: PlayItem | null) => {
    setCorner(false);
    setPlaying(item);
  }, []);

  /** The TV takes over from the video in the corner. */
  const closeCorner = useCallback(async () => {
    await mpv.command("stop").catch(() => {});
    show(null);
  }, [show]);

  /** Plays `item`, after the theme's intro if it has one. */
  const start = useCallback((item: PlayItem) => {
    if (!useIntroRef.current) return show(item);
    // From the click that started it, or the element chosen with the keyboard, else the middle.
    const p = lastPointer.current;
    let at = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (lastKey.current > p.at && document.activeElement && document.activeElement !== document.body) {
      const r = document.activeElement.getBoundingClientRect();
      at = { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 };
    } else if (performance.now() - p.at < 2000) at = { x: p.x, y: p.y };
    setIntro({ ...at, item });
  }, [show]);

  const play = useCallback(
    (fileId: number) => {
      watch
        .item(fileId)
        .then((item) => item && start(item))
        .catch((e) => setError(String(e)));
    },
    [start],
  );

  // For looking at the player in the dev copy (scripts/shot.mjs).
  useEffect(() => {
    const dev = (window as { __da?: Record<string, unknown> }).__da;
    if (!dev) return;
    dev.watch = watch;
    dev.play = (fileId: number, extra?: Partial<PlayItem>) => watch.item(fileId).then((item) => item && show({ ...item, ...extra }));
  }, [show]);

  /** Plays a show's episodes in a random order. */
  const shuffle = useCallback(
    (titleId: number) => {
      library
        .title(titleId)
        .then(async (title) => {
          const ids = title ? shuffledEpisodes(title) : [];
          if (ids.length === 0) return;
          const item = await watch.item(ids[0]);
          if (item) start({ ...item, shuffle: ids.slice(1) });
        })
        .catch((e) => setError(String(e)));
    },
    [start],
  );

  return (
    <>
      {/* Stays mounted while playing so the library keeps its place. With something playing in
          the corner it shows, with a hole there to see the video through. (Hidden, not taken out
          of the page: taken out, all of it had to be styled and laid out again for the corner.) */}
      <div
        style={{
          contentVisibility: (playing && !corner) || tvCovers ? "hidden" : undefined,
          clipPath: corner && cornerRect ? cornerHole(cornerRect, window.innerWidth, window.innerHeight) : undefined,
        }}
      >
        <LibraryView active={(!playing || corner) && !tvBig} onPlay={play} onShuffle={shuffle} />
      </div>
      {playing && (
        <PlayerView
          item={playing}
          onNext={setPlaying}
          onBack={() => show(null)}
          corner={corner}
          onCorner={setCorner}
          onCornerRect={setCornerRect}
        />
      )}
      {intro && Intro && (
        <Intro
          key={intro.item.fileId}
          x={intro.x}
          y={intro.y}
          sound={playSound}
          onCovered={() => show(intro.item)}
          onDone={() => setIntro(null)}
        />
      )}
      <TvScreen busy={playing != null} onClear={closeCorner} onPlay={show} />
      <PadScreen />
      {error && (
        <button className="toast" onClick={() => setError(null)}>
          {error}
        </button>
      )}
    </>
  );
}
