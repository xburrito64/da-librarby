// The spoiler veil: which episodes keep their picture, title and description covered until they've been
// watched. Set for everything ("ui.veil") or for one show ("ui.veil.<titleId>"). What it looks like is up
// to the theme (theme/base/veil.css); Veil.tsx draws it.
import { useMemo, useSyncExternalStore } from "react";
import { getSetting, getSettings, setSetting } from "../ui/settings";
import type { Progress } from "./api";

export interface Veil {
  pictures: boolean;
  names: boolean;
  texts: boolean;
}

export const NO_VEIL: Veil = { pictures: false, names: false, texts: false };
export const FULL_VEIL: Veil = { pictures: true, names: true, texts: true };

const KEY = "ui.veil";
const ASKED = "ui.veilAsked";

interface Kept {
  all: Veil;
  shows: Record<number, Veil>;
  /** The offer to turn it on was answered. */
  asked: boolean;
  loaded: boolean;
}

let kept: Kept = { all: NO_VEIL, shows: {}, asked: true, loaded: false };
const listeners = new Set<() => void>();
let loading = false;

function change(next: Partial<Kept>) {
  kept = { ...kept, ...next };
  listeners.forEach((l) => l());
}

function load() {
  if (loading) return;
  loading = true;
  Promise.all([getSettings<Veil>(`${KEY}.`), getSetting<Veil>(KEY), getSetting<boolean>(ASKED)]).then(([shows, all, asked]) =>
    change({ shows: Object.fromEntries(Object.entries(shows).map(([key, v]) => [Number(key.slice(KEY.length + 1)), v])), all: all ?? NO_VEIL, asked: !!asked, loaded: true }),
  );
}

export const isOn = (v: Veil) => v.pictures || v.names || v.texts;

export function setVeil(all: Veil) {
  change({ all, asked: true });
  setSetting(KEY, isOn(all) ? all : null);
  setSetting(ASKED, true);
}

/** For one show; null: like everywhere else. */
export function setShowVeil(titleId: number, veil: Veil | null) {
  const shows = { ...kept.shows };
  if (veil) shows[titleId] = veil;
  else delete shows[titleId];
  change({ shows, asked: true });
  setSetting(`${KEY}.${titleId}`, veil);
  setSetting(ASKED, true);
}

export function veilAnswered() {
  change({ asked: true });
  setSetting(ASKED, true);
}

export function useVeil() {
  load();
  const now = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => kept,
  );
  return useMemo(() => ({ ...now, of: (titleId: number) => now.shows[titleId] ?? now.all }), [now]);
}

/** What the veil needs to know about an episode. */
export interface Veilable {
  role: string;
  /** Watched before, ever. */
  seen: boolean;
  /** How far in it was stopped (seconds), if it was. */
  stoppedAt: number;
}

export const veilable = (f: { role: string; seen: boolean; progress: Progress | null }): Veilable => ({ role: f.role, seen: f.seen, stoppedAt: f.progress?.position ?? 0 });

/** What of an episode stays covered: all of it until it's started, its description until it's been
 *  watched (it may tell how it ends). Once watched, nothing, ever again. */
export function covered(veil: Veil, episode: Veilable): Veil {
  if (episode.role !== "episode" || episode.seen) return NO_VEIL;
  const started = episode.stoppedAt >= 30;
  return { pictures: veil.pictures && !started, names: veil.names && !started, texts: veil.texts };
}

/** It has a title that could give something away ("Episode 12" doesn't). */
export const hasName = (f: { name: string | null; meta?: { name: string | null } | null }) => !!(f.name ?? f.meta?.name);

/** The same for something played, or about to be (a card on Home, the player's next episode). */
export function coveredItem(veil: Veil, item: { role: string; seen: boolean; resume: number | null; still: boolean; name: string | null }): Veil {
  const hidden = covered(veil, { role: item.role, seen: item.seen, stoppedAt: item.resume ?? 0 });
  return { ...hidden, pictures: hidden.pictures && item.still, names: hidden.names && !!item.name };
}
