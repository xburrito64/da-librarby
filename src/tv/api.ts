// What's on Da Librarby TV, and its own diary (see src-tauri/src/library/tv.rs).
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface Programme {
  file: number;
  title: number;
  /** When it starts (Unix time), how long it is, and from where in the file (an opening isn't at the start). */
  at: number;
  len: number;
  from: number;
  path: string;
  /** "Season 2, episode 5", "Film", "Opening, season 2". */
  what: string;
}

export interface TvChannel {
  /** Stays the same whatever else is on ("all", "own:3"...). */
  key: string;
  number: number;
  name: string;
  /** The id of one the owner made. */
  own: number | null;
  songs: boolean;
  /** Put away. */
  off: boolean;
  shows: number[];
  /** From what's on now to the end of the day. */
  on: Programme[];
}

/** "all": any episode may be on; "seen": what was seen here; "off": never. */
export type ShowMode = "all" | "seen" | "off";

export interface TvShow {
  id: number;
  name: string;
  kind: string;
  movie: boolean;
  /** Nothing in it to spoil. */
  anyOrder: boolean;
  episodes: number;
  seen: number;
  mode: ShowMode;
  hidden: boolean;
}

export interface Tv {
  channels: TvChannel[];
  shows: TvShow[];
  now: number;
}

export interface Diary {
  entries: { file: number; title: number; name: string; what: string; at: number; seconds: number }[];
  seconds: number;
  count: number;
  today: number;
  top: [number, string, number] | null;
  channel: string | null;
}

/** Which episodes may be on ("ui.tvRules"). */
export interface Rules {
  eps: "seen" | "new";
  first: "yes" | "no";
  off: string[];
}
export const RULES = "ui.tvRules";
export const showSetting = (id: number) => `ui.tvShow.${id}`;

export const tvApi = {
  all: () => invoke<Tv>("tv_all"),
  diary: () => invoke<Diary>("tv_diary"),
  putRight: (channel: string, file: number, at: number, len: number) => invoke<void>("tv_put_right", { channel, file, at, len }),
  log: (session: number, file: number, channel: string, seconds: number) => invoke<void>("tv_log", { session, file, channel, seconds }),
  saveChannel: (id: number | null, name: string, shows: number[]) => invoke<number>("tv_channel_save", { id, name, shows }),
  deleteChannel: (id: number) => invoke<void>("tv_channel_delete", { id }),
  onChanged: (callback: () => void) => listen("tv:changed", callback),
};

/** The small moving picture (src-tauri/src/feed.rs). */
export const feedApi = {
  play: (path: string, at: number) => invoke<void>("feed_play", { path, at }),
  next: (after: number) => invoke<ArrayBuffer>("feed_next", { after }),
  set: (name: string, value: string | number | boolean) => invoke<void>("feed_set", { name, value }),
  stop: () => invoke<void>("feed_stop"),
};
