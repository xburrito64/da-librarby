// Frontend side of the library (see src-tauri/src/library).
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { revealItemInDir } from "@tauri-apps/plugin-opener";

export type LibraryKind = "anime" | "shows" | "movies";

export interface Library {
  id: number;
  path: string;
  kind: LibraryKind;
  online: boolean;
  lastScan: number | null;
  titleCount: number;
}

export interface TitleSummary {
  id: number;
  libraryId: number;
  kind: LibraryKind;
  parentId: number | null;
  isMovie: boolean;
  name: string;
  year: number | null;
  online: boolean;
  seasons: number;
  episodes: number;
  movies: number;
  extras: number;
  /** Full path of the small cover image, if downloaded. */
  thumb: string | null;
  color: string | null;
  /** null = not looked up yet, false = looked up but nothing found. */
  matched: boolean | null;
  genres: string[];
  /** Full path of the wide artwork, if downloaded. */
  banner: string | null;
  score: number | null;
  /** Episodes and movies watched. */
  watched: number;
  /** Episodes and movies added recently and not started yet. */
  newCount: number;
  /** The show itself was added recently. */
  isNew: boolean;
  /** When its newest file was added / something of it was last watched (seconds). */
  addedAt: number;
  lastWatched: number | null;
  /** When it was put on My List (null = it isn't). */
  listedAt: number | null;
  /** Episodes and movies stopped part-way (far enough in to resume, not finished). */
  started: number;
  /** Movies: how far in it was stopped (0..1), when it can be picked up there; null otherwise
   *  (a movie watched before isn't part-way through). */
  partway: number | null;
  /** For "more like this": the studio, and the collection a movie belongs to. */
  studio: string | null;
  collectionId: number | null;
  /** The show a movie (or spin-off) is part of. */
  parentName: string | null;
  /** Movies: the TMDB movie, to tell which of a collection's movies are here. */
  tmdbMovieId: number | null;
  /** Your rating (10..100, i.e. 1.0..10.0), if you gave one. */
  rating: number | null;
}

/** Information from AniList/TMDB. */
export interface Meta {
  provider: "anilist" | "tmdb" | null;
  /** Matched entries; empty = nothing found. */
  providerIds: string[];
  /** Chosen by hand. */
  locked: boolean;
  name: string | null;
  description: string | null;
  year: number | null;
  score: number | null;
  cover: string | null;
  thumb: string | null;
}

export interface TitleMeta extends Meta {
  genres: string[];
  status: string | null;
  studio: string | null;
  color: string | null;
  banner: string | null;
  /** An anime's wide pictures from AniList and TMDB, to pick from (when there are both). */
  banners: BannerChoice | null;
  /** Movies: cast, director, tagline, collection. */
  extra: MovieExtra | null;
  /** An anime matched on TMDB while AniList was down (matched on AniList again once it's back). */
  fallback: boolean;
}

export type BannerSource = "anilist" | "tmdb";

export interface BannerChoice {
  anilist: BannerOption;
  tmdb: BannerOption;
  /** Picked by hand; null = the app decides. */
  picked: BannerSource | null;
  /** The one the app shows by itself (the sharper one). */
  automatic: BannerSource;
}

export interface BannerOption {
  path: string;
  width: number | null;
  height: number | null;
}

export interface MovieExtra {
  tmdbId: number | null;
  tagline: string | null;
  /** Minutes. */
  runtime: number | null;
  collection: string | null;
  collectionId: number | null;
  collectionParts: { tmdbId: number; name: string; year: number | null }[];
  directors: string[];
  writers: string[];
  composers: string[];
  producers: string[];
  companies: string[];
  countries: string[];
  /** "1988-04-16" */
  releaseDate: string | null;
  originalTitle: string | null;
  /** Two letters ("ja"). */
  originalLanguage: string | null;
  certification: string | null;
  /** US dollars. */
  budget: number | null;
  revenue: number | null;
  voteCount: number | null;
  cast: { name: string; character: string | null; photo: string | null }[];
}

/** What's in a video file (see src-tauri/src/fileinfo.rs). */
export interface FileInfo {
  duration: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  bitDepth: number | null;
  hdr: boolean;
  fps: number | null;
  /** "Main 10" */
  videoProfile: string | null;
  /** Bits per second. */
  videoBitrate: number | null;
  /** mpv's names: "bt.709", "bt.2020-ncl"... */
  colorMatrix: string | null;
  colorPrimaries: string | null;
  /** "bt.1886" (SDR), "pq" (HDR10), "hlg" */
  colorTransfer: string | null;
  /** "limited" or "full" */
  colorRange: string | null;
  /** "4:2:0" */
  chroma: string | null;
  /** Dolby Vision profile, if it has one. */
  dolbyVision: number | null;
  container: string | null;
  audio: Track[];
  subs: Track[];
  chapters: number;
}

export interface Track {
  lang: string | null;
  title: string | null;
  codec: string | null;
  channels: number | null;
  forced: boolean;
  /** "5.1(side)" */
  layout: string | null;
  /** "LC", "DTS-HD MA" */
  profile: string | null;
  sampleRate: number | null;
  /** Bits per second. */
  bitrate: number | null;
  default: boolean;
  hearingImpaired: boolean;
}

export const fileInfo = {
  /** What's known about a file, or null while it's being found out (then `onReady` follows). */
  get: (path: string) => invoke<FileInfo | null>("file_info", { path }),
  onReady: (callback: (path: string, info: FileInfo | null) => void) =>
    listen<{ path: string; info: FileInfo | null }>("fileinfo:ready", (e) => callback(e.payload.path, e.payload.info)),
};

/** Pictures taken from the video itself, for episodes nothing else has a picture for. */
export const episodeFrames = {
  /** The picture's file if it was made before, otherwise null (then `onReady` follows). */
  get: (path: string) => invoke<string | null>("episode_frame", { path }),
  onReady: (callback: (path: string, file: string | null) => void) =>
    listen<{ path: string; file: string | null }>("frame:ready", (e) => callback(e.payload.path, e.payload.file)),
};

export interface SeasonRow {
  id: number;
  number: number | null;
  label: string;
  meta: Meta | null;
  /** Your rating (10..100), if you gave one. */
  rating: number | null;
}

export interface FileRow {
  id: number;
  path: string;
  role: "episode" | "movie" | "extra";
  /** For extras: the heading it's listed under ("Season 15", "TV Shorts"), if any. */
  extraGroup: string | null;
  /** For extras: belongs to a movie, so it's shown on the movies tab. */
  extraMovie: boolean;
  seasonId: number | null;
  episode: number | null;
  episodeEnd: number | null;
  name: string | null;
  year: number | null;
  size: number;
  meta: Meta | null;
  providerEpisode: number | null;
  progress: Progress | null;
  /** Added recently and not started yet. */
  isNew: boolean;
  /** When it showed up in the library (seconds). */
  addedAt: number;
  /** When it first aired ("2011-10-30"), if known. */
  aired: string | null;
  /** Your rating (10..100), if you gave one. */
  rating: number | null;
}

/** What can be rated: a show or movie, a season, an episode (or any other file). */
export type RatingKind = "title" | "season" | "file";

/** Something finished lately and not rated yet: "How was it?" */
export interface RatingNote {
  kind: "title" | "season";
  id: number;
  titleId: number;
  name: string;
  season: string | null;
  thumb: string | null;
  finishedAt: number;
}

export const ratings = {
  /** `score` 10..100 (1.0..10.0), null takes the rating away. */
  set: (kind: RatingKind, id: number, score: number | null) => invoke<void>("rating_set", { kind, id, score }),
  notes: () => invoke<RatingNote[]>("rating_notes"),
  dismiss: (kind: RatingKind, id: number) => invoke<void>("rating_dismiss", { kind, id }),
};

/** How far a file has been played. Times in seconds. */
export interface Progress {
  position: number;
  duration: number;
  watched: boolean;
  updatedAt: number;
}

export interface TitleDetail {
  id: number;
  kind: LibraryKind;
  name: string;
  year: number | null;
  isMovie: boolean;
  folder: string;
  meta: TitleMeta | null;
  seasons: SeasonRow[];
  files: FileRow[];
  /** When it was put on My List (null = it isn't). */
  listedAt: number | null;
  /** The show a movie (or spin-off) is part of. */
  parentId: number | null;
  parentName: string | null;
  /** Your rating (10..100), if you gave one. */
  rating: number | null;
}

export const library = {
  list: () => invoke<Library[]>("library_list"),
  add: (path: string, kind: LibraryKind) => invoke<Library[]>("library_add", { path, kind }),
  remove: (id: number) => invoke<Library[]>("library_remove", { id }),
  rescan: () => invoke<void>("library_rescan"),
  /** The app came to the front: look for new files (at most once a minute). */
  focused: () => invoke<void>("library_focused"),
  scanning: () => invoke<boolean>("library_scanning"),
  titles: () => invoke<TitleSummary[]>("library_titles"),
  title: (id: number) => invoke<TitleDetail | null>("library_title", { id }),
  search: (query: string) => invoke<SearchResults>("library_search", { query }),
  /** Puts a show or movie on My List, or takes it off. */
  setListed: (titleId: number, on: boolean) => invoke<void>("library_list_set", { titleId, on }),
  /** Which wide picture an anime shows; null lets the app decide. */
  setBanner: (titleId: number, source: BannerSource | null) => invoke<void>("library_banner_set", { titleId, source }),

  onScan: (callback: (status: { running: boolean; library: string | null }) => void) =>
    listen<{ running: boolean; library: string | null }>("library:scan", (e) => callback(e.payload)),
  onChanged: (callback: () => void) => listen("library:changed", () => callback()),
  /** The last episode of a season was just watched. */
  onFinished: (callback: (finished: FinishedSeason) => void) =>
    listen<FinishedSeason>("library:finished", (e) => callback(e.payload)),
};

export interface FinishedSeason {
  titleId: number;
  titleName: string;
  /** "Season 2", "Specials", an arc's name... */
  season: string;
  /** Every episode of the show is watched now. */
  showDone: boolean;
}

export interface MetadataStatus {
  running: boolean;
  done: number;
  total: number;
  current: string | null;
  source: "AniList" | "TMDB" | null;
  error: string | null;
}

export interface Candidate {
  id: number;
  title: string;
  altTitle: string | null;
  format: string | null;
  year: number | null;
  episodes: number | null;
  coverUrl: string | null;
  /** Found on TMDB (an anime movie's picker lists AniList's and TMDB's). */
  tmdb: boolean;
}

/** Where the fix-match picker searches ("anime-movie": AniList, then TMDB's movies). */
export type MatchSource = "anilist" | "tmdb-tv" | "tmdb-movie" | "anime-movie";

/** "auto" = let the app decide, "none" = no match, "pick" = use the given id, "pick-tmdb" = an
 *  anime movie's id on TMDB. */
export type MatchMode = "auto" | "none" | "pick" | "pick-tmdb";

export const metadata = {
  status: () => invoke<MetadataStatus>("metadata_status"),
  search: (query: string, source: MatchSource) => invoke<Candidate[]>("metadata_search", { query, source }),
  matchTitle: (titleId: number, mode: MatchMode, id?: number) =>
    invoke<void>("metadata_match_title", { titleId, mode, id: id ?? null }),
  matchSeason: (seasonId: number, ids: number[]) => invoke<void>("metadata_match_season", { seasonId, ids }),
  tmdbKey: () => invoke<string | null>("settings_tmdb_key"),
  setTmdbKey: (key: string | null) => invoke<void>("settings_set_tmdb_key", { key }),
  onStatus: (callback: (status: MetadataStatus) => void) =>
    listen<MetadataStatus>("metadata:status", (e) => callback(e.payload)),
};

/** Image path -> URL the page can load. */
export function img(path: string | null | undefined) {
  return path ? convertFileSrc(path) : undefined;
}

/** Guesses what kind of library a folder is from its name. */
export function guessKind(path: string): LibraryKind {
  const name = path.split(/[\\/]/).filter(Boolean).pop()?.toLowerCase() ?? "";
  if (/anime/.test(name)) return "anime";
  if (/movie|mobie|film/.test(name)) return "movies";
  return "shows";
}

/** "S1E3", "E58", "E1-3", or "" */
export function episodeCode(file: FileRow, seasonNumber: number | null) {
  if (file.episode == null) return "";
  const ep = file.episodeEnd != null ? `${file.episode}-${file.episodeEnd}` : `${file.episode}`;
  return seasonNumber != null && seasonNumber > 0 ? `S${seasonNumber}E${ep}` : `E${ep}`;
}

/** Sort key that ignores a leading "The"/"A". */
export function sortName(name: string) {
  return name.replace(/^(the|a|an)\s+/i, "").toLowerCase();
}

export const KIND_LABELS: Record<LibraryKind, string> = { anime: "Anime", shows: "Shows", movies: "Movies" };

/** "2019 · 3 seasons · 59 episodes" */
export function describe(t: TitleSummary) {
  const parts: (string | number)[] = [];
  if (t.year != null) parts.push(t.year);
  if (t.isMovie) parts.push(t.parentName ?? "Movie");
  else {
    if (t.seasons > 1) parts.push(`${t.seasons} seasons`);
    if (t.episodes) parts.push(`${t.episodes} episode${t.episodes === 1 ? "" : "s"}`);
    else if (t.movies) parts.push(`${t.movies} movie${t.movies === 1 ? "" : "s"}`);
  }
  if (!t.online) parts.push("drive offline");
  return parts.join(" · ");
}

export function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

/** Everything the player needs to play one file. */
export interface PlayItem {
  /** Playing a show shuffled: the episodes still to come, in order (file ids). */
  shuffle?: number[];
  fileId: number;
  titleId: number;
  titleName: string;
  path: string;
  role: "episode" | "movie" | "extra";
  seasonNumber: number | null;
  episode: number | null;
  episodeEnd: number | null;
  name: string | null;
  /** Episode still, else the show's artwork. */
  image: string | null;
  /** Where it was stopped last time. */
  resume: number | null;
  duration: number | null;
}

export interface ContinueItem extends PlayItem {
  /** "resume" = stopped part-way, "next" = the episode after the last one finished. */
  reason: "resume" | "next";
  updatedAt: number;
}

export const watch = {
  item: (fileId: number) => invoke<PlayItem | null>("watch_item", { fileId }),
  next: (fileId: number) => invoke<PlayItem | null>("watch_next", { fileId }),
  /** `session`: this opening of the player, so each time it's watched is kept apart. */
  save: (fileId: number, position: number, duration: number, done: boolean, session?: number) =>
    invoke<void>("watch_save", { fileId, position, duration, done, session: session ?? null }),
  set: (fileIds: number[], watched: boolean) => invoke<void>("watch_set", { fileIds, watched }),
  continueList: () => invoke<ContinueItem[]>("watch_continue"),
  /** Removes a show from "continue watching" until something of it is watched again. */
  hide: (titleId: number) => invoke<void>("watch_hide", { titleId }),
  setTitle: (titleId: number, watched: boolean) => invoke<void>("watch_set_title", { titleId, watched }),
  /** How much and when a file was watched. */
  file: (fileId: number) => invoke<FileWatch>("watch_file", { fileId }),
};

/** How much and when a file was watched (seconds; times since 1970). */
export interface FileWatch {
  seconds: number;
  first: number | null;
  last: number | null;
  /** Each time it was watched for a few minutes at least, latest first. */
  viewings: Viewing[];
}

export interface Viewing {
  startedAt: number;
  seconds: number;
  /** Where it was stopped (0: not known). */
  position: number;
  finished: boolean;
  /** From before each viewing was kept: only the day is certain. */
  approx: boolean;
}

/** A newer version on GitHub (src-tauri/src/update.rs). */
export interface Update {
  version: string;
  /** The release's page, with its notes. */
  page: string;
  /** The installer itself. */
  download: string | null;
}

export const updates = {
  /** The newer version, or null if this is the newest. Fails when GitHub can't be reached. */
  check: () => invoke<Update | null>("update_check"),
};

/** Which page of the library a title is listed on: every movie is with the movies. */
export function tabOf(t: { kind: LibraryKind; isMovie: boolean }): LibraryKind {
  return t.isMovie ? "movies" : t.kind;
}

/** "S1E3" / "E3" / "" for a play item. */
export function itemCode(item: PlayItem) {
  if (item.role !== "episode" || item.episode == null) return "";
  const ep = item.episodeEnd != null ? `${item.episode}-${item.episodeEnd}` : `${item.episode}`;
  return item.seasonNumber != null && item.seasonNumber > 0 ? `S${item.seasonNumber}E${ep}` : `E${ep}`;
}

/** Episode or movie name, never empty. */
export function itemName(item: PlayItem) {
  return item.name ?? (item.episode != null ? `Episode ${item.episode}` : item.role === "movie" ? item.titleName : fileName(item.path));
}

/** Part-way through (worth resuming)? Same rule as the app's watch history. */
export function canResume(p: Progress | null | undefined) {
  return !!p && p.position >= 30 && (p.duration <= 0 || p.position < p.duration * 0.9);
}

/** Seconds left to watch of these episodes: the ones not watched yet (less what's been seen of one
 *  stopped part-way), those whose length isn't known yet counted as long as the others. */
export function timeLeft(episodes: FileRow[], length: (f: FileRow) => number) {
  const known = episodes.map(length).filter((s) => s > 60);
  const typical = known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  return episodes
    .filter((f) => !f.progress?.watched || canResume(f.progress))
    .reduce((sum, f) => sum + Math.max(0, (length(f) || typical) - (canResume(f.progress) ? f.progress!.position : 0)), 0);
}

export function episodeName(file: FileRow) {
  return file.name ?? file.meta?.name ?? (file.episode != null ? `Episode ${file.episode}` : fileName(file.path));
}

/**
 * What the big Play button on a show page starts: the episode stopped part-way, else the
 * next unwatched one after the last finished, else the first.
 */
export function upNext(title: TitleDetail): { file: FileRow; mode: "resume" | "next" | "start" } | null {
  const regular = title.seasons.filter((s) => s.number !== 0);
  const ordered = [
    ...regular.flatMap((s) => title.files.filter((f) => f.role === "episode" && f.seasonId === s.id)),
    ...title.files.filter((f) => f.role === "movie" && (title.isMovie || regular.length === 0)),
  ];
  if (ordered.length === 0) {
    const any = title.files.find((f) => f.role === "episode");
    return any ? { file: any, mode: "start" } : null;
  }
  const latest = ordered
    .filter((f) => f.progress)
    .sort((a, b) => (b.progress!.updatedAt - a.progress!.updatedAt) || (b.id - a.id))[0];
  if (latest && canResume(latest.progress)) return { file: latest, mode: "resume" };
  if (latest?.progress?.watched) {
    const after = ordered.slice(ordered.indexOf(latest) + 1).find((f) => !f.progress?.watched);
    if (after) return { file: after, mode: "next" };
  } else if (latest) {
    // Opened but left within the first moments: still the one up next.
    return { file: latest, mode: "next" };
  }
  return { file: ordered[0], mode: "start" };
}

export interface FoundFile {
  fileId: number;
  titleId: number;
  titleName: string;
  role: "episode" | "movie";
  seasonNumber: number | null;
  episode: number | null;
  episodeEnd: number | null;
  name: string | null;
  thumb: string | null;
}

export interface SearchResults {
  titles: number[];
  files: FoundFile[];
}

/** Opens Explorer at a file (selected) or folder. */
export function reveal(path: string) {
  return revealItemInDir(path);
}

/** Shows a title's folder in Explorer (with its first video selected). */
export async function revealTitle(titleId: number) {
  const detail = await library.title(titleId);
  const file = detail?.files.find((f) => f.role !== "extra") ?? detail?.files[0];
  if (file) await reveal(file.path);
}
