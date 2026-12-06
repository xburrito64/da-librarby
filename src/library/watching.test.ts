// Checks for what the show page and player decide from watch history: what Play starts, what
// counts as stopped part-way, how long is left, and how episodes are labelled.
import { describe, expect, it } from "vitest";
import {
  canResume,
  describe as describeTitle,
  episodeCode,
  guessKind,
  itemCode,
  itemName,
  sortName,
  timeLeft,
  upNext,
  type FileRow,
  type PlayItem,
  type Progress,
  type SeasonRow,
  type TitleDetail,
  type TitleSummary,
} from "./api";

const progress = (position: number, duration: number, watched = false, updatedAt = 1): Progress => ({ position, duration, watched, updatedAt });

let nextId = 1;
function episode(seasonId: number | null, n: number, p: Progress | null = null, extra: Partial<FileRow> = {}): FileRow {
  return {
    id: nextId++,
    path: `D:/Anime/Show/S${seasonId}/E${n}.mkv`,
    role: "episode",
    extraGroup: null,
    extraMovie: false,
    seasonId,
    episode: n,
    episodeEnd: null,
    name: null,
    year: null,
    size: 1,
    meta: null,
    providerEpisode: null,
    progress: p,
    isNew: false,
    addedAt: 0,
    aired: null,
    rating: null,
    ...extra,
  };
}

const season = (id: number, number: number | null): SeasonRow => ({ id, number, label: number === 0 ? "Specials" : `Season ${number}`, meta: null, rating: null });

function show(seasons: SeasonRow[], files: FileRow[], isMovie = false): TitleDetail {
  return { id: 1, kind: "anime", name: "Show", year: 2020, isMovie, folder: "D:/Anime/Show", meta: null, seasons, files, listedAt: null, parentId: null, parentName: null, rating: null };
}

describe("canResume (stopped part-way, worth picking up)", () => {
  it("needs at least 30 seconds watched", () => {
    expect(canResume(progress(29, 1400))).toBe(false);
    expect(canResume(progress(30, 1400))).toBe(true);
  });
  it("is over once 90% is watched", () => {
    expect(canResume(progress(1259, 1400))).toBe(true);
    expect(canResume(progress(1260, 1400))).toBe(false);
  });
  it("works when the length isn't known", () => {
    expect(canResume(progress(600, 0))).toBe(true);
  });
  it("is false with no history", () => {
    expect(canResume(null)).toBe(false);
    expect(canResume(undefined)).toBe(false);
  });
});

describe("upNext (what the big Play button starts)", () => {
  it("starts at the first episode of a show not started", () => {
    const files = [episode(1, 1), episode(1, 2)];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[0], mode: "start" });
  });

  it("resumes the episode stopped part-way", () => {
    const files = [episode(1, 1, progress(1400, 1400, true, 1)), episode(1, 2, progress(300, 1400, false, 2)), episode(1, 3)];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[1], mode: "resume" });
  });

  it("goes on to the next unwatched episode after the last one finished", () => {
    const files = [episode(1, 1, progress(1400, 1400, true, 1)), episode(1, 2, progress(1400, 1400, true, 2)), episode(1, 3)];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[2], mode: "next" });
  });

  it("crosses into the next season", () => {
    const files = [episode(1, 1, progress(1400, 1400, true)), episode(2, 1)];
    expect(upNext(show([season(1, 1), season(2, 2)], files))).toEqual({ file: files[1], mode: "next" });
  });

  it("follows the most recent episode, not the furthest", () => {
    // Went back to re-watch episode 1 after finishing episode 3: carries on from episode 2.
    const files = [episode(1, 1, progress(1400, 1400, true, 5)), episode(1, 2, progress(1400, 1400, true, 1)), episode(1, 3, progress(1400, 1400, true, 2)), episode(1, 4)];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[3], mode: "next" });
  });

  it("keeps an episode opened and left within moments as the one up next", () => {
    const files = [episode(1, 1, progress(1400, 1400, true, 1)), episode(1, 2, progress(5, 1400, false, 2)), episode(1, 3)];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[1], mode: "next" });
  });

  it("starts over when everything is watched", () => {
    const files = [episode(1, 1, progress(1400, 1400, true, 1)), episode(1, 2, progress(1400, 1400, true, 2))];
    expect(upNext(show([season(1, 1)], files))).toEqual({ file: files[0], mode: "start" });
  });

  it("leaves specials out of the order", () => {
    const special = episode(10, 1);
    const files = [special, episode(11, 1)];
    expect(upNext(show([season(10, 0), season(11, 1)], files))?.file).toBe(files[1]);
  });

  it("plays a movie's own file", () => {
    const movie = episode(null, 0, null, { role: "movie", episode: null });
    expect(upNext(show([], [movie], true))).toEqual({ file: movie, mode: "start" });
  });

  it("has nothing for a title with no episodes or movie", () => {
    expect(upNext(show([], []))).toBeNull();
  });
});

describe("timeLeft (the season card's and the show page's \"about … left\")", () => {
  const length = (f: FileRow) => (f.episode === 99 ? 0 : 1440);

  it("adds up the episodes not watched yet", () => {
    expect(timeLeft([episode(1, 1), episode(1, 2)], length)).toBe(2880);
  });

  it("leaves out watched episodes", () => {
    expect(timeLeft([episode(1, 1, progress(1440, 1440, true)), episode(1, 2)], length)).toBe(1440);
  });

  it("takes off what's been seen of one stopped part-way", () => {
    expect(timeLeft([episode(1, 1, progress(400, 1440)), episode(1, 2)], length)).toBe(1040 + 1440);
  });

  it("counts an episode whose length isn't known yet as long as the others", () => {
    expect(timeLeft([episode(1, 1), episode(1, 99)], length)).toBe(2880);
  });

  it("is nothing when all is watched", () => {
    expect(timeLeft([episode(1, 1, progress(1440, 1440, true))], length)).toBe(0);
  });
});

describe("labels", () => {
  it("writes episode codes", () => {
    expect(episodeCode(episode(1, 3), 1)).toBe("S1E3");
    expect(episodeCode(episode(1, 58), null)).toBe("E58");
    expect(episodeCode(episode(1, 1, null, { episodeEnd: 3 }), 2)).toBe("S2E1-3");
    expect(episodeCode(episode(1, 5), 0)).toBe("E5");
    expect(episodeCode(episode(1, 0, null, { episode: null }), 1)).toBe("");
  });

  const item = (extra: Partial<PlayItem>): PlayItem => ({
    fileId: 1, titleId: 1, titleName: "Show", path: "D:/Anime/Show/file.mkv", role: "episode", seasonNumber: 1, episode: 3,
    episodeEnd: null, name: null, image: null, resume: null, duration: null, ...extra,
  });

  it("names what the player plays, never empty", () => {
    expect(itemCode(item({}))).toBe("S1E3");
    expect(itemCode(item({ role: "movie" }))).toBe("");
    expect(itemName(item({ name: "Assassin's Bullet" }))).toBe("Assassin's Bullet");
    expect(itemName(item({}))).toBe("Episode 3");
    expect(itemName(item({ role: "movie", episode: null }))).toBe("Show");
    expect(itemName(item({ role: "extra", episode: null }))).toBe("file.mkv");
  });

  it("sorts names without a leading The / A", () => {
    expect(sortName("The Last of Us")).toBe("last of us");
    expect(sortName("A Silent Voice")).toBe("silent voice");
    expect(sortName("Anohana")).toBe("anohana");
  });

  it("guesses a library's kind from its folder name", () => {
    expect(guessKind("F:\\Anime")).toBe("anime");
    expect(guessKind("D:/Mobies/")).toBe("movies");
    expect(guessKind("H:\\Films")).toBe("movies");
    expect(guessKind("H:\\Cartoons")).toBe("shows");
  });

  it("describes a title on its cover", () => {
    const t = { year: 2019, isMovie: false, parentName: null, seasons: 3, episodes: 59, movies: 0, online: true } as TitleSummary;
    expect(describeTitle(t)).toBe("2019 · 3 seasons · 59 episodes");
    expect(describeTitle({ ...t, seasons: 1, episodes: 1, online: false })).toBe("2019 · 1 episode · drive offline");
    expect(describeTitle({ ...t, isMovie: true, parentName: "Naruto" })).toBe("2019 · Naruto");
  });
});
