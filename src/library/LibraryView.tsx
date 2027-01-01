// The library: navigation, home screen, cover grids, show pages and settings.
// How it looks is entirely up to the theme (src/theme); this file only lays out the pieces.
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  library,
  metadata,
  img,
  sortName,
  KIND_LABELS,
  tabOf,
  watch,
  type ContinueItem,
  type FinishedSeason,
  type Library,
  type LibraryKind,
  type MetadataStatus,
  type TitleDetail,
  type TitleSummary,
} from "./api";
import AwakeNote from "./AwakeNote";
import Browse from "./Browse";
import UpdateNote from "../ui/UpdateNote";
import { RateHost, RatingNotes } from "../rating/Rating";
import { ShuffleContext } from "./shuffle";
import { movedText, SecondPlaceNote } from "./SafetyCopies";
import { PersonPage } from "./People";
import { upNext } from "./api";
import TitlePage from "./TitlePage";
import Settings, { type SettingsSection } from "./Settings";
import Typed from "../ui/Typed";
import { CloseIcon, RefreshIcon, SearchIcon, SettingsIcon } from "../ui/icons";
import { ContextMenuProvider } from "../ui/ContextMenu";
import { useThemeInfo } from "../theme/theme";
import { useThemeOptions } from "../theme/options";
import { useCopy } from "../theme/copy";
import { playSound } from "../theme/sound";
import { COVER, canTransition, ready, transition } from "../ui/transition";
import { notNowTv, openTv } from "../tv/engine";
import { showing } from "../tv/rules";
import { useTv } from "../tv/useTv";
import { arrowMove, choose, usingKeyboard } from "../ui/keyboardNav";

export type Tab = "home" | LibraryKind | "stats";

const KINDS: LibraryKind[] = ["anime", "shows", "movies"];

/** `active` is false while the player is showing on top. */
export default function LibraryView({
  active,
  onPlay,
  onShuffle,
}: {
  active: boolean;
  onPlay: (fileId: number) => void;
  /** Plays a show's episodes in a random order. */
  onShuffle: (titleId: number) => void;
}) {
  const [libraries, setLibraries] = useState<Library[] | null>(null);
  const [titles, setTitles] = useState<TitleSummary[] | null>(null);
  const [continueList, setContinueList] = useState<ContinueItem[]>([]);
  const [scanning, setScanning] = useState<string | null>(null);
  const [fetching, setFetching] = useState<MetadataStatus | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [openTitle, setOpenTitle] = useState<number | null>(null);
  /** The show page's details, loaded before it opens so its first picture is complete. */
  const [openDetail, setOpenDetail] = useState<TitleDetail | null>(null);
  /** Someone's page is open, and the ones before it; `from`: the show whose cast they were picked in. */
  const [people, setPeople] = useState<{ name: string; from: number | null }[]>([]);
  const someone = people.length > 0 ? people[people.length - 1] : null;
  /** The cover it was opened from, to glide back to. */
  const openedFrom = useRef<HTMLElement | null>(null);
  const [settings, setSettings] = useState<SettingsSection | null>(null);
  /** Whether a TMDB key is saved (checked again whenever Settings closes). */
  const [hasKey, setHasKey] = useState(true);
  useEffect(() => {
    if (!settings) metadata.tmdbKey().then((k) => setHasKey(!!k)).catch(() => {});
  }, [settings]);
  /** Settings built once, unseen, a little after startup (and after the theme changes) while nothing
   *  else is going on: the first time it opened, all it shows was made then (its pictures, the
   *  letters of its fonts), and it stuttered; once made, it opens smoothly. */
  const [warmup, setWarmup] = useState(false);
  const themeId = useThemeInfo()?.id;
  const warmedOnce = useRef(false);
  useEffect(() => {
    let idle = 0;
    const timer = window.setTimeout(
      () => (idle = requestIdleCallback(() => setWarmup(true), { timeout: 10000 })),
      warmedOnce.current ? 3000 : 8000,
    );
    warmedOnce.current = true;
    return () => {
      window.clearTimeout(timer);
      cancelIdleCallback(idle);
    };
  }, [themeId]);
  useEffect(() => {
    if (!warmup) return;
    // Up (unseen) for a few frames, so it's laid out and drawn once.
    let f = requestAnimationFrame(() => (f = requestAnimationFrame(() => (f = requestAnimationFrame(() => setWarmup(false))))));
    return () => cancelAnimationFrame(f);
  }, [warmup]);
  const [error, setError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const copy = useCopy();
  const Decor = useThemeInfo()?.extras?.Decor;
  const brandClick = useThemeInfo()?.extras?.brandClick;
  const themeOptions = useThemeOptions();
  /** A message from the theme in a text box at the bottom (e.g. clicking the app's name). */
  const [said, setSaid] = useState<{ text: string; n: number; save?: boolean } | null>(null);
  const brandClicks = useRef(0);
  /** A season finished while watching: celebrated once the library is back on screen. */
  const [finished, setFinished] = useState<FinishedSeason | null>(null);

  useEffect(() => {
    const off = library.onFinished((f) => setFinished((prev) => (prev?.showDone && prev.titleId === f.titleId ? prev : f)));
    return () => void off.then((f) => f());
  }, []);

  useEffect(() => {
    if (!active || !finished) return;
    // A moment after the library appears (and after the player has let the sounds back on).
    const timer = window.setTimeout(() => {
      const text = finished.showDone ? copy.showDone(finished.titleName) : copy.seasonDone(finished.titleName, finished.season);
      setSaid({ text, n: Date.now(), save: true });
      playSound("save");
      setFinished(null);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [active, finished, copy]);

  // Shows found again on another drive or in another folder.
  useEffect(() => {
    const off = library.onMoved((moved) => setSaid({ text: movedText(moved), n: Date.now(), save: true }));
    return () => void off.then((f) => f());
  }, []);

  // A theme can say something too (Snowdin's string of lights).
  useEffect(() => {
    const onSay = (e: Event) => setSaid({ text: String((e as CustomEvent).detail), n: Date.now() });
    window.addEventListener("da:say", onSay);
    return () => window.removeEventListener("da:say", onSay);
  }, []);

  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), said.save ? 8000 : 6000);
    return () => window.clearTimeout(timer);
  }, [said]);

  const refresh = useCallback(() => {
    library.list().then(setLibraries).catch((e) => setError(String(e)));
    library.titles().then(setTitles).catch((e) => setError(String(e)));
    watch.continueList().then(setContinueList).catch(() => {});
  }, []);

  // Back from the player: progress and "continue watching" have changed.
  useEffect(() => {
    if (active) refresh();
  }, [active, refresh]);

  useEffect(() => {
    library.scanning().then((running) => running && setScanning(""));
    metadata.status().then(setFetching);
    const offs = [
      library.onChanged(refresh),
      library.onScan((s) => {
        setScanning(s.running ? (s.library ?? "") : null);
        if (!s.running) refresh();
      }),
      metadata.onStatus(setFetching),
    ];
    return () => offs.forEach((p) => p.then((off) => off()));
  }, [refresh]);

  // A show page opens out of the cover that was clicked (if any), and goes back into it.
  const open = useCallback((id: number, from?: HTMLElement | null) => {
    notNowTv();
    library
      .title(id)
      .catch(() => null)
      .then(async (detail) => {
        await ready(img(detail?.meta?.cover));
        openedFrom.current = from ?? null;
        const byKeyboard = usingKeyboard();
        await transition(
          () => {
            setOpenDetail(detail);
            setOpenTitle(id);
          },
          from ? { name: COVER, from, to: () => document.querySelector<HTMLElement>(".tp__cover") } : undefined,
        );
        // Opened with Enter: on to its Play button, so another Enter plays.
        if (byKeyboard) choose(document.querySelector<HTMLElement>(".tp .tp__actions .btn"));
      });
  }, []);

  const close = useCallback(() => {
    const card = openedFrom.current;
    const rect = card?.isConnected ? card.getBoundingClientRect() : null;
    const visible = rect != null && rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
    // Browsing with the keyboard carries on from the cover the page was opened from.
    const byKeyboard = usingKeyboard();
    transition(() => setOpenTitle(null), {
      name: COVER,
      from: document.querySelector<HTMLElement>(".tp__cover"),
      to: visible ? () => card : undefined,
    }).then(() => {
      if (byKeyboard && card?.isConnected) choose(card.closest<HTMLElement>(".card"));
    });
  }, []);

  const openPerson = useCallback(
    (name: string) => {
      setPeople((list) => [...list.slice(-19), { name, from: openTitle }]);
      transition(() => setOpenTitle(null));
      setQuery("");
    },
    [openTitle],
  );

  /** Back to where they were picked: the show's page, or the search. */
  const closePerson = useCallback(() => {
    setPeople((list) => list.slice(0, -1));
    if (someone?.from != null) open(someone.from);
  }, [someone, open]);

  /** Plays a show from where it was left, like its own Play button. */
  const playTitle = useCallback(
    (id: number) =>
      library.title(id).then((detail) => {
        const up = detail && upNext(detail);
        if (up) onPlay(up.file.id);
        else open(id);
      }),
    [onPlay, open],
  );

  // Esc or the mouse's back button leaves a show page (unless a dialog is open; Esc closes that first).
  useEffect(() => {
    if (!active || (openTitle == null && !someone) || settings) return;
    const back = () => !document.querySelector(".modal") && (openTitle != null ? close() : closePerson());
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && back();
    const onMouse = (e: MouseEvent) => e.button === 3 && back();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, [active, openTitle, someone, settings, close, closePerson]);

  // Coming back to the app (after a download, say) looks for new files.
  useEffect(() => {
    const onFocus = () => library.focused().catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  // The arrow keys move between covers, buttons and episodes; Enter opens or plays.
  useEffect(() => {
    if (!active || settings) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select") || document.querySelector(".modal, .ctx-menu")) return;
      if (arrowMove(e)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, settings]);

  // Typing anywhere starts a search.
  useEffect(() => {
    if (!active || settings) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1 || e.key === " ") return;
      if (target.closest("input, textarea, select") || document.querySelector(".modal, .ctx-menu")) return;
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, settings]);

  const search = (text: string) => {
    setQuery(text);
    if (text.trim()) {
      setOpenTitle(null);
      setPeople([]);
    }
  };

  const sorted = useMemo(
    () => (titles ?? []).slice().sort((a, b) => sortName(a.name).localeCompare(sortName(b.name))),
    [titles],
  );
  const { tv, open: atTv } = useTv();
  const hasTv = showing(tv?.channels ?? []).length > 0;
  const kinds = KINDS.filter((k) => sorted.some((t) => tabOf(t) === k));

  const status =
    scanning != null
      ? copy.scanning(scanning)
      : fetching?.running
        ? `Getting info from ${fetching.source ?? "online"} · ${fetching.done + 1} of ${fetching.total}`
        : null;

  // (The new page is made a bit at a time, between frames, rather than all at once on the click.)
  const goTo = (next: Tab) => {
    notNowTv();
    startTransition(() => {
      setOpenTitle(null);
      setPeople([]);
      setQuery("");
      setTab(next);
    });
  };

  return (
    <ContextMenuProvider>
    <ShuffleContext.Provider value={onShuffle}>
    <div className={`app ${scrolled ? "app--scrolled" : ""} ${openTitle != null || someone ? "app--title" : ""}`}>
      {Decor && <Decor active={active} options={themeOptions} />}
      <nav className="nav">
        <button
          className="nav__brand"
          onClick={() => {
            // A theme that answers clicks on the name (Snowdin's sign) keeps you where you are;
            // otherwise the name is a way back Home.
            const stay = brandClick != null;
            const atHome = stay || (tab === "home" && openTitle == null && !someone && !query.trim());
            const line = brandClick?.({ sound: playSound });
            if (line) setSaid({ text: line, n: Date.now() });
            else if (atHome && copy.brandLines.length > 0) {
              const n = brandClicks.current++;
              setSaid({ text: copy.brandLines[n % copy.brandLines.length], n });
            }
            if (!stay) goTo("home");
          }}
        >
          <span className="nav__logo" aria-hidden="true" />
          <span className="nav__name">Da Librarby</span>
          <span className="nav__decor" aria-hidden="true" />
        </button>
        <div className="nav__tabs">
          {(["home", ...kinds, ...(hasTv ? ["tv"] : []), "stats"] as (Tab | "tv")[]).map((t) => (
            <button
              key={t}
              className={`nav__tab ${(t === "tv" ? atTv : !atTv && tab === t && openTitle == null && !someone && !query.trim()) ? "is-active" : ""}`}
              // (The TV goes over the page that's there, which is there again afterwards.)
              onClick={(e) => (t === "tv" ? void openTv(e.currentTarget) : goTo(t))}
            >
              {t === "home" ? "Home" : t === "tv" ? "TV" : t === "stats" ? copy.statsTab : KIND_LABELS[t]}
            </button>
          ))}
        </div>
        <div className="nav__end">
          <label className={`nav__search ${query ? "has-text" : ""}`}>
            <SearchIcon />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
              placeholder={copy.searchPlaceholder}
              spellCheck={false}
              aria-label="Search the library"
            />
            {query && (
              <button className="nav__search-clear" onClick={() => setQuery("")} title="Clear search" data-sfx="back">
                <CloseIcon />
              </button>
            )}
          </label>
          {status && (
            <span className="nav__status" title={fetching?.running ? (fetching.current ?? status) : status}>
              <span className="nav__pulse" />
              <span className="nav__status-text">{status}</span>
            </span>
          )}
          <button className="icon-btn" title="Look for new files" onClick={() => library.rescan()}>
            <RefreshIcon />
          </button>
          {/* (Settings is made a bit at a time, between frames, rather than all at once on the click.) */}
          <button className="icon-btn" title="Settings" onClick={() => startTransition(() => setSettings("appearance"))}>
            <SettingsIcon />
          </button>
        </div>
      </nav>

      <Browse
        tab={tab}
        titles={sorted}
        offline={(libraries ?? []).filter((l) => !l.online)}
        query={query.trim()}
        continueList={continueList}
        loaded={titles != null && libraries != null}
        hasLibraries={(libraries?.length ?? 0) > 0}
        active={openTitle == null && !someone}
        onTab={goTo}
        onOpen={open}
        onPlay={onPlay}
        onPerson={openPerson}
        onScrolled={setScrolled}
        onAddFolder={() => setSettings("library")}
        onSetupKey={hasKey ? undefined : () => setSettings("online")}
      />
      {someone && (
        <PersonPage
          key={`${people.length}-${someone.name}`}
          name={someone.name}
          titles={sorted}
          covered={openTitle != null}
          onBack={closePerson}
          onOpen={open}
          onPlay={playTitle}
          onScrolled={setScrolled}
        />
      )}
      {openTitle != null && (
        <TitlePage
          key={openTitle}
          id={openTitle}
          initial={openDetail?.id === openTitle ? openDetail : null}
          still={canTransition()}
          onBack={close}
          onPlay={onPlay}
          onOpen={open}
          onPerson={openPerson}
          onScrolled={setScrolled}
        />
      )}

      <UpdateNote />
      {/* "How was it?" for things just finished, on the home screen (or, once, about a second copy);
          before that, "you were last awake around...". */}
      {active && tab === "home" && openTitle == null && !someone && !query.trim() && !settings && (
        <AwakeNote onPlay={onPlay} otherwise={<RatingNotes otherwise={<SecondPlaceNote />} />} />
      )}
      <RateHost />
      {settings && (
        <Settings
          section={settings}
          onSection={setSettings}
          libraries={libraries ?? []}
          titles={sorted}
          onLibraries={setLibraries}
          onError={setError}
          onClose={() => setSettings(null)}
        />
      )}
      {warmup && !settings && (
        <div className="settings-warmup" aria-hidden inert>
          <Settings
            section="appearance"
            onSection={() => {}}
            libraries={libraries ?? []}
            titles={sorted}
            onLibraries={() => {}}
            onError={() => {}}
            onClose={() => {}}
          />
        </div>
      )}
      {said && (
        <button key={said.n} className={`say ${said.save ? "say--save" : ""}`} onClick={() => setSaid(null)} data-sfx="none">
          <Typed as="span" className="say__text" text={said.text} />
        </button>
      )}
      {error && (
        <button className="toast" onClick={() => setError(null)} title="Dismiss">
          {error}
        </button>
      )}
    </div>
    </ShuffleContext.Provider>
    </ContextMenuProvider>
  );
}
