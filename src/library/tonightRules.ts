// "What shall we watch?": which three cards are dealt, and the reason on each. One you're in the middle
// of, one you've never started, one surprise. No drawing here, so it can be tested (tonight.test.ts);
// Tonight.tsx shows them.
import { tabOf, type TitleSummary } from "./api";
import { howLong } from "./storyRules";
import { partsOf, statusOf, unseenBefore } from "./titleRules";

export type Slot = "going" | "fresh" | "surprise";
export type HowLong = "episode" | "film" | "evening";
export type Mood = "funny" | "exciting" | "cosy" | "spooky" | "moving";

export interface Suggestion {
  title: TitleSummary;
  slot: Slot;
  why: string;
}

export interface Wishes {
  length: HowLong | null;
  mood: Mood | null;
}

export const LENGTHS: { id: HowLong; label: string }[] = [
  { id: "episode", label: "One episode" },
  { id: "film", label: "A film" },
  { id: "evening", label: "All evening" },
];

export const MOODS: { id: Mood; label: string; genres: string[] }[] = [
  { id: "funny", label: "Funny", genres: ["comedy"] },
  { id: "exciting", label: "Exciting", genres: ["action", "adventure", "action & adventure", "thriller", "war", "sports", "mecha"] },
  { id: "cosy", label: "Cosy", genres: ["slice of life", "family", "kids", "music", "romance"] },
  { id: "spooky", label: "Spooky", genres: ["horror", "supernatural", "mystery"] },
  { id: "moving", label: "Moving", genres: ["drama", "psychological"] },
];

const DAY = 24 * 60 * 60;
/** Rated this or better, it's one you love. */
const LOVED = 80;
/** A favourite can come back after this long. */
const REST = 120 * DAY;

const left = (t: TitleSummary) => partsOf(t) - t.watched;

export function fitsWishes(t: TitleSummary, { length, mood }: Wishes) {
  if (length === "film" && !t.isMovie) return false;
  if (length === "episode" && t.isMovie && !(t.minutes != null && t.minutes <= 45)) return false;
  if (length === "evening" && (t.isMovie || (statusOf(t) !== "finished" && left(t) < 4))) return false;
  const genres = MOODS.find((m) => m.id === mood)?.genres;
  return !genres || t.genres.some((g) => genres.includes(g.toLowerCase()));
}

/** The moods there's enough of here to be worth asking for. */
export const moodsFor = (titles: TitleSummary[]) => MOODS.filter((m) => titles.filter((t) => t.online && fitsWishes(t, { length: null, mood: m.id })).length >= 3);

interface Context {
  all: TitleSummary[];
  /** Seconds. */
  now: number;
  /** A rating in the style it's shown in: "a 9", "4½ stars". */
  rated: (score: number) => string;
}

const month = (at: number) => new Date(at * 1000).toLocaleDateString("en-GB", { month: "long" });

/** Something watched and loved that this one's like: its series, its makers, or most of its genres. */
function likeLoved(t: TitleSummary, all: TitleSummary[]) {
  const loved = all.filter((o) => o.id !== t.id && o.rating != null && o.rating >= LOVED).sort((a, b) => b.rating! - a.rating!);
  const series = loved.find((o) => t.collectionId != null && o.collectionId === t.collectionId);
  if (series) return { by: "series" as const, title: series };
  const makers = loved.find((o) => t.studio && o.studio?.toLowerCase() === t.studio.toLowerCase());
  if (makers) return { by: "makers" as const, title: makers };
  // (Most of the genres of both, not just a few they happen to share: half of all anime is "Action".)
  const shared = (o: TitleSummary) => o.genres.filter((g) => t.genres.includes(g)).length;
  const alike = loved
    .filter((o) => o.kind === t.kind && shared(o) >= 3 && shared(o) / (o.genres.length + t.genres.length - shared(o)) >= 0.6)
    .sort((a, b) => shared(b) - shared(a));
  return alike.length > 0 ? { by: "genres" as const, title: alike[0] } : null;
}

function whyGoing(t: TitleSummary, { now }: Context) {
  const n = left(t);
  if (t.isMovie) {
    if (t.partway != null && t.minutes) return `You stopped with ${Math.max(1, Math.round(t.minutes * (1 - t.partway)))} minutes to go`;
    return "You stopped in the middle of it";
  }
  if (n === 1) return "One episode left. Just one";
  if (n <= 3) return `Only ${n} episodes to go`;
  const away = t.lastWatched == null ? 0 : now - t.lastWatched;
  if (away > 14 * DAY) return `You left off ${howLong(away)} ago`;
  if (t.watched === 0) return "You've only just started it";
  if (t.watched >= partsOf(t) / 2) return `More than halfway: ${t.watched} of ${partsOf(t)}`;
  return `You're ${t.watched} episode${t.watched === 1 ? "" : "s"} in`;
}

/** What's in season: Christmas from December to the sixth of January, and spooky things in October. */
export function inSeason(t: TitleSummary, now: number) {
  const date = new Date(now * 1000);
  const month = date.getMonth();
  if ((month === 11 || (month === 0 && date.getDate() <= 6)) && /christmas|santa|\bxmas\b|snowed in|winter/i.test(t.name)) return "'Tis the season";
  if (month === 9 && (/halloween|witch|ghost|nightmare/i.test(t.name) || t.genres.some((g) => g.toLowerCase() === "horror"))) return "It's October, after all";
  return null;
}

const NEVER = "You've never opened this one";

/** Why one that's never been started. The good reasons in order; of the lesser ones any, so it isn't always
 *  the same one. `said`: reasons on the other cards, not to be said again. */
function whyFresh(t: TitleSummary, { all, now, rated }: Context, said: string[], random: () => number) {
  const good: (string | null | false | undefined)[] = [];
  const like = likeLoved(t, all);
  if (t.listedAt != null) good.push(now - t.listedAt > 20 * DAY ? `On your list since ${month(t.listedAt)}` : "You put it on your list");
  good.push(inSeason(t, now));
  if (like?.by === "series") good.push(`You gave ${like.title.name} ${rated(like.title.rating!)}`);
  if (like?.by === "makers") good.push(`From the makers of ${like.title.name}`);
  if (t.isNew) good.push("New here, and still wrapped");
  const lesser = [
    like?.by === "genres" && `If you liked ${like.title.name}`,
    t.isMovie && t.minutes != null && t.minutes < 85 && `Only ${t.minutes} minutes long`,
    t.score != null && t.score >= 80 && `${t.score}% of people liked it`,
    !t.isMovie && t.episodes > 1 && t.episodes <= 13 && `Short: ${t.episodes} episodes, start to finish`,
    t.year != null && t.year < 1990 && `From ${t.year}. Older than most of this shelf`,
    now - t.addedAt > 60 * DAY && `Waiting here for ${howLong(now - t.addedAt)}`,
  ].filter((w): w is string => !!w);
  // (Turned round to start anywhere.)
  const from = Math.floor(random() * lesser.length);
  const could = [...good, ...lesser.slice(from), ...lesser.slice(0, from)].filter((w): w is string => !!w);
  return could.find((w) => !said.includes(w)) ?? null;
}

function whySurprise(t: TitleSummary, context: Context, said: string[], random: () => number) {
  const { now, rated } = context;
  if (statusOf(t) === "finished" && t.lastWatched != null) return inSeason(t, now) ?? `You gave it ${rated(t.rating!)}. That was ${howLong(now - t.lastWatched)} ago`;
  if (statusOf(t) === "started") return whyGoing(t, context);
  const blindly = "Drawn blindly from the whole shelf";
  return whyFresh(t, context, said, random) ?? (said.includes(blindly) ? NEVER : blindly);
}

/** One at random, the ones with more weight more often. */
function draw<T>(from: { item: T; weight: number }[], random: () => number): T | null {
  const sum = from.reduce((n, f) => n + f.weight, 0);
  let at = random() * sum;
  for (const f of from) {
    at -= f.weight;
    if (at < 0) return f.item;
  }
  return from.length > 0 ? from[from.length - 1].item : null;
}

/** Three suggestions (fewer when there's hardly anything that fits): never the same twice, and not all
 *  three anime, or all three films, if it can be helped. `shown`: dealt before, not again. */
export function suggest(
  titles: TitleSummary[],
  wishes: Wishes,
  options: { now: number; rated: (score: number) => string; shown?: Set<number>; random?: () => number },
): Suggestion[] {
  const { now, rated, shown = new Set<number>(), random = Math.random } = options;
  const context: Context = { all: titles, now, rated };
  // (The middle of a series is no place to start.)
  const fresh = (t: TitleSummary) => statusOf(t) === "unstarted" && unseenBefore(t, titles).length === 0;
  const again = (t: TitleSummary) => statusOf(t) === "finished" && t.rating != null && t.rating >= LOVED && t.lastWatched != null && now - t.lastWatched > REST;
  // (What's on a drive that isn't connected can't be watched.)
  const pool = titles.filter((t) => t.online && fitsWishes(t, wishes) && (statusOf(t) === "started" || fresh(t) || again(t)));
  const dealt: Suggestion[] = [];
  const said = () => dealt.map((d) => d.why);
  /** What's left of `which`: what wasn't dealt before, or once that's run out, all of it again. */
  const rest = (which: (t: TitleSummary) => boolean) => {
    const left = pool.filter((t) => which(t) && !dealt.some((d) => d.title.id === t.id));
    const unseen = left.filter((t) => !shown.has(t.id));
    return unseen.length > 0 ? unseen : left;
  };

  const going = draw(
    rest((t) => statusOf(t) === "started").map((item) => ({ item, weight: 1 / (1 + (now - (item.lastWatched ?? 0)) / (10 * DAY)) + (left(item) <= 3 ? 0.4 : 0) })),
    random,
  );
  if (going) dealt.push({ title: going, slot: "going", why: whyGoing(going, context) });

  const started = draw(
    rest(fresh).map((item) => {
        const like = likeLoved(item, titles)?.by;
        return { item, weight: 1 + (item.listedAt != null ? 6 : 0) + (inSeason(item, now) ? 3 : 0) + (like === "series" ? 4 : like === "makers" ? 2 : like ? 1 : 0) + (item.isNew ? 1 : 0) + Math.max(0, (item.score ?? 60) - 60) / 20 };
      }),
    random,
  );
  if (started) dealt.push({ title: started, slot: "fresh", why: whyFresh(started, context, said(), random) ?? NEVER });

  while (dealt.length < 3) {
    const kinds = new Set(dealt.map((d) => tabOf(d.title)));
    const could = (t: TitleSummary) => fresh(t) || again(t);
    const other = dealt.length === 2 && kinds.size === 1 ? rest((t) => could(t) && !kinds.has(tabOf(t))) : rest(could);
    const list = [other, rest(could), rest(() => true)].find((l) => l.length > 0) ?? [];
    const surprise = draw(
      list.map((item) => ({ item, weight: inSeason(item, now) ? 3 : 1 })),
      random,
    );
    if (!surprise) break;
    dealt.push({ title: surprise, slot: "surprise", why: whySurprise(surprise, context, said(), random) });
  }
  return dealt;
}

/** "Ends at 23:10", and whether that's still today. */
export function endsAt(minutes: number, now: Date) {
  const end = new Date(now.getTime() + minutes * 60_000);
  const time = end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return { time, beforeMidnight: now.getHours() >= 20 && end.getDate() === now.getDate() };
}
