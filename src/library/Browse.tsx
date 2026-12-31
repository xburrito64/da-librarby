// Home screen (spotlight, continue watching, one row per kind) and the full cover grid of each kind.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  library,
  img,
  describe,
  itemCode,
  itemName,
  upNext,
  watch,
  reveal,
  revealTitle,
  KIND_LABELS,
  tabOf,
  type ContinueItem,
  type FoundFile,
  type Library,
  type LibraryKind,
  type Role,
  type SearchResults,
  type TitleSummary,
} from "./api";
import { useContextMenu, type MenuEntry } from "../ui/ContextMenu";
import { getSetting, setSetting } from "../ui/settings";
import type { Tab } from "./LibraryView";
import { CheckIcon, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CloseIcon, CopyIcon, DiceIcon, FolderIcon, HideIcon, InfoIcon, PlayIcon, PlusIcon, ShuffleIcon, StarIcon, UndoIcon } from "../ui/icons";
import { copyTitleForGrimoire } from "./grimoire";
import { CoverRating, openRate } from "../rating/Rating";
import { setRatingSettings, useRatingSettings } from "../rating/settings";
import Typed from "../ui/Typed";
import WatchStats from "./WatchStats";
import { useShuffle } from "./shuffle";
import { FillTag } from "./filler";
import { PictureVeil, Veiled } from "./Veil";
import { covered, coveredItem, hasName, useVeil } from "./veilRules";
import { decadeOf, FILM_LENGTHS, longAgo, matches, partsOf, SHOW_LENGTHS, statusOf, type Status } from "./titleRules";
import { moved, ROWS, setHidden, setHome, useHidden, useHome, useShelf, type RowId } from "./homeRules";
import { playedAs } from "./Face";
import { PersonButton, roleText } from "./People";
import Tonight from "./Tonight";
import TvRow from "../tv/TvRow";
import { showing } from "../tv/rules";
import { useTv } from "../tv/useTv";
import { useCopy } from "../theme/copy";
import { playSound } from "../theme/sound";

const SPOTLIGHT_SIZE = 6;
const SPOTLIGHT_SECONDS = 9;

interface Props {
  tab: Tab;
  titles: TitleSummary[];
  /** Search text; when set, search results replace the page. */
  query: string;
  /** Library folders whose drive isn't connected. */
  offline: Library[];
  continueList: ContinueItem[];
  loaded: boolean;
  hasLibraries: boolean;
  /** False while a show page covers it; it stays put underneath so its scroll position is kept. */
  active: boolean;
  onTab: (tab: Tab) => void;
  /** `from`: the cover it was opened from, which grows into the show page. */
  onOpen: (id: number, from?: HTMLElement | null) => void;
  onPlay: (fileId: number) => void;
  /** Opens someone's page. */
  onPerson: (name: string) => void;
  onScrolled: (scrolled: boolean) => void;
  onAddFolder: () => void;
  /** Set when there's no TMDB key yet: opens the settings where it goes. */
  onSetupKey?: () => void;
}

type SortKey = "name" | "added" | "watched" | "year" | "rating";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "name", label: "A–Z" },
  { id: "added", label: "Recently added" },
  { id: "watched", label: "Recently watched" },
  { id: "year", label: "Newest first" },
  { id: "rating", label: "Your rating" },
];

/** Rated this or better (8 out of 10, 4 stars, "Loved it"), it's among your favourites. */
const FAVOURITE_FROM = 80;

const STATUSES: { id: Status; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unstarted", label: "Not started" },
  { id: "started", label: "In progress" },
  { id: "finished", label: "Finished" },
  { id: "new", label: "New episodes" },
];

/** What a cover grid is narrowed down to. */
interface Filters {
  status: Status;
  genre: string | null;
  myList: boolean;
  /** One of FILM_LENGTHS or SHOW_LENGTHS. */
  length: string | null;
  decade: number | null;
  /** Finished, and not touched for half a year. */
  longAgo: boolean;
  /** All but what's finished. */
  unfinished: boolean;
}

const NO_FILTERS: Filters = { status: "all", genre: null, myList: false, length: null, decade: null, longAgo: false, unfinished: false };

function sortTitles(titles: TitleSummary[], sort: SortKey) {
  const list = titles.slice();
  if (sort === "added") list.sort((a, b) => b.addedAt - a.addedAt);
  else if (sort === "watched") list.sort((a, b) => (b.lastWatched ?? 0) - (a.lastWatched ?? 0));
  else if (sort === "year") list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  // Best rated first; what isn't rated after, as it was.
  else if (sort === "rating") list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  return list;
}

export default function Browse({ tab, titles: everything, offline, query, continueList: goingOn, loaded, hasLibraries, active, onTab, onOpen, onPlay, onPerson, onScrolled, onAddFolder, onSetupKey }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // What's hidden stays off the shelves; searching still finds it.
  const hidden = useHidden();
  const titles = useShelf(everything);
  const continueList = useMemo(() => goingOn.filter((c) => !hidden.has(c.titleId)), [goingOn, hidden]);
  const { order, off } = useHome();
  const [sort, setSort] = useState<SortKey>("name");
  /** Each kind's page keeps its own filters while the app is open. */
  const [filters, setFilters] = useState<Partial<Record<LibraryKind, Filters>>>({});

  useEffect(() => {
    getSetting<SortKey>("ui.sort").then((s) => s && SORTS.some((x) => x.id === s) && setSort(s));
  }, []);

  const browsing = query === "";
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    onScrolled(false);
  }, [tab, browsing, onScrolled]);

  useEffect(() => {
    if (active) onScrolled((ref.current?.scrollTop ?? 0) > 8);
  }, [active, onScrolled]);

  const byKind = useMemo(() => {
    const map = new Map<LibraryKind, TitleSummary[]>();
    for (const t of titles) map.set(tabOf(t), [...(map.get(tabOf(t)) ?? []), t]);
    return map;
  }, [titles]);

  // Saved for later, the latest first.
  const myList = useMemo(
    () => titles.filter((t) => t.listedAt != null).sort((a, b) => b.listedAt! - a.listedAt!),
    [titles],
  );
  // What you rated 8 or more, the best first (a row on Home, if Settings says so).
  const { favourites: showFavourites } = useRatingSettings();
  const rowMenu = useContextMenu();
  const favourites = useMemo(
    () => titles.filter((t) => t.rating != null && t.rating >= FAVOURITE_FROM).sort((a, b) => b.rating! - a.rating! || a.name.localeCompare(b.name)),
    [titles],
  );

  // Play a whole show: pick up where it was left, like its own Play button.
  const play = (id: number) =>
    library.title(id).then((detail) => {
      const up = detail && upNext(detail);
      if (up) onPlay(up.file.id);
      else onOpen(id);
    });

  const changeSort = (next: SortKey) => {
    setSort(next);
    setSetting("ui.sort", next);
  };

  // "Surprise me": something of this kind that isn't finished yet.
  const surprise = (list: TitleSummary[]) => {
    const open = list.filter((t) => t.online && t.watched < partsOf(t));
    const pool = open.length > 0 ? open : list;
    if (pool.length > 0) play(pool[Math.floor(Math.random() * pool.length)].id);
  };

  const [asking, setAsking] = useState(false);
  const tonight = useCopy().tonight;

  // Home's rows, in the order picked for them (right-click a row's name, or Settings).
  const rowTitles = (id: Exclude<RowId, "continue" | "tv">) => (id === "list" ? myList : id === "favourites" ? favourites : (byKind.get(id) ?? []));
  const rowOn = (id: RowId) => (id === "favourites" ? showFavourites : !off.includes(id));
  const { tv } = useTv();
  const rowShows = (id: RowId) => rowOn(id) && (id === "continue" ? continueList : id === "tv" ? showing(tv?.channels ?? []) : rowTitles(id)).length > 0;
  const rowEntries = (id: RowId, label: string): MenuEntry[] => {
    const shown = order.filter(rowShows);
    const move = (by: -1 | 1) => setHome({ order: moved(order, id, by, rowShows), off });
    return [
      ...(shown[0] !== id ? [{ label: "Move up", icon: <ChevronUp />, onSelect: () => move(-1) }] : []),
      ...(shown[shown.length - 1] !== id ? [{ label: "Move down", icon: <ChevronDown />, onSelect: () => move(1) }] : []),
      "divider",
      {
        label: "Hide this row",
        icon: <CloseIcon />,
        onSelect: () => {
          if (id === "favourites") setRatingSettings({ favourites: false });
          else setHome({ order, off: [...off, id] });
          say(`“${label}” is off Home now. Settings, under General, brings it back.`);
        },
      },
    ];
  };

  // Home stays made (hidden) while another page shows: made again each time it came back, all of
  // it (thousands of pieces in some themes) had to be styled and laid out anew, a stutter.
  const homeShown = tab === "home" && !query;
  const hasHome = loaded && hasLibraries && titles.length > 0;
  const home = hasHome && (
    <>
      <Spotlight titles={titles} onOpen={onOpen} onPlay={play} shown={homeShown && active && !asking} />
      <div className="home__rows">
        <OfflineNote offline={offline} titles={titles} />
        <KeyNote titles={titles} onSetup={onSetupKey} />
        <div className="tonight-ask">
          <button className="tonight-btn" onClick={() => setAsking(true)}>
            <span className="tonight-btn__art" aria-hidden="true" />
            {tonight.button}
          </button>
        </div>
        {order.filter(rowShows).map((id) => {
          const label = ROWS.find((r) => r.id === id)!.label;
          const arrange = (e: React.MouseEvent) => rowMenu(e, rowEntries(id, label));
          if (id === "continue")
            return (
              <Row key={id} label={label} count={continueList.length} wide onArrange={arrange}>
                {continueList.map((c) => (
                  <ContinueCard key={c.fileId} item={c} onPlay={onPlay} onOpen={onOpen} />
                ))}
              </Row>
            );
          if (id === "tv")
            return (
              <section key={id} className="row">
                <div className="row__head" onContextMenu={arrange}>
                  <h2 className="row__title">{label}</h2>
                </div>
                <TvRow titles={titles} shown={homeShown && active && !asking} />
              </section>
            );
          const list = rowTitles(id);
          return (
            <Row key={id} label={label} count={list.length} onMore={id === "list" || id === "favourites" ? undefined : () => onTab(id)} onArrange={arrange}>
              {list.map((t) => (
                <Card key={t.id} title={t} onOpen={onOpen} onPlay={play} />
              ))}
            </Row>
          );
        })}
        <HomeEnd />
      </div>
    </>
  );

  let content;
  if (!loaded) content = null;
  else if (!hasLibraries || titles.length === 0) content = <Empty hasLibraries={hasLibraries} onAddFolder={onAddFolder} />;
  else if (query) content = <Search query={query} titles={everything} onPerson={onPerson} onOpen={onOpen} onPlay={onPlay} onPlayTitle={play} />;
  else if (tab === "stats") content = <WatchStats titles={titles} onOpen={onOpen} />;
  else if (tab === "home") content = null;
  else {
    const all = byKind.get(tab) ?? [];
    const f = filters[tab] ?? NO_FILTERS;
    const setF = (change: Partial<Filters>) => setFilters((prev) => ({ ...prev, [tab]: { ...f, ...change } }));
    const now = Date.now() / 1000;
    const lengths = tab === "movies" ? FILM_LENGTHS : SHOW_LENGTHS;
    const length = lengths.find((l) => l.id === f.length);
    const decades = [...new Set(all.map(decadeOf).filter((d): d is number => d != null))].sort((a, b) => b - a);
    // Statuses are counted among what the other filters leave over.
    const narrowed = all.filter(
      (t) =>
        (!f.genre || t.genres.includes(f.genre)) &&
        (!f.myList || t.listedAt != null) &&
        (!length || length.fits(t)) &&
        (f.decade == null || decadeOf(t) === f.decade) &&
        (!f.longAgo || longAgo(t, now)) &&
        (!f.unfinished || statusOf(t) !== "finished"),
    );
    const list = sortTitles(narrowed.filter((t) => matches(t, f.status)), sort);
    const genres = [...all.flatMap((t) => t.genres).reduce((m, g) => m.set(g, (m.get(g) ?? 0) + 1), new Map<string, number>())]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const filtered = f.status !== "all" || f.genre != null || f.myList || f.length != null || f.decade != null || f.longAgo || f.unfinished;
    content = (
      <section className="grid-page">
        <header className="grid-page__head">
          <h1 className="grid-page__title">{KIND_LABELS[tab]}</h1>
          <span className="grid-page__count">
            {filtered ? `${list.length} of ${all.length}` : list.length} title{(filtered ? all.length : list.length) === 1 ? "" : "s"}
          </span>
          <span className="spacer" />
          <button className="btn btn--small" onClick={() => surprise(list)} title="Play something you haven't finished">
            <DiceIcon />
            Surprise me
          </button>
          <select className="input sort-select" value={sort} onChange={(e) => changeSort(e.target.value as SortKey)} aria-label="Sort by">
            {SORTS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </header>
        <div className="filters">
          <div className="filters__status" role="radiogroup" aria-label="Show">
            {STATUSES.map((s) => {
              const count = narrowed.filter((t) => matches(t, s.id)).length;
              return (
                <button
                  key={s.id}
                  role="radio"
                  aria-checked={f.status === s.id}
                  className={`filter ${f.status === s.id ? "is-on" : ""}`}
                  disabled={count === 0 && f.status !== s.id}
                  onClick={() => setF({ status: s.id })}
                >
                  {s.label}
                  <span className="filter__count">{count}</span>
                </button>
              );
            })}
          </div>
          <span className="spacer" />
          {all.some((t) => t.listedAt != null) && (
            <button className={`filter ${f.myList ? "is-on" : ""}`} aria-pressed={f.myList} onClick={() => setF({ myList: !f.myList })}>
              My List
            </button>
          )}
          {(f.longAgo || all.some((t) => longAgo(t, now))) && (
            <button className={`filter ${f.longAgo ? "is-on" : ""}`} aria-pressed={f.longAgo} onClick={() => setF({ longAgo: !f.longAgo, unfinished: false })} title="Finished, and not watched for half a year">
              Not seen for ages
            </button>
          )}
          {(f.unfinished || all.some((t) => statusOf(t) === "finished")) && (
            <button className={`filter ${f.unfinished ? "is-on" : ""}`} aria-pressed={f.unfinished} onClick={() => setF({ unfinished: !f.unfinished, longAgo: false, status: f.status === "finished" ? "all" : f.status })}>
              Hide finished
            </button>
          )}
          <div className="filters__picks">
            <select className="input sort-select" value={f.length ?? ""} onChange={(e) => setF({ length: e.target.value || null })} aria-label="Length">
              <option value="">Any length</option>
              {lengths.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} ({all.filter(l.fits).length})
                </option>
              ))}
            </select>
            {decades.length > 1 && (
              <select className="input sort-select" value={f.decade ?? ""} onChange={(e) => setF({ decade: e.target.value ? Number(e.target.value) : null })} aria-label="Decade">
                <option value="">Any decade</option>
                {decades.map((d) => (
                  <option key={d} value={d}>
                    {d}s ({all.filter((t) => decadeOf(t) === d).length})
                  </option>
                ))}
              </select>
            )}
            {genres.length > 0 && (
              <select
                className="input sort-select"
                value={f.genre ?? ""}
                onChange={(e) => setF({ genre: e.target.value || null })}
                aria-label="Genre"
              >
                <option value="">All genres</option>
                {genres.map(([g, n]) => (
                  <option key={g} value={g}>
                    {g} ({n})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <OfflineNote offline={offline} titles={list} />
        <KeyNote titles={all} onSetup={onSetupKey} />
        {list.length === 0 ? (
          <p className="filters__none">
            Nothing here matches these filters.{" "}
            <button className="link" onClick={() => setFilters((prev) => ({ ...prev, [tab]: NO_FILTERS }))} data-sfx="back">
              Show everything
            </button>
          </p>
        ) : (
          <div className="grid">
            {list.map((t) => (
              <Card key={t.id} title={t} onOpen={onOpen} onPlay={play} />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div
      ref={ref}
      className={`view browse ${tab === "home" && !query ? "view--hero" : ""} ${active && !asking ? "" : "is-covered"}`}
      onScroll={(e) => onScrolled(e.currentTarget.scrollTop > 8)}
    >
      {home && (
        <div className={`page-in ${homeShown ? "" : "page-away is-covered"}`} key="home">
          {home}
        </div>
      )}
      {asking && active && <Tonight titles={titles} onPlay={onPlay} onOpen={onOpen} onClose={() => setAsking(false)} />}
      {content && (
        <div className="page-in" key={query ? "search" : tab}>
          {content}
        </div>
      )}
    </div>
  );
}

/** No TMDB key yet: shows and movies have no covers or descriptions until there is one. */
function KeyNote({ titles, onSetup }: { titles: TitleSummary[]; onSetup?: () => void }) {
  if (!onSetup || !titles.some((t) => t.kind !== "anime")) return null;
  return (
    <div className="offline-note">
      <p>
        Shows and movies need a free <strong>TMDB key</strong> for their covers and descriptions (anime works without one).{" "}
        <button className="link" onClick={onSetup}>
          Set it up
        </button>
      </p>
    </div>
  );
}

/** "H:\ isn't connected": explains why some covers are greyed out. */
function OfflineNote({ offline, titles }: { offline: Library[]; titles: TitleSummary[] }) {
  const notes = offline
    .map((lib) => ({ lib, count: titles.filter((t) => t.libraryId === lib.id).length }))
    .filter((n) => n.count > 0);
  if (notes.length === 0) return null;
  return (
    <div className="offline-note">
      {notes.map(({ lib, count }) => (
        <p key={lib.id}>
          <strong>{lib.path}</strong> isn't connected, so {count} title{count === 1 ? " is" : "s are"} greyed out. They'll be back as
          soon as it's plugged in.
        </p>
      ))}
    </div>
  );
}

/** A genre or a studio, once enough of its name is typed ("horr", "ghibli"), with everything of it. */
function genreOf(query: string, titles: TitleSummary[]) {
  const typed = query.toLowerCase();
  if (typed.length < 4) return null;
  const name = [...new Set(titles.flatMap((t) => t.genres))].sort((a, b) => a.length - b.length).find((g) => g.toLowerCase().startsWith(typed));
  if (name) return { name, titles: titles.filter((t) => t.genres.includes(name)) };
  const studio = titles.map((t) => t.studio).find((s) => s && ` ${s.toLowerCase()}`.includes(` ${typed}`));
  return studio ? { name: studio, titles: titles.filter((t) => t.studio === studio) } : null;
}

/** "Sophie in Howl's Moving Castle" */
function personNote(role: Role, titles: Map<number, TitleSummary>) {
  const name = titles.get(role.titleId)?.name;
  return [role.job ? null : playedAs(role.character), name && `${role.job ? roleText(role) + ":" : "in"} ${name}`].filter(Boolean).join(" ");
}

const say = (text: string) => window.dispatchEvent(new CustomEvent("da:say", { detail: text }));

/** Search results: shows and movies, people, a genre, then matching episodes. */
function Search({
  query,
  titles,
  onPerson,
  onOpen,
  onPlay,
  onPlayTitle,
}: {
  query: string;
  titles: TitleSummary[];
  onPerson: (name: string) => void;
  onOpen: (id: number) => void;
  onPlay: (fileId: number) => void;
  onPlayTitle: (id: number) => void;
}) {
  const [results, setResults] = useState<SearchResults | null>(null);
  const openMenu = useContextMenu();

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => {
      library.search(query).then((r) => current && setResults(r)).catch(() => {});
    }, 120);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const copy = useCopy();
  const veil = useVeil();
  const genre = genreOf(query, titles);
  const nothing = !!results && results.titles.length === 0 && results.files.length === 0 && results.people.length === 0 && !genre;
  const secret = copy.searchSecrets[query.toLowerCase()];
  useEffect(() => {
    if (secret) playSound("save");
    else if (nothing) playSound("nope");
  }, [nothing, query, secret]);

  const byId = new Map(titles.map((t) => [t.id, t]));
  // (A genre's name spelled right beats titles that only look like it.)
  const shows = (results && !(results.nearly && genre) ? results.titles : []).map((id) => byId.get(id)).filter((t): t is TitleSummary => !!t);
  const files = results?.files ?? [];
  const people = results?.people ?? [];
  const count = (n: number, what: string, some = what + "s") => (n > 0 ? [`${n}${what === "episode" && n === 60 ? "+" : ""} ${n === 1 ? what : some}`] : []);
  const found = [...count(shows.length, "title"), ...count(people.length, "person", "people"), ...(genre ? count(genre.titles.length, `under ${genre.name}`, `under ${genre.name}`) : []), ...count(files.length, "episode")];
  const code = (f: FoundFile) =>
    f.episode == null
      ? ""
      : `${f.seasonNumber != null && f.seasonNumber > 0 ? `S${f.seasonNumber}` : ""}E${f.episodeEnd != null ? `${f.episode}-${f.episodeEnd}` : f.episode}`;

  return (
    <section className="grid-page search">
      <header className="grid-page__head">
        <h1 className="grid-page__title">“{query}”</h1>
        {results && (
          <span className="grid-page__count">
            {found.join(" · ")}
          </span>
        )}
      </header>
      {secret && <Typed as="p" className="search__secret" text={secret} />}
      {results && nothing && !secret && (
        <div className="search__none">
          <span className="search__none-art" aria-hidden="true" />
          <Typed as="p" className="search__none-text" text={copy.searchNone} />
        </div>
      )}
      {shows.length > 0 && (
        <>
          <h2 className="section-title">{results?.nearly ? "Did you mean…" : "Shows & movies"}</h2>
          <div className="grid search__titles">
            {shows.map((t) => (
              <Card key={t.id} title={t} onOpen={onOpen} onPlay={onPlayTitle} />
            ))}
          </div>
        </>
      )}
      {people.length > 0 && (
        <>
          <h2 className="section-title">People</h2>
          <div className="cast search__people">
            {people.map((p) => (
              <PersonButton key={p.name} person={{ name: p.name, photo: p.photo, note: p.roles.length === 1 ? personNote(p.roles[0], byId) : `In ${p.roles.length} titles` }} onPerson={onPerson} />
            ))}
          </div>
        </>
      )}
      {genre && (
        <>
          <h2 className="section-title">{genre.name}</h2>
          <div className="grid search__titles">
            {genre.titles.map((t) => (
              <Card key={t.id} title={t} onOpen={onOpen} onPlay={onPlayTitle} />
            ))}
          </div>
        </>
      )}
      {files.length > 0 && (
        <>
          <h2 className="section-title">Episodes</h2>
          <div className="search__files">
            {files.map((f) => {
              const hidden = covered(veil.of(f.titleId), f);
              return (
              <button
                key={f.fileId}
                className="found"
                onClick={() => onPlay(f.fileId)}
                onContextMenu={(e) =>
                  openMenu(e, [
                    { label: "Play", icon: <PlayIcon />, onSelect: () => onPlay(f.fileId) },
                    { label: "Show details", icon: <InfoIcon />, onSelect: () => onOpen(f.titleId) },
                    { label: "Mark as watched", icon: <CheckIcon />, onSelect: () => watch.set([f.fileId], true), sfx: "save" },
                  ])
                }
              >
                <span className="found__still">
                  {f.thumb && <img src={img(f.thumb)} alt="" loading="lazy" decoding="async" />}
                  {hidden.pictures && <PictureVeil src={img(f.thumb)} />}
                  <span className="found__play">
                    <PlayIcon />
                  </span>
                </span>
                <span className="found__text">
                  <span className="found__show">{f.titleName}</span>
                  <span className="found__name">
                    {code(f) && <span className="found__code">{code(f)}</span>}
                    <Veiled on={hidden.names && hasName(f)}>{f.name ?? (f.episode != null ? `Episode ${f.episode}` : "Movie")}</Veiled>
                  </span>
                </span>
              </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** The big rotating banner at the top of the home screen. */
function Spotlight({ titles, onOpen, onPlay, shown }: { titles: TitleSummary[]; onOpen: (id: number) => void; onPlay: (id: number) => void; shown: boolean }) {
  // Picked once per visit, so it doesn't reshuffle whenever new info arrives.
  const pick = () =>
    titles
      .filter((t) => t.banner)
      .map((t) => ({ id: t.id, r: Math.random() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, SPOTLIGHT_SIZE)
      .map((t) => t.id);
  const [ids, setIds] = useState(pick);
  useEffect(() => {
    if (ids.length === 0 && titles.some((t) => t.banner)) setIds(pick());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only fills it once titles with banners arrive
  }, [titles]);
  const featured = ids.map((id) => titles.find((t) => t.id === id)).filter((t): t is TitleSummary => !!t);
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [descriptions, setDescriptions] = useState<Record<number, string | null>>({});

  const show = (next: number) => {
    setPrevious(index);
    setIndex(next);
  };

  useEffect(() => {
    // (Not while hidden: another page or a show's showing.)
    if (paused || !shown || featured.length < 2) return;
    const timer = window.setTimeout(() => show((index + 1) % featured.length), SPOTLIGHT_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  });

  const current = featured[index];
  // Every featured description is fetched up front, so switching never shows an empty text.
  const featuredIds = featured.map((t) => t.id).join(",");
  useEffect(() => {
    for (const t of featured) {
      if (t.id in descriptions) continue;
      library.title(t.id).then((d) => setDescriptions((all) => ({ ...all, [t.id]: d?.meta?.description ?? null })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetched again only when the featured titles change
  }, [featuredIds]);

  if (!current) return <div className="spotlight-spacer" />;
  const eyebrow = [KIND_LABELS[current.kind], current.year, ...current.genres.slice(0, 2)].filter(Boolean).join(" · ");

  return (
    <section
      className="hero"
      style={{ "--c": current.color ?? undefined } as React.CSSProperties}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="hero__art">
        {featured.map((t, i) =>
          i === index || i === previous ? (
            <img key={t.id} src={img(t.banner)} alt="" className={i === index ? "is-shown" : ""} decoding="async" />
          ) : null,
        )}
      </div>
      <span className="hero__decor hero__decor--back" aria-hidden="true" />
      <div className="hero__shade" />
      <span className="hero__decor hero__decor--top" aria-hidden="true" />
      <span className="hero__decor hero__decor--bottom" aria-hidden="true" />
      <div className="hero__content" key={current.id}>
        <div className="hero__eyebrow">{eyebrow}</div>
        <h1 className="hero__title">{current.name}</h1>
        <div className="hero__desc-box">
          <Typed as="p" className="hero__desc" text={descriptions[current.id] ?? ""} />
        </div>
        <div className="hero__actions">
          <button className="btn btn--primary" onClick={() => onPlay(current.id)}>
            <PlayIcon />
            Play
          </button>
          <button className="btn" onClick={() => onOpen(current.id)}>
            <InfoIcon />
            More info
          </button>
        </div>
      </div>
      {featured.length > 1 && (
        <div className="hero__dots">
          {featured.map((t, i) => (
            <button key={t.id} className={i === index ? "is-active" : ""} onClick={() => show(i)} aria-label={t.name} title={t.name} />
          ))}
        </div>
      )}
    </section>
  );
}

/** A sideways-scrolling row of cards. */
function Row({
  label,
  count,
  wide,
  onMore,
  onArrange,
  children,
}: {
  label: string;
  count: number;
  wide?: boolean;
  onMore?: () => void;
  /** Right-click on its name: move or hide it. */
  onArrange?: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = () => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (track.current) observer.observe(track.current);
    return () => observer.disconnect();
  }, [count]);

  /** About a screen on, landing on a cover's edge (also when the row's snapping to covers is off,
   *  after scrolling it with the middle button: see theme/autoscroll.ts; it's back on once there). */
  const page = (direction: number) => {
    const el = track.current;
    if (!el) return;
    const want = el.scrollLeft + direction * el.clientWidth * 0.85;
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    const box = el.getBoundingClientRect();
    const edges = [...el.children].map((card) => card.getBoundingClientRect().left - box.left + el.scrollLeft - pad);
    const left = edges.reduce((best, edge) => (Math.abs(edge - want) < Math.abs(best - want) ? edge : best), want);
    if (el.style.scrollSnapType) el.addEventListener("scrollend", () => (el.style.scrollSnapType = ""), { once: true });
    el.scrollTo({ left, behavior: "smooth" });
  };

  return (
    <section className={`row ${wide ? "row--wide" : ""}`}>
      <div className="row__head" onContextMenu={onArrange}>
        <h2 className="row__title">{label}</h2>
        <span className="row__count">{count}</span>
        {onMore && (
          <button className="row__more" onClick={onMore}>
            See all
          </button>
        )}
      </div>
      <div className="row__wrap">
        <button className="row__arrow row__arrow--left" disabled={edges.start} onClick={() => page(-1)} aria-label="Scroll left">
          <ChevronLeft />
        </button>
        <div className="row__track" ref={track} onScroll={measure}>
          {children}
        </div>
        <button className="row__arrow row__arrow--right" disabled={edges.end} onClick={() => page(1)} aria-label="Scroll right">
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}

/** "Continue watching": a wide card that plays straight away. */
function ContinueCard({ item, onPlay, onOpen }: { item: ContinueItem; onPlay: (fileId: number) => void; onOpen: (id: number) => void }) {
  const openMenu = useContextMenu();
  const code = itemCode(item);
  const hidden = coveredItem(useVeil().of(item.titleId), item);
  const picture = item.image;
  const left = item.reason === "resume" && item.resume != null && item.duration ? Math.max(1, Math.round((item.duration - item.resume) / 60)) : null;
  return (
    <div
      className="ccard"
      onContextMenu={(e) =>
        openMenu(e, [
          { label: item.reason === "resume" ? "Resume" : "Play", icon: <PlayIcon />, onSelect: () => onPlay(item.fileId) },
          { label: "Show details", icon: <InfoIcon />, onSelect: () => onOpen(item.titleId) },
          "divider",
          { label: "Mark episode as watched", icon: <CheckIcon />, onSelect: () => watch.set([item.fileId], true), sfx: "save" },
          { label: "Open file location", icon: <FolderIcon />, onSelect: () => reveal(item.path) },
          "divider",
          { label: "Remove from Continue watching", icon: <CloseIcon />, onSelect: () => watch.hide(item.titleId) },
        ])
      }
    >
      <button className="ccard__main" onClick={() => onPlay(item.fileId)} title={`Play ${hidden.names ? code || "it" : itemName(item)}`}>
        <span className="ccard__art">
          {picture && <img key={picture} src={img(picture)} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add("is-loaded")} />}
          {hidden.pictures && <PictureVeil src={img(picture)} />}
          <span className="ccard__play">
            <PlayIcon />
          </span>
          {item.reason === "next" && <span className="ccard__badge">Up next</span>}
          {item.reason === "resume" && item.resume != null && item.duration ? (
            <span className="progress ccard__progress">
              <span style={{ width: `${(item.resume / item.duration) * 100}%` }} />
            </span>
          ) : null}
        </span>
        <span className="ccard__text">
          <span className="ccard__show">{item.titleName}</span>
          <span className="ccard__ep">
            {code && <span className="ccard__code">{code}</span>}
            <Veiled on={hidden.names}>{itemName(item)}</Veiled>
            <FillTag kind={item.filler === "filler" ? "filler" : null} />
          </span>
          {left != null && <span className="ccard__left">{left} min left</span>}
        </span>
      </button>
      <div className="ccard__actions">
        <button className="icon-btn" onClick={() => onOpen(item.titleId)} title="Show details">
          <InfoIcon />
        </button>
        <button className="icon-btn" onClick={() => watch.hide(item.titleId)} title="Remove from Continue watching" data-sfx="back">
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}

export function Card({ title, onOpen, onPlay }: { title: TitleSummary; onOpen: (id: number, from?: HTMLElement | null) => void; onPlay: (id: number) => void }) {
  const openMenu = useContextMenu();
  const shuffle = useShuffle();
  const hidden = useHidden().has(title.id);
  const total = partsOf(title);
  const finished = title.watched >= total;
  const badge = title.isNew ? "New" : title.newCount > 0 ? `${title.newCount} new` : null;
  // Where you are with it, for themes that show it on the cover: just added, new episodes,
  // partway through (and how far, in tenths), or finished.
  const done = title.isMovie ? title.partway : title.watched > 0 && !finished ? title.watched / total : null;
  const state = title.isNew ? "added" : badge ? "new" : done != null ? "partway" : finished ? "finished" : undefined;
  return (
    <button
      className={`card ${title.online ? "" : "card--offline"} ${hidden ? "card--hidden" : ""}`}
      data-id={title.id}
      data-state={state}
      data-progress={state === "partway" && done != null ? Math.min(9, Math.max(1, Math.round(done * 10))) : undefined}
      onClick={(e) => onOpen(title.id, e.currentTarget.querySelector<HTMLElement>(".card__art"))}
      onContextMenu={(e) =>
        openMenu(e, [
          { label: "Play", icon: <PlayIcon />, onSelect: () => onPlay(title.id) },
          ...(shuffle && title.episodes > 1
            ? [{ label: "Shuffle episodes", icon: <ShuffleIcon />, onSelect: () => shuffle(title.id) }]
            : []),
          { label: "Show details", icon: <InfoIcon />, onSelect: () => onOpen(title.id) },
          {
            label: title.rating == null ? "Rate…" : "Change rating…",
            icon: <StarIcon />,
            onSelect: () => openRate({ kind: "title", id: title.id, name: title.name, thumb: title.thumb, score: title.rating }),
          },
          "divider",
          finished
            ? { label: "Mark all as unwatched", icon: <UndoIcon />, onSelect: () => watch.setTitle(title.id, false) }
            : { label: "Mark all as watched", icon: <CheckIcon />, onSelect: () => watch.setTitle(title.id, true), sfx: "save" },
          title.listedAt != null
            ? { label: "Remove from My List", icon: <CloseIcon />, onSelect: () => library.setListed(title.id, false) }
            : { label: "Add to My List", icon: <PlusIcon />, onSelect: () => library.setListed(title.id, true), sfx: "save" },
          { label: "Open folder", icon: <FolderIcon />, onSelect: () => revealTitle(title.id) },
          { label: "Copy for Grimoire", icon: <CopyIcon />, onSelect: () => void copyTitleForGrimoire(title.id, title.name) },
          hidden
            ? { label: "Put back on the shelves", icon: <UndoIcon />, onSelect: () => setHidden(title.id, false) }
            : {
                label: "Hide from the shelves",
                icon: <HideIcon />,
                onSelect: () => {
                  setHidden(title.id, true);
                  say(`${title.name} is off the shelves. Searching still finds it, and Settings, under General, puts it back.`);
                },
              },
        ])
      }
      title={title.name}
    >
      {/* (Its colour only on the picture, which is all that uses it: on the whole cover, every part
          of it would be styled on its own, which is slow on pages of many covers.) */}
      <span className="card__art" style={{ "--c": title.color ?? undefined } as React.CSSProperties}>
        {title.thumb ? (
          <img
            src={img(title.thumb)}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
          />
        ) : (
          <span className="card__placeholder">{title.name}</span>
        )}
        {badge && <span className="card__badge">{badge}</span>}
        {/* A show: how many of its episodes are watched. A movie: how far into it you are (none
            if it was only watched before). */}
        {title.isMovie ? (
          title.partway != null && (
            <span className="progress card__progress" title={`${Math.round(title.partway * 100)}% watched`}>
              <span style={{ width: `${Math.min(100, title.partway * 100)}%` }} />
            </span>
          )
        ) : (
          title.watched > 0 && (
            <span className="progress card__progress" title={`${title.watched} of ${total} watched`}>
              <span style={{ width: `${Math.min(100, (title.watched / total) * 100)}%` }} />
            </span>
          )
        )}
        <CoverRating score={title.rating} corner={false} />
      </span>
      <CoverRating score={title.rating} corner />
      <span className="card__text">
        <span className="card__name">{title.name}</span>
        <span className="card__sub">{describe(title)}</span>
      </span>
    </button>
  );
}

/** A theme's closing line under the home screen's rows, if it has any. */
function HomeEnd() {
  const copy = useCopy();
  const [now] = useState(() => new Date());
  const lateNight = now.getHours() < 5 && copy.lateNight.length > 0;
  const lines = lateNight ? copy.lateNight : [...copy.homeEnd, ...(now.getMonth() === 11 ? copy.december : [])];
  const [pick] = useState(() => Math.random());
  if (lines.length === 0) return null;
  return <Typed as="p" className="home__end" text={lines[Math.floor(pick * lines.length)]} />;
}

function Empty({ hasLibraries, onAddFolder }: { hasLibraries: boolean; onAddFolder: () => void }) {
  const copy = useCopy();
  return (
    <div className="empty">
      <span className="empty__art" aria-hidden="true" />
      <h1 className="empty__title">{hasLibraries ? copy.emptyScanTitle : copy.emptyTitle}</h1>
      <Typed as="p" className="empty__text" text={hasLibraries ? copy.emptyScanText : copy.emptyText} />
      {!hasLibraries && (
        <button className="btn btn--primary" onClick={onAddFolder}>
          Add a folder
        </button>
      )}
    </div>
  );
}
