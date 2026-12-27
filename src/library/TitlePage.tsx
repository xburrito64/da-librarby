// Show and movie pages: artwork, description, seasons and episodes, movies, extras; for movies
// also "About", the cast and more like it (MovieParts.tsx).
import { useCallback, useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  library,
  metadata,
  img,
  episodeCode,
  episodeName,
  fileName,
  upNext,
  canResume,
  timeLeft,
  fileInfo,
  episodeFrames,
  filler,
  watch,
  reveal,
  KIND_LABELS,
  type FileRow,
  type MatchSource,
  type SeasonRow,
  type TitleDetail,
  type TitleSummary,
} from "./api";
import MatchPicker from "./MatchPicker";
import BannerPicker from "./BannerPicker";
import { BackIcon, CheckIcon, ChevronDown, EditIcon, FolderIcon, InfoIcon, NextIcon, PlayIcon, PlusIcon, ShuffleIcon, StarIcon, UndoIcon } from "../ui/icons";
import { openRate, RateFact, RatingChip, TabRating } from "../rating/Rating";
import { useRatingSettings } from "../rating/settings";
import { useShuffle } from "./shuffle";
import { useContextMenu, type MenuEntry } from "../ui/ContextMenu";
import Typed from "../ui/Typed";
import { formatDuration } from "./WatchStats";
import { About, Cast, MoreLikeThis, movieDetails, useFileInfo } from "./MovieParts";
import { Card } from "./Browse";
import EpisodeInfo from "./EpisodeInfo";
import { FillBar, FillOffer, FillTag, HistoryOffer } from "./filler";
import { isSkipped } from "./fillerRules";
import { useCopy } from "../theme/copy";
import { PictureVeil, Veiled } from "./Veil";
import { VeilLink, VeilOffer } from "./VeilChoices";
import { covered, hasName, useVeil, veilable, type Veil } from "./veilRules";
import { FilmHere, LookBack, LookBackOffer, RoundNote, WatchAgain } from "./Story";
import { canWatchAgain, filmsAfter, storySoFar } from "./storyRules";

type Picking = { kind: "title" } | { kind: "season"; season: SeasonRow } | { kind: "banner" };

interface Props {
  id: number;
  /** Already loaded, so the page shows complete straight away. */
  initial?: TitleDetail | null;
  /** Opened with a view transition, which already fades it in: no fade of its own. */
  still?: boolean;
  onBack: () => void;
  onPlay: (fileId: number) => void;
  /** Opens another show or movie ("more like this"). */
  onOpen: (id: number, from?: HTMLElement | null) => void;
  onScrolled: (scrolled: boolean) => void;
}

export default function TitlePage({ id, initial, still, onBack, onPlay, onOpen, onScrolled }: Props) {
  const [title, setTitle] = useState<TitleDetail | null>(initial ?? null);
  /** The open tab: a season's id, or the movies. null = pick automatically. */
  const [tab, setTab] = useState<number | "movies" | null>(null);
  const [showExtras, setShowExtras] = useState(false);
  const [fullDescription, setFullDescription] = useState(false);
  const [picking, setPicking] = useState<Picking | null>(null);
  const openMenu = useContextMenu();
  const shuffle = useShuffle();
  const copy = useCopy();
  /** The theme's "check" line is shown in place of the description. */
  const [checking, setChecking] = useState(false);
  /** The episode (or extra) whose card is open. */
  const [infoId, setInfoId] = useState<number | null>(null);
  const closeInfo = useCallback(() => setInfoId(null), []);
  /** "The story so far" is open. */
  const [lookingBack, setLookingBack] = useState(false);
  const closeLookBack = useCallback(() => setLookingBack(false), []);
  const veil = useVeil().of(id);
  const ref = useRef<HTMLDivElement>(null);
  const movieFile = title?.isMovie ? title.files.find((f) => f.role === "movie") : undefined;
  const info = useFileInfo(movieFile?.path);
  /** Everything in the library: for a show's movies, a movie's collection and "more like this". */
  const [all, setAll] = useState<TitleSummary[]>([]);

  const load = useCallback(() => {
    library.title(id).then(setTitle);
    library.titles().then(setAll);
  }, [id]);

  useEffect(() => {
    load();
    onScrolled(false);
    const off = library.onChanged(load);
    return () => {
      off.then((f) => f());
    };
  }, [load, onScrolled]);

  const meta = title?.meta;
  const color = meta?.color ?? undefined;
  // The lengths of the episodes in the season being watched, for "about … left" under the buttons
  // (the same lengths the season card uses, so the two agree).
  const upFile = title ? upNext(title)?.file : undefined;
  const upLength = useLengths(
    title && upFile?.role === "episode" ? title.files.filter((f) => f.role === "episode" && f.seasonId === upFile.seasonId) : [],
  );

  if (!title) return <div className={`view view--hero tp ${still ? "tp--still" : ""}`} />;

  const anime = title.kind === "anime";
  // (AniList doesn't have every anime movie: those can be picked on TMDB too.)
  const titleSource: MatchSource = anime ? (title.isMovie ? "anime-movie" : "anilist") : title.isMovie ? "tmdb-movie" : "tmdb-tv";
  // The show's movies are titles of their own, each with its page.
  const movies = title.isMovie
    ? []
    : all.filter((t) => t.parentId === title.id && t.isMovie).sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.name.localeCompare(b.name));
  const films = filmsAfter(title, movies);
  const story = storySoFar(title);
  const up = upNext(title);
  // Opens on the season being watched (else the first season, else the movies).
  const current =
    tab ?? (up?.file.role === "episode" ? up.file.seasonId : null) ?? title.seasons[0]?.id ?? (movies.length > 0 ? "movies" : null);
  const season = current === "movies" ? undefined : (title.seasons.find((s) => s.id === current) ?? title.seasons[0]);
  const showMovies = current === "movies" || (!season && movies.length > 0);
  // With both seasons and movies, the movies tab shows the movies' extras and the seasons the rest.
  const split = title.seasons.length > 0 && movies.length > 0;
  const extras = title.files.filter((f) => f.role === "extra" && (!split || f.extraMovie === showMovies));
  const extraGroups = groupExtras(extras);
  const extraHeadings = extraGroups.length > 1 || extraGroups[0]?.label != null;
  const tabCount = title.seasons.length + (movies.length > 0 ? 1 : 0);
  const episodes = season && !showMovies ? title.files.filter((f) => f.role === "episode" && f.seasonId === season.id) : [];
  const upCode = up && up.file.role === "episode" ? episodeCode(up.file, title.seasons.find((s) => s.id === up.file.seasonId)?.number ?? null) : "";
  const upLeft =
    up?.mode === "resume" && up.file.progress && up.file.progress.duration > 0
      ? Math.max(1, Math.round((up.file.progress.duration - up.file.progress.position) / 60))
      : null;
  const year = title.year ?? meta?.year;
  const where = whereYouAre(title, up?.file ?? null, upLength);
  const again = canWatchAgain(title);
  const seasonDone = (id: number) => {
    const eps = title.files.filter((f) => f.role === "episode" && f.seasonId === id);
    return eps.some((f) => f.progress?.watched) && eps.every((f) => f.progress?.watched || isSkipped(f, title));
  };
  const close = () => setPicking(null);
  const infoFile = infoId != null ? title.files.find((f) => f.id === infoId) : undefined;
  const playFile = (file: FileRow) => onPlay(file.id);
  const playTitle = (titleId: number) =>
    library.title(titleId).then((t) => {
      const next = t && upNext(t);
      if (next) onPlay(next.file.id);
    });
  const extra = meta?.extra ?? null;
  const details = title.isMovie ? movieDetails(movieFile, info, extra?.runtime ?? null) : [];
  const watchedOn =
    movieFile?.progress?.watched && !canResume(movieFile.progress)
      ? `Watched on ${new Date(movieFile.progress.updatedAt * 1000).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`
      : null;
  const checkText =
    title.isMovie && copy.check
      ? copy.check({
          name: meta?.name ?? title.name,
          score: meta?.score ?? null,
          year: year ?? null,
          minutes: info?.duration ? Math.round(info.duration / 60) : (extra?.runtime ?? null),
          tagline: extra?.tagline ?? null,
          genres: meta?.genres ?? [],
        })
      : null;
  const description = checking && checkText ? checkText : meta?.description;
  /** "S1E5 · Hisoka × is × Sneaky", or an extra's name. */
  const fileTitle = (f: FileRow) =>
    f.role === "episode"
      ? [episodeCode(f, title.seasons.find((s) => s.id === f.seasonId)?.number ?? null), covered(veil, veilable(f)).names && hasName(f) ? null : episodeName(f)].filter(Boolean).join(" · ")
      : (f.name ?? fileName(f.path));
  // Right-click menu of an episode or movie.
  const fileMenu = (e: React.MouseEvent, file: FileRow) => {
    const items: MenuEntry[] = [{ label: "Play", icon: <PlayIcon />, onSelect: () => playFile(file) }];
    if (canResume(file.progress))
      items.push({
        label: "Play from the beginning",
        icon: <UndoIcon />,
        onSelect: () => watch.save(file.id, 0, file.progress!.duration, false).then(() => playFile(file)),
      });
    items.push(
      { label: "More info", icon: <InfoIcon />, onSelect: () => setInfoId(file.id) },
      {
        label: file.rating == null ? "Rate…" : "Change rating…",
        icon: <StarIcon />,
        onSelect: () => openRate({ kind: "file", id: file.id, name: fileTitle(file), thumb: covered(veil, veilable(file)).pictures ? null : file.meta?.thumb, score: file.rating }),
      },
      "divider",
      file.progress?.watched
        ? { label: "Mark as unwatched", icon: <UndoIcon />, onSelect: () => watch.set([file.id], false) }
        : { label: "Mark as watched", icon: <CheckIcon />, onSelect: () => watch.set([file.id], true), sfx: "save" },
    );
    if (file.role === "episode")
      items.push(
        file.filler === "filler"
          ? { label: "This isn't filler", icon: <UndoIcon />, onSelect: () => filler.mark([file.id], "story") }
          : { label: "Mark as filler", icon: <NextIcon />, onSelect: () => filler.mark([file.id], "filler") },
      );
    items.push(
      { label: "Open file location", icon: <FolderIcon />, onSelect: () => reveal(file.path) },
    );
    openMenu(e, items);
  };

  return (
    <div
      ref={ref}
      className={`view view--hero tp ${title.isMovie ? "tp--movie" : ""} ${still ? "tp--still" : ""}`}
      style={{ "--c": color } as React.CSSProperties}
      onScroll={(e) => onScrolled(e.currentTarget.scrollTop > 8)}
    >
      <div className="tp__backdrop">{meta?.banner && <img src={img(meta.banner)} alt="" decoding="async" />}</div>
      <span className="tp__decor tp__decor--back" aria-hidden="true" />
      <span className="tp__decor tp__decor--top" aria-hidden="true" />
      <span className="tp__decor tp__decor--bottom" aria-hidden="true" />

      <header className="tp__head">
        <button className="btn btn--ghost btn--small tp__back" onClick={onBack} title="Back (Esc)" data-sfx="back">
          <BackIcon />
          Back
        </button>
        <div className="tp__cover" data-id={title.id}>
          {meta?.cover ? <img src={img(meta.cover)} alt="" decoding="async" /> : <span className="card__placeholder">{title.name}</span>}
        </div>
        <div className="tp__info">
          <div className="tp__eyebrow">
            {[KIND_LABELS[title.kind], year, meta?.studio].filter(Boolean).join(" · ")}
            {title.parentId != null && (
              <>
                {" · "}
                <button className="tp__parent" onClick={() => onOpen(title.parentId!)} title={`Open ${title.parentName}`}>
                  From {title.parentName}
                </button>
              </>
            )}
          </div>
          <h1 className="tp__title">{title.name}</h1>
          {meta?.name && meta.name.toLowerCase() !== title.name.toLowerCase() && <div className="tp__alt">{meta.name}</div>}
          {extra?.tagline && <div className="tp__tagline">{extra.tagline}</div>}
          <div className="tp__facts">
            <RateFact target={{ kind: "title", id: title.id, name: title.name, thumb: meta?.thumb, score: title.rating }} label="your rating" />
            {meta?.score != null && (
              <span className="chip chip--score" title={`On ${meta.provider === "anilist" ? "AniList" : "TMDB"}`}>
                {meta.score}%
              </span>
            )}
            {meta?.genres.map((g) => (
              <span key={g} className="chip">
                {g}
              </span>
            ))}
          </div>
          {details.length > 0 && (
            <div className="tp__details">
              {details.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
          )}
          {extra && extra.directors.length > 0 && (
            <div className="tp__credits">
              Directed by {extra.directors.slice(0, 3).join(", ")}
              {extra.directors.length > 3 && ` and ${extra.directors.length - 3} more`}
            </div>
          )}
          {description && (
            <div className="tp__desc-box">
              <Typed
                as="p"
                className={`tp__desc ${fullDescription || checking ? "is-open" : ""}`}
                onClick={() => (checking ? setChecking(false) : setFullDescription((v) => !v))}
                title={fullDescription || checking ? undefined : "Show all"}
                text={description}
              />
            </div>
          )}
          <div className="tp__actions">
            {again && <WatchAgain title={title} onPlay={onPlay} />}
            {up && (
              <button className={`btn ${again ? "" : "btn--primary"}`} onClick={() => playFile(up.file)}>
                <PlayIcon />
                {[up.mode === "resume" ? "Resume" : "Play", upCode].filter(Boolean).join(" ")}
              </button>
            )}
            {shuffle && title.files.filter((f) => f.role === "episode").length > 1 && (
              <button className="btn" onClick={() => shuffle(title.id)} title="Play the episodes in a random order">
                <ShuffleIcon />
                Shuffle
              </button>
            )}
            <button
              className={`btn ${title.listedAt != null ? "is-listed" : ""}`}
              onClick={() => library.setListed(title.id, title.listedAt == null)}
              title={title.listedAt != null ? "Remove from My List" : "Save it for later on the home screen"}
              data-sfx={title.listedAt != null ? "back" : "save"}
            >
              {title.listedAt != null ? <CheckIcon /> : <PlusIcon />}
              My List
            </button>
            {checkText && (
              <button className={`btn ${checking ? "is-listed" : ""}`} onClick={() => setChecking((v) => !v)} title="Check it out">
                <InfoIcon />
                Check
              </button>
            )}
            <button className="btn" onClick={() => setPicking({ kind: "title" })}>
              <EditIcon />
              Fix match
            </button>
            {title.files.length > 0 && (
              <button className="btn" onClick={() => reveal((title.files.find((f) => f.role !== "extra") ?? title.files[0]).path)}>
                <FolderIcon />
                Open folder
              </button>
            )}
          </div>
          {(where ?? watchedOn ?? title.round) && (
            <div className="tp__where">
              {title.round && <RoundNote title={title} />}
              {title.round && where && " · "}
              {where ?? watchedOn}
              {story && (
                <>
                  {" · "}
                  <button className="link" onClick={() => setLookingBack(true)}>
                    {copy.storySoFar}
                  </button>
                </>
              )}
            </div>
          )}
          {upLeft != null && (
            <div className="tp__resume">
              <span className="progress tp__resume-bar">
                <span style={{ width: `${(up!.file.progress!.position / up!.file.progress!.duration) * 100}%` }} />
              </span>
              {upLeft} min left
            </div>
          )}
          <HistoryOffer title={title} />
          <LookBackOffer title={title} onLook={() => setLookingBack(true)} />
          <FillOffer title={title} onPlay={onPlay} />
          <VeilOffer title={title} />
          <div className="tp__note">
            {matchNote(title)} · {title.folder}
            {meta?.banners && (
              <>
                {" · "}
                <button className="tp__notelink" onClick={() => setPicking({ kind: "banner" })} title="AniList's or TMDB's">
                  Background picture
                </button>
              </>
            )}
            {!title.isMovie && title.files.some((f) => f.role === "episode") && (
              <>
                {" · "}
                <VeilLink title={title} />
              </>
            )}
          </div>
        </div>
      </header>

      <div className="tp__body">
        {title.isMovie && movieFile && (
          <>
            <About title={title} file={movieFile} info={info} all={all} />
            <Cast title={title} />
          </>
        )}
        {tabCount > 0 && (
          <section className="tp__section">
            {tabCount > 1 ? (
              <div className="seasons" role="tablist">
                {movies.length > 0 && (
                  <button role="tab" className={`seasons__tab ${showMovies ? "is-active" : ""}`} onClick={() => setTab("movies")}>
                    Movies & Specials
                  </button>
                )}
                {title.seasons.map((s) => (
                  <button
                    key={s.id}
                    role="tab"
                    className={`seasons__tab ${!showMovies && s.id === season?.id ? "is-active" : ""}`}
                    onClick={() => setTab(s.id)}
                    title={seasonDone(s.id) ? `${s.label}: all watched` : undefined}
                  >
                    {s.label}
                    <TabRating score={s.rating} />
                    {seasonDone(s.id) && (
                      <span className="seasons__done" aria-label="all watched">
                        <CheckIcon />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <h2 className="section-title">{showMovies ? "Movies & Specials" : season?.label}</h2>
            )}

            {showMovies ? (
              <div className="posters">
                {movies.map((m) => (
                  <div key={m.id} className="poster">
                    <Card title={m} onOpen={onOpen} onPlay={playTitle} />
                    <button className="link poster__change" onClick={() => playTitle(m.id)}>
                      <PlayIcon />
                      Play
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              season && (
                <SeasonEpisodes
                  season={season}
                  title={title}
                  episodes={episodes}
                  next={up?.file ?? null}
                  films={films}
                  onOpen={onOpen}
                  onPlay={playFile}
                  onMenu={fileMenu}
                  onInfo={(f) => setInfoId(f.id)}
                  note={
                    anime && (
                      <p className="tp__seasonnote">
                        {season.meta?.providerIds.length
                          ? `${meta?.fallback ? "TMDB" : "AniList"}: ${season.meta.name ?? ""}${season.meta.providerIds.length > 1 ? ` + ${season.meta.providerIds.length - 1} more part${season.meta.providerIds.length > 2 ? "s" : ""}` : ""}`
                          : season.meta
                            ? "No AniList entry"
                            : "Looking up…"}
                        {season.meta?.locked && " (set by hand)"} ·{" "}
                        <button className="link" onClick={() => setPicking({ kind: "season", season })}>
                          Change
                        </button>
                      </p>
                    )
                  }
                />
              )
            )}
          </section>
        )}

        {extras.length > 0 && (
          <section className="tp__section">
            <button className={`section-title section-title--toggle ${showExtras ? "is-open" : ""}`} onClick={() => setShowExtras((v) => !v)}>
              Extras <span className="section-title__count">{extras.length}</span>
              <ChevronDown />
            </button>
            {showExtras &&
              extraGroups.map((group) => (
                <div key={group.label ?? ""} className="extras-group">
                  {extraHeadings && (
                    <h3 className="extras__heading">
                      {group.label ?? "More"}
                      <span className="extras__count">{group.files.length}</span>
                    </h3>
                  )}
                  <div className="extras">
                    {group.files.map((f) => (
                      <button key={f.id} className="extra" onClick={() => playFile(f)} onContextMenu={(e) => fileMenu(e, f)}>
                        <PlayIcon />
                        <span>{f.name ?? fileName(f.path)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </section>
        )}
        {title.isMovie && <MoreLikeThis title={title} all={all} onOpen={onOpen} onPlay={playTitle} />}
      </div>

      {infoFile && (
        <EpisodeInfo
          file={infoFile}
          title={title}
          code={infoFile.role === "episode" ? episodeCode(infoFile, title.seasons.find((s) => s.id === infoFile.seasonId)?.number ?? null) : ""}
          onPlay={playFile}
          onClose={closeInfo}
        />
      )}
      {lookingBack && story && <LookBack title={title} story={story} onPlay={playFile} onClose={closeLookBack} />}
      {picking?.kind === "title" && (
        <MatchPicker
          heading={`Which ${title.isMovie ? "movie" : "show"} is "${title.name}"?`}
          source={titleSource}
          initialQuery={title.name}
          current={meta?.providerIds.map(Number)}
          currentTmdb={meta?.provider === "tmdb"}
          onSave={([pick], [c]) => metadata.matchTitle(title.id, anime && c?.tmdb ? "pick-tmdb" : "pick", pick).then(close)}
          onAutomatic={() => metadata.matchTitle(title.id, "auto").then(close)}
          onNone={() => metadata.matchTitle(title.id, "none").then(close)}
          onClose={close}
        />
      )}
      {picking?.kind === "banner" && meta?.banners && <BannerPicker titleId={title.id} name={title.name} choice={meta.banners} onClose={close} />}
      {picking?.kind === "season" && (
        <MatchPicker
          heading={`${title.name}: ${picking.season.label}`}
          source="anilist"
          initialQuery={picking.season.meta?.name ?? title.meta?.name ?? title.name}
          multiple
          current={picking.season.meta?.providerIds.map(Number)}
          onSave={(ids) => metadata.matchSeason(picking.season.id, ids).then(close)}
          onAutomatic={() => metadata.matchSeason(picking.season.id, []).then(close)}
          onClose={close}
        />
      )}
    </div>
  );
}

/** A picture taken from the episode itself, for one nothing else has a picture for (`path`: null
 *  for one that has): asked for once its place on the page comes into view, and kept. */
function useFrame(path: string | null, place: React.RefObject<HTMLElement | null>) {
  const [frame, setFrame] = useState<string | null>(null);
  useEffect(() => {
    setFrame(null);
    const el = place.current;
    if (!path || !el) return;
    let alive = true;
    const off = episodeFrames.onReady((p, file) => {
      if (alive && p === path && file) setFrame(file);
    });
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      void episodeFrames.get(path).then((file) => alive && file && setFrame(file));
    });
    seen.observe(el);
    return () => {
      alive = false;
      seen.disconnect();
      void off.then((f) => f());
    };
  }, [path, place]);
  return frame;
}

/** How long each of these files runs (seconds), as far as known: read from the files themselves
 *  (once, then kept), or from playing them. */
function useLengths(files: FileRow[]) {
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const key = files.map((f) => f.path).join("\n");
  useEffect(() => {
    let alive = true;
    const paths = new Set(key ? key.split("\n") : []);
    const off = fileInfo.onReady((path, info) => {
      if (alive && paths.has(path) && info?.duration) setLengths((l) => ({ ...l, [path]: info.duration }));
    });
    const found: Record<string, number> = {};
    Promise.all(
      [...paths].map((path) =>
        fileInfo
          .get(path)
          .then((info) => {
            if (info?.duration) found[path] = info.duration;
          })
          .catch(() => {}),
      ),
    ).then(() => alive && setLengths((l) => ({ ...l, ...found })));
    return () => {
      alive = false;
      off.then((f) => f());
    };
  }, [key]);
  return (f: FileRow) => lengths[f.path] || f.progress?.duration || 0;
}

/** A season's episodes, with where you are in it at the top: how many episodes, how many watched,
 *  about how long is left, playing on from where you are, and marking it all watched. (Themes
 *  show as much of the top as suits them; `note`: what it was matched to, for anime.) */
function SeasonEpisodes({
  season,
  title,
  episodes,
  next,
  films,
  note,
  onOpen,
  onPlay,
  onMenu,
  onInfo,
}: {
  season: SeasonRow;
  title: TitleDetail;
  episodes: FileRow[];
  next: FileRow | null;
  /** The show's films, by the episode they came out after. */
  films: Map<number, TitleSummary[]>;
  note: React.ReactNode;
  onOpen: (id: number, from?: HTMLElement | null) => void;
  onPlay: (file: FileRow) => void;
  onMenu: (e: React.MouseEvent, file: FileRow) => void;
  onInfo: (file: FileRow) => void;
}) {
  const length = useLengths(episodes);
  const copy = useCopy();
  const veil = useVeil().of(title.id);
  // (Filler that's skipped isn't something left to watch.)
  const story = episodes.filter((f) => !isSkipped(f, title));
  const allWatched = story.length > 0 && story.every((f) => f.progress?.watched);
  const watched = episodes.filter((f) => f.progress?.watched).length;
  const left = timeLeft(story, length);
  // Playing on in this season: where you are, if it's here, else the first one not watched yet.
  const here = next && episodes.includes(next) ? next : (story.find((f) => canResume(f.progress)) ?? story.find((f) => !f.progress?.watched));
  const facts = [
    `${episodes.length} episode${episodes.length === 1 ? "" : "s"}`,
    allWatched ? "all watched" : watched > 0 ? `${watched} watched` : null,
    !allWatched && left > 60 ? `about ${formatDuration(left)} left` : null,
  ].filter(Boolean);
  const rateSeason = { kind: "season" as const, id: season.id, name: `${title.name} · ${season.label}`, thumb: season.meta?.thumb ?? title.meta?.thumb ?? null, score: season.rating };
  // A theme can say it its own way (Snowdin's text box).
  const line = copy.seasonLine?.({ episodes: episodes.length, watched, left: !allWatched && left > 60 ? formatDuration(left) : null });
  return (
    <>
      {/* The season's card. The level, the "EP" label and the count are for themes that show them
          (Snowdin's battle stats). */}
      <div className={`tp__seasonbar ${allWatched ? "is-done" : ""}`}>
        <div className="tp__seasonsum">
          <span className="tp__seasonname">{season.label}</span>
          {season.number != null && <span className="tp__seasonlv">LV {season.number}</span>}
          <span className="tp__seasonfacts">
            {line ? <Typed text={line} className="tp__seasonline" /> : facts.join(" · ")}
            {line ? " " : " · "}
            <RateFact target={rateSeason} />
          </span>
          <span className="tp__seasonhp">
            <span className="tp__seasonhp-label">EP</span>
            <span className="progress tp__seasonprogress">
              <span style={{ width: `${(watched / Math.max(1, story.length)) * 100}%` }} />
            </span>
            <span className="tp__seasoncount">
              {watched} / {story.length}
            </span>
          </span>
        </div>
        {note}
        <span className="tp__seasonactions">
          {here && (
            <button className="btn btn--primary tp__seasonplay" onClick={() => onPlay(here)}>
              <PlayIcon />
              {canResume(here.progress) ? "Resume" : "Play"} {episodeCode(here, season.number)}
            </button>
          )}
          <button className="btn tp__markall" onClick={() => watch.set((allWatched ? episodes : story).map((f) => f.id), !allWatched)} data-sfx={allWatched ? undefined : "save"}>
            {allWatched ? <UndoIcon /> : <CheckIcon />}
            {allWatched ? "Mark season as unwatched" : "Mark season as watched"}
          </button>
        </span>
      </div>
      <FillBar title={title} episodes={episodes} />
      <div className="eps">
        {episodes.flatMap((f) => [
          <Episode
            key={f.id}
            file={f}
            hidden={covered(veil, veilable(f))}
            code={episodeCode(f, season.number)}
            next={f === next}
            skipped={isSkipped(f, title)}
            seconds={length(f)}
            onPlay={() => onPlay(f)}
            onMenu={(e) => onMenu(e, f)}
            onInfo={() => onInfo(f)}
          />,
          ...(films.get(f.id) ?? []).map((film) => <FilmHere key={`film-${film.id}`} film={film} onOpen={onOpen} />),
        ])}
      </div>
    </>
  );
}

function Episode({
  file,
  hidden,
  code,
  next,
  skipped,
  seconds,
  onPlay,
  onMenu,
  onInfo,
}: {
  file: FileRow;
  /** What stays covered until it's been watched. */
  hidden: Veil;
  code: string;
  /** The one to watch next. */
  next: boolean;
  /** Filler that's passed over. */
  skipped: boolean;
  /** How long it runs (0: not known). */
  seconds: number;
  onPlay: () => void;
  onMenu: (e: React.MouseEvent) => void;
  onInfo: () => void;
}) {
  const watched = !!file.progress?.watched;
  const p = file.progress;
  const { episodes: onPictures } = useRatingSettings();
  const still = useRef<HTMLSpanElement>(null);
  const frame = useFrame(file.meta?.thumb ? null : file.path, still);
  const left = canResume(p) && p!.duration > 0 ? Math.max(1, Math.round((p!.duration - p!.position) / 60)) : null;
  // How far you are with it, for themes that show it.
  const state = left ? `${left} min left` : watched ? "watched" : null;
  return (
    <div
      className={`ep ${watched ? "is-watched" : ""} ${next ? "is-next" : ""} ${skipped ? "is-skipped" : ""}`}
      data-fill={file.filler ?? undefined}
      role="button"
      tabIndex={0}
      onClick={onPlay}
      onKeyDown={(e) => e.key === "Enter" && onPlay()}
      onContextMenu={onMenu}
    >
      <span className="ep__num" aria-hidden="true">
        {file.episode != null ? (file.episodeEnd != null ? `${file.episode}–${file.episodeEnd}` : file.episode) : ""}
      </span>
      <span className="ep__still" ref={still}>
        {(file.meta?.thumb || frame) && (
          <img
            src={file.meta?.thumb ? img(file.meta.thumb) : convertFileSrc(frame!)}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
          />
        )}
        {hidden.pictures && <PictureVeil src={file.meta?.thumb ? img(file.meta.thumb) : frame ? convertFileSrc(frame) : undefined} />}
        <span className="ep__play">
          <PlayIcon />
        </span>
        <WatchMarks file={file} />
        {onPictures && file.rating != null && (
          <span className="ep__rating">
            <RatingChip score={file.rating} size={13} />
          </span>
        )}
      </span>
      <span className="ep__main">
        {next && <span className="ep__upnext">Up next</span>}
        <span className="ep__top">
          {code && <span className="ep__code">{code}</span>}
          <span className="ep__name">
            <Veiled on={hidden.names && hasName(file)}>{episodeName(file)}</Veiled>
          </span>
          {file.isNew && <span className="ep__new">New</span>}
          <FillTag kind={file.filler} />
        </span>
        {/* Its code, length and how far you are, for themes that show them (the code is shown on its
            own otherwise). */}
        <span className="ep__meta">
          {code && <span>{code}</span>}
          {seconds > 60 && <span>{Math.round(seconds / 60)} min</span>}
          {state && <span className="ep__state">{state}</span>}
        </span>
        {file.meta?.description && <span className="ep__desc"><Veiled on={hidden.texts}>{file.meta.description}</Veiled></span>}
      </span>
      <button
        className={`ep__toggle ${watched ? "is-on" : ""}`}
        data-sfx={watched ? undefined : "save"}
        onClick={(e) => {
          e.stopPropagation();
          watch.set([file.id], !watched);
        }}
        title={watched ? "Mark as unwatched" : "Mark as watched"}
      >
        <CheckIcon />
      </button>
      <button
        className="ep__info"
        onClick={(e) => {
          e.stopPropagation();
          onInfo();
        }}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.stopPropagation()}
        title="More info"
      >
        <span>i</span>
      </button>
    </div>
  );
}

/** Extras under their headings ("Season 15", "TV Shorts"; null = the rest). They come sorted. */
function groupExtras(extras: FileRow[]) {
  const groups: { label: string | null; files: FileRow[] }[] = [];
  for (const f of extras) {
    const last = groups[groups.length - 1];
    if (last && last.label === f.extraGroup) last.files.push(f);
    else groups.push({ label: f.extraGroup, files: [f] });
  }
  return groups;
}

/** "Season 3 · 4 of 12 episodes left · about 1 h 30 min · 40 in total", once a show is started. */
function whereYouAre(title: TitleDetail, next: FileRow | null, length: (f: FileRow) => number) {
  const episodes = title.files.filter((f) => f.role === "episode");
  if (episodes.length === 0 || !episodes.some((f) => f.progress)) return null;
  const passed = episodes.filter((f) => isSkipped(f, title)).length;
  const left = episodes.filter((f) => !f.progress?.watched && !isSkipped(f, title));
  if (left.length === 0) return passed > 0 ? `All ${episodes.length - passed} episodes watched, ${passed} filler skipped` : `All ${episodes.length} episodes watched`;
  if (next?.role !== "episode") return null;
  const season = title.seasons.find((s) => s.id === next.seasonId);
  const inSeason = episodes.filter((f) => f.seasonId === next.seasonId && !isSkipped(f, title));
  const seasonLeft = inSeason.filter((f) => !f.progress?.watched);
  const time = timeLeft(inSeason, length);
  return [
    season && title.seasons.length > 1 ? season.label : null,
    `${seasonLeft.length} of ${inSeason.length} episode${inSeason.length === 1 ? "" : "s"} left`,
    time > 60 ? `about ${formatDuration(time)}` : null,
    left.length > seasonLeft.length ? `${left.length} in total` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Progress bar for something stopped part-way, a tick for something watched. */
function WatchMarks({ file }: { file: FileRow }) {
  const p = file.progress;
  if (p?.watched && !canResume(p))
    return (
      <span className="watched-badge" title="Watched">
        <CheckIcon />
      </span>
    );
  if (canResume(p) && p!.duration > 0)
    return (
      <span className="progress">
        <span style={{ width: `${(p!.position / p!.duration) * 100}%` }} />
      </span>
    );
  return null;
}

function matchNote(title: TitleDetail) {
  if (title.meta?.fallback) return "Info from TMDB for now: AniList is down, it's matched there again once it's back";
  const source = title.kind === "anime" && title.meta?.provider !== "tmdb" ? "AniList" : "TMDB";
  if (!title.meta) return "Not looked up yet";
  if (title.meta.providerIds.length === 0) return `No ${source} match${title.meta.locked ? " (set by hand)" : ""}`;
  return `Info from ${source}${title.meta.locked ? " (matched by hand)" : ""}`;
}
