// Da Librarby TV's sums: what can be tested without a screen.
import type { Programme, TvChannel } from "./api";

/** What's on a channel at `now` (Unix time), and what comes after it. */
export function onNow(channel: TvChannel, now: number): { on: Programme; next: Programme | null } | null {
  if (channel.on.length === 0) return null;
  let i = channel.on.findIndex((p) => p.at + p.len > now);
  if (i < 0) i = channel.on.length - 1;
  return { on: channel.on[i], next: channel.on[i + 1] ?? null };
}

/** The channels to zap through: not put away, and with something on. */
export const showing = (channels: TvChannel[]) => channels.filter((c) => !c.off && c.on.length > 0);

/** How far apart the small picture and the big one are, and what to do about it: nothing, a little faster or
 *  slower, or jump there. */
export function follow(behind: number): { speed: number } | "jump" {
  const off = Math.abs(behind);
  if (off > 3) return "jump";
  if (off < 0.08) return { speed: 1 };
  return { speed: 1 + Math.sign(behind) * Math.min(0.25, 0.04 + off * 0.15) };
}

/** Of a picture `shape` wide per high in a screen of nearly the same shape, the edges are left out; otherwise it
 *  gets black bars. */
export const fills = (screen: number, picture: number) => Math.abs(screen / picture - 1) < 0.12;

/** What's kept from one start to the next, made whole. Switched on it stays only until the app closes: it starts off,
 *  until somebody turns it on. */
export interface TvState {
  channel: string | null;
  on: boolean;
  volume: number;
  muted: boolean;
}
export function wholeState(saved: Partial<TvState> | null | undefined): TvState {
  const v = saved?.volume;
  return {
    channel: typeof saved?.channel === "string" ? saved.channel : null,
    on: false,
    volume: typeof v === "number" && v >= 0 && v <= 100 ? Math.round(v) : 70,
    muted: saved?.muted === true,
  };
}
