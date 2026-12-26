// "You fell asleep here": what played while nobody was there, kept until it's answered (in the player, or
// on Home when the app was closed in the meantime), and taking it back.
import { watch, type Slept } from "../library/api";
import { getSetting, setSetting } from "../ui/settings";

export interface Sitting {
  titleId: number;
  titleName: string;
  /** The last file somebody was there for, and where in it. */
  fileId: number;
  /** "S1E12", or its name. */
  where: string;
  time: number;
  slept: Slept[];
  /** When (ms). */
  at: number;
}

const SETTING = "ui.sitting";
/** After this long nobody wants to go back there. */
const KEEP_MS = 3 * 86_400_000;

export const loadSitting = () => getSetting<Sitting>(SETTING).then((s) => (s && Date.now() - s.at < KEEP_MS ? s : null));
export const saveSitting = (s: Sitting | null) => setSetting(SETTING, s);

/** Openings that were taken back: the player doesn't write anything more down for them. */
const forgotten = new Set<number>();
export const isForgotten = (session: number) => forgotten.has(session);

/** Everything that played to an empty room is unwatched again, and the last file stopped where it was seen. */
export async function goBackTo(s: Sitting) {
  for (const f of s.slept) forgotten.add(f.session);
  await watch.undo(s.slept);
  await saveSitting(null);
}
