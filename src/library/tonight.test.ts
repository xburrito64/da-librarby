// Checks for "What shall we watch?" (which cards, and why), the cover pages' filters and Home's rows.
import { describe, expect, it } from "vitest";
import type { TitleSummary } from "./api";
import { moved, wholeOrder } from "./homeRules";
import { decadeOf, FILM_LENGTHS, longAgo, statusOf, unseenBefore } from "./titleRules";
import { endsAt, fitsWishes, inSeason, moodsFor, suggest } from "./tonightRules";

const DAY = 24 * 60 * 60;
const NOW = 1_800_000_000;
let nextId = 1;
const title = (t: Partial<TitleSummary>): TitleSummary => ({
  id: nextId++, libraryId: 1, kind: "shows", parentId: null, isMovie: false, name: `Title ${nextId}`, year: 2010, online: true, seasons: 1, episodes: 12, movies: 0,
  extras: 0, thumb: null, color: null, matched: true, genres: [], banner: null, score: null, watched: 0, round: null, released: null, skipped: 0, newCount: 0, isNew: false,
  addedAt: NOW - 5 * DAY, lastWatched: null, listedAt: null, started: 0, partway: null, studio: null, collectionId: null, parentName: null, tmdbMovieId: null, rating: null,
  minutes: null, ...t,
});
const film = (t: Partial<TitleSummary>) => title({ kind: "movies", isMovie: true, episodes: 0, movies: 1, seasons: 0, ...t });
const none = { length: null, mood: null };
const deal = (titles: TitleSummary[], random = 0.3, wishes: Parameters<typeof suggest>[1] = none, shown?: Set<number>) =>
  suggest(titles, wishes, { now: NOW, rated: (s) => `${s / 10}`, random: () => random, shown });

describe("the three cards", () => {
  it("are one you're in, one you've never started, and a surprise of another kind", () => {
    const titles = [title({ watched: 3, lastWatched: NOW - DAY }), title({}), title({}), title({}), film({})];
    for (const random of [0, 0.3, 0.6, 0.99]) {
      const cards = deal(titles, random);
      expect(cards.map((c) => c.slot)).toEqual(["going", "fresh", "surprise"]);
      expect(new Set(cards.map((c) => c.title.id)).size).toBe(3);
      expect(new Set(cards.map((c) => c.title.kind)).size).toBe(2);
    }
  });

  it("never come from a drive that isn't connected", () => {
    const cards = deal([title({ online: false }), title({ online: false, watched: 2 }), title({ name: "Here" })]);
    expect(cards.map((c) => c.title.name)).toEqual(["Here"]);
  });

  it("are others the next time, until there's nothing else", () => {
    const titles = Array.from({ length: 7 }, () => title({}));
    const first = deal(titles);
    const second = deal(titles, 0.3, none, new Set(first.map((c) => c.title.id)));
    expect(second.some((c) => first.some((f) => f.title.id === c.title.id))).toBe(false);
    expect(deal(titles, 0.3, none, new Set(titles.map((t) => t.id)))).toHaveLength(3);
  });

  it("are still three when nearly everything's been dealt, or watched", () => {
    const films = [film({}), film({}), film({}), film({}), film({ watched: 1, lastWatched: NOW }), film({ watched: 1, lastWatched: NOW }), film({ watched: 1, lastWatched: NOW })];
    const shown = new Set(films.slice(0, 3).map((t) => t.id));
    const cards = deal(films, 0.3, none, shown);
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.title.id)).toContain(films[3].id);
  });

  it("know what time of the year it is, and don't say the same thing twice", () => {
    const at = (month: number) => new Date(2026, month, 12).getTime() / 1000;
    const carol = film({ name: "A Christmas Carol" });
    expect(inSeason(carol, at(11))).toBe("'Tis the season");
    expect(inSeason(carol, at(6))).toBeNull();
    expect(inSeason(film({ genres: ["Horror"] }), at(9))).toBe("It's October, after all");
    const short = Array.from({ length: 3 }, () => film({ minutes: 70 }));
    expect(new Set(deal(short).map((c) => c.why)).size).toBe(3);
  });

  it("don't start in the middle of a series", () => {
    const one = film({ name: "Ring", collectionId: 5, released: "2001-01-01" });
    const two = film({ name: "Ring Two", collectionId: 5, released: "2002-01-01" });
    const naruto = title({ name: "Naruto" });
    const shippuden = title({ name: "Naruto Shippuden" });
    const all = [one, two, naruto, shippuden];
    expect(unseenBefore(two, all)).toEqual([one]);
    expect(unseenBefore(shippuden, all)).toEqual([naruto]);
    for (const random of [0, 0.5, 0.99]) expect(deal(all, random).map((c) => c.title.name).sort()).toEqual(["Naruto", "Ring"]);
  });

  it("say why", () => {
    const why = (t: TitleSummary, others: TitleSummary[] = []) => deal([t, ...others.map((o) => ({ ...o, online: false }))])[0].why;
    expect(why(title({ watched: 11 }))).toBe("One episode left. Just one");
    expect(why(title({ watched: 10 }))).toBe("Only 2 episodes to go");
    expect(why(title({ watched: 2, lastWatched: NOW - 40 * DAY }))).toBe("You left off 6 weeks ago");
    expect(why(film({ started: 1, partway: 0.5, minutes: 90 }))).toBe("You stopped with 45 minutes to go");
    expect(why(title({ listedAt: NOW - DAY }))).toBe("You put it on your list");
    const loved = film({ name: "Ponyo", rating: 90, watched: 1, studio: "Ghibli" });
    expect(why(film({ studio: "Ghibli" }), [loved])).toBe("From the makers of Ponyo");
    expect(why(film({ collectionId: 3 }), [{ ...loved, collectionId: 3 }])).toBe("You gave Ponyo 9");
    expect(why(film({ minutes: 70 }))).toBe("Only 70 minutes long");
  });

  it("bring back a favourite only after a good while", () => {
    const loved = (days: number) => film({ watched: 1, rating: 90, lastWatched: NOW - days * DAY });
    expect(deal([loved(30)])).toEqual([]);
    expect(deal([loved(200)])[0].why).toBe("You gave it 9. That was 7 months ago");
  });
});

describe("wishes", () => {
  it("one episode, a film, all evening", () => {
    const fits = (t: TitleSummary) => (["episode", "film", "evening"] as const).filter((length) => fitsWishes(t, { length, mood: null }));
    expect(fits(title({}))).toEqual(["episode", "evening"]);
    expect(fits(title({ watched: 10 }))).toEqual(["episode"]);
    expect(fits(film({ minutes: 120 }))).toEqual(["film"]);
    expect(fits(film({ minutes: 25 }))).toEqual(["episode", "film"]);
  });

  it("only moods there's something for", () => {
    const comedies = Array.from({ length: 3 }, () => title({ genres: ["Comedy"] }));
    expect(moodsFor([...comedies, title({ genres: ["Horror"] })]).map((m) => m.id)).toEqual(["funny"]);
  });

  it("know when it's over", () => {
    expect(endsAt(60, new Date(2026, 0, 5, 22, 30)).beforeMidnight).toBe(true);
    expect(endsAt(120, new Date(2026, 0, 5, 22, 30)).beforeMidnight).toBe(false);
    expect(endsAt(30, new Date(2026, 0, 5, 14, 0)).beforeMidnight).toBe(false);
  });
});

describe("filters", () => {
  it("length, decade, not seen for ages", () => {
    const of = (minutes: number | null) => FILM_LENGTHS.filter((l) => l.fits(film({ minutes }))).map((l) => l.id);
    expect([of(89), of(90), of(120), of(121), of(null)]).toEqual([["short"], ["normal"], ["normal"], ["long"], []]);
    expect(decadeOf(title({ year: 1999 }))).toBe(1990);
    expect(longAgo(film({ watched: 1, lastWatched: NOW - 200 * DAY }), NOW)).toBe(true);
    expect(longAgo(title({ watched: 3, lastWatched: NOW - 200 * DAY }), NOW)).toBe(false);
    expect(statusOf(title({ round: 2 }))).toBe("started");
  });
});

describe("Home's rows", () => {
  it("are all there, whatever was saved", () => {
    expect(wholeOrder([])).toEqual(["continue", "list", "favourites", "anime", "shows", "movies"]);
    // ("tv" was a row once.)
    expect(wholeOrder(["movies", "tv", "continue", "movies"])).toEqual(["movies", "continue", "list", "favourites", "anime", "shows"]);
  });

  it("move past the ones that aren't showing", () => {
    const showing = (id: string) => id !== "list" && id !== "favourites";
    expect(moved(wholeOrder([]), "anime", -1, showing).slice(0, 2)).toEqual(["anime", "continue"]);
    expect(moved(wholeOrder([]), "continue", -1, showing)).toEqual(wholeOrder([]));
  });
});
