// Checks for the spoiler veil (what stays covered of an episode), films between the episodes they came out
// between, the look back after a long break, and starting a show over.
import { describe, expect, it, vi } from "vitest";
import type { FileRow, SeasonRow, TitleDetail, TitleSummary } from "./api";

vi.mock("../ui/settings", () => ({ getSetting: async () => null, getSettings: async () => ({}), setSetting: async () => {} }));
const { covered, coveredItem, FULL_VEIL, NO_VEIL } = await import("./veilRules");
const { canWatchAgain, filmsAfter, howLong, storySoFar, timeAround } = await import("./storyRules");

const season = (id: number, number: number | null) => ({ id, number }) as SeasonRow;
const ep = (id: number, seasonId: number, aired: string | null, extra: Partial<FileRow> = {}) =>
  ({ id, seasonId, role: "episode", episode: id, aired, seen: false, progress: null, filler: null, meta: null, ...extra }) as FileRow;
const film = (id: number, released: string | null) => ({ id, released, isMovie: true, name: `Film ${id}` }) as TitleSummary;
const watched = (updatedAt: number) => ({ progress: { position: 0, duration: 1400, watched: true, updatedAt }, seen: true });
const told = { meta: { description: "Something happened." } as FileRow["meta"] };

describe("the spoiler veil", () => {
  const e = (seen: boolean, stoppedAt = 0, role = "episode") => ({ role, seen, stoppedAt });
  it("covers what hasn't been watched, and never again after", () => {
    expect(covered(FULL_VEIL, e(false))).toEqual(FULL_VEIL);
    expect(covered(FULL_VEIL, e(true))).toEqual(NO_VEIL);
    expect(covered({ ...NO_VEIL, names: true }, e(false))).toEqual({ ...NO_VEIL, names: true });
    expect(covered(NO_VEIL, e(false))).toEqual(NO_VEIL);
  });
  it("keeps only the description covered once an episode is started", () => {
    expect(covered(FULL_VEIL, e(false, 29))).toEqual(FULL_VEIL);
    expect(covered(FULL_VEIL, e(false, 300))).toEqual({ pictures: false, names: false, texts: true });
  });
  it("leaves films and extras alone", () => {
    expect(covered(FULL_VEIL, e(false, 0, "movie"))).toEqual(NO_VEIL);
    expect(covered(FULL_VEIL, e(false, 0, "extra"))).toEqual(NO_VEIL);
  });
  it("only covers a picture that's the episode's own, and a name there is", () => {
    const item = { role: "episode", seen: false, resume: null, still: false, name: null };
    expect(coveredItem(FULL_VEIL, item)).toEqual({ pictures: false, names: false, texts: true });
    expect(coveredItem(FULL_VEIL, { ...item, still: true, name: "The End" })).toEqual(FULL_VEIL);
  });
});

describe("films between the episodes", () => {
  const seasons = [season(1, 1), season(2, 2), season(9, 0)];
  const files = [ep(1, 1, "2019-04-06"), ep(2, 1, "2019-09-28"), ep(3, 2, "2021-12-05"), ep(4, 2, "2022-02-13"), ep(90, 9, "2020-01-01")];
  const at = (list: TitleSummary[], f = files) => [...filmsAfter({ seasons, files: f }, list)].map(([id, films]) => [id, films.map((x) => x.id)]);
  it("puts a film after the last episode before it, whichever season", () => {
    expect(at([film(50, "2020-10-16")])).toEqual([[2, [50]]]);
    expect(at([film(50, "2022-01-10")])).toEqual([[3, [50]]]);
    expect(at([film(50, "2023-07-01")])).toEqual([[4, [50]]]);
  });
  it("keeps several in the order they came out", () => {
    expect(at([film(52, "2021-05-01"), film(51, "2020-10-16")])).toEqual([[2, [51, 52]]]);
  });
  it("says nothing when it isn't certain", () => {
    expect(at([film(50, null), film(51, "2020"), film(52, "2018-01-01")])).toEqual([]);
    // Years after the end.
    expect(at([film(50, "2025-01-01")])).toEqual([]);
    // The next episode's date isn't known, or the dates are out of order.
    expect(at([film(50, "2020-10-16")], [files[0], files[1], ep(3, 2, null), files[3]])).toEqual([]);
    expect(at([film(50, "2020-10-16")], [ep(1, 1, "2023-01-01"), files[1], files[2]])).toEqual([]);
  });
});

describe("the story so far", () => {
  const seasons = [season(1, 1)];
  const title = (files: FileRow[], upNext: TitleDetail["upNext"]) => ({ seasons, files, upNext, isMovie: false });
  it("tells the last four finished, never what's ahead", () => {
    const files = [1, 2, 3, 4, 5].map((n) => ep(n, 1, null, { ...watched(n * 100), ...told }));
    files.push(ep(6, 1, null, told), ep(7, 1, null, told));
    const story = storySoFar(title(files, { fileId: 6, mode: "next" }))!;
    expect(story.episodes.map((f) => f.id)).toEqual([2, 3, 4, 5]);
    expect([story.stopped, story.last]).toEqual([null, 500]);
    // Back at episode 3, with later ones watched before: only up to there.
    expect(storySoFar(title(files, { fileId: 3, mode: "resume" }))!.episodes.map((f) => f.id)).toEqual([1, 2]);
    expect(storySoFar(title(files, { fileId: 3, mode: "resume" }))!.stopped?.id).toBe(3);
  });
  it("isn't there without anything to tell", () => {
    expect(storySoFar(title([ep(1, 1, null, watched(1)), ep(2, 1, null, told)], { fileId: 2, mode: "next" }))).toBeNull();
    expect(storySoFar(title([ep(1, 1, null, told)], { fileId: 1, mode: "start" }))).toBeNull();
  });
  it("says how long it's been", () => {
    const days = (n: number) => howLong(n * 86400);
    expect([days(31), days(42), days(92), days(400), days(800)]).toEqual(["4 weeks", "6 weeks", "3 months", "over a year", "2 years"]);
  });
});

describe("watching a show again", () => {
  const show = (files: FileRow[], fillerChoice: TitleDetail["fillerChoice"] = null) => ({ isMovie: false, files, fillerChoice, upNext: { fileId: 1, mode: "start" as const } });
  it("takes every episode watched, skipped filler aside", () => {
    const done = [ep(1, 1, null, watched(1)), ep(2, 1, null, watched(2))];
    expect(canWatchAgain(show(done))).toBe(true);
    expect(canWatchAgain(show([...done, ep(3, 1, null)]))).toBe(false);
    expect(canWatchAgain(show([...done, ep(3, 1, null, { filler: "filler" })], "skip"))).toBe(true);
    expect(canWatchAgain({ ...show(done), isMovie: true })).toBe(false);
  });
  it("counts the times", () => {
    expect([timeAround(2), timeAround(3), timeAround(12)]).toEqual(["Second time around", "Third time around", "12th time around"]);
  });
});
