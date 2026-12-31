// Home your way: which rows show and in what order ("ui.home"), and titles hidden from the shelves without
// being deleted ("ui.hide.<titleId>").
import { useMemo, useSyncExternalStore } from "react";
import { getSetting, getSettings, setSetting } from "../ui/settings";

export type RowId = "continue" | "tv" | "list" | "favourites" | "anime" | "shows" | "movies";

export const ROWS: { id: RowId; label: string }[] = [
  { id: "continue", label: "Continue watching" },
  { id: "tv", label: "On TV" },
  { id: "list", label: "My List" },
  { id: "favourites", label: "Your favourites" },
  { id: "anime", label: "Anime" },
  { id: "shows", label: "Shows" },
  { id: "movies", label: "Movies" },
];

export interface Home {
  order: RowId[];
  off: RowId[];
}

/** What was saved, made whole: every row there is, each once, new ones in their usual place. */
export function wholeOrder(saved: readonly string[]): RowId[] {
  const known = ROWS.map((r) => r.id);
  const order = [...new Set(saved)].filter((id): id is RowId => (known as string[]).includes(id));
  known.forEach((id, i) => {
    if (order.includes(id)) return;
    // After the row it usually follows.
    const before = known.slice(0, i).reverse().find((k) => order.includes(k));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
  });
  return order;
}

/** `id` moved to just before or after the nearest row that's showing, that way. */
export function moved(order: RowId[], id: RowId, by: -1 | 1, showing: (id: RowId) => boolean): RowId[] {
  const at = order.indexOf(id);
  let to = at + by;
  while (to >= 0 && to < order.length && !showing(order[to])) to += by;
  if (to < 0 || to >= order.length) return order;
  const next = order.filter((r) => r !== id);
  next.splice(to, 0, id);
  return next;
}

interface Kept {
  home: Home;
  hidden: ReadonlySet<number>;
}

const HIDE = "ui.hide.";
let kept: Kept = { home: { order: wholeOrder([]), off: [] }, hidden: new Set() };
const listeners = new Set<() => void>();
let loading = false;

function change(next: Partial<Kept>) {
  kept = { ...kept, ...next };
  listeners.forEach((l) => l());
}

function load() {
  if (loading) return;
  loading = true;
  Promise.all([getSetting<Partial<Home>>("ui.home"), getSettings<boolean>(HIDE)]).then(([home, hidden]) =>
    change({
      home: { order: wholeOrder(home?.order ?? []), off: (home?.off ?? []).filter((id) => ROWS.some((r) => r.id === id)) },
      hidden: new Set(Object.keys(hidden).map((key) => Number(key.slice(HIDE.length)))),
    }),
  );
}

/** null: as it was at first. */
export function setHome(home: Home | null) {
  change({ home: home ?? { order: wholeOrder([]), off: [] } });
  setSetting("ui.home", home);
}

export function setHidden(titleId: number, on: boolean) {
  const hidden = new Set(kept.hidden);
  if (on) hidden.add(titleId);
  else hidden.delete(titleId);
  change({ hidden });
  setSetting(`${HIDE}${titleId}`, on || null);
}

function useKept() {
  load();
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => kept,
  );
}

export const useHome = () => useKept().home;
export const useHidden = () => useKept().hidden;

/** The titles on the shelves: all but the hidden ones. */
export function useShelf<T extends { id: number }>(titles: T[]) {
  const hidden = useHidden();
  return useMemo(() => (hidden.size === 0 ? titles : titles.filter((t) => !hidden.has(t.id))), [titles, hidden]);
}
