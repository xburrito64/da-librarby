// @vitest-environment happy-dom
// Checks the text "Copy for Grimoire" puts on the clipboard. Grimoire reads exactly this shape, so
// a change here must be matched there (see SPEC §13).
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FileInfo, FileRow, TitleDetail, TitleSummary } from "./api";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...args: unknown[]) => invoke(...args) }));

const titles: TitleSummary[] = [];
const details = new Map<number, TitleDetail>();
const infos = new Map<string, FileInfo>();
vi.mock("./api", () => ({
  library: {
    titles: async () => titles,
    title: async (id: number) => details.get(id) ?? null,
  },
  fileInfo: {
    get: async (path: string) => infos.get(path) ?? null,
    onReady: async () => () => {},
  },
}));

const { copiedText, copyForGrimoire } = await import("./grimoire");

const file = (id: number, path: string, extra: Partial<FileRow> = {}): FileRow => ({
  id, path, role: "episode", extraGroup: null, extraMovie: false, seasonId: 1, episode: id, episodeEnd: null, name: `Episode ${id}`,
  year: null, size: 1_000_000 * id, meta: null, providerEpisode: null, progress: null, seen: false, isNew: false, addedAt: 0, aired: null, rating: null, filler: null, fillerByHand: false, ...extra,
});

function addTitle(summary: Partial<TitleSummary>, detail: Partial<TitleDetail>) {
  const id = titles.length + 1;
  titles.push({ id, name: "?", online: true, parentId: null, ...summary } as TitleSummary);
  details.set(id, { id, kind: "anime", name: "?", year: null, isMovie: false, folder: "", meta: null, seasons: [], files: [], listedAt: null, parentId: null, parentName: null, rating: null, upNext: null, round: null, fillerChoice: null, fillerAhead: null, historyOffer: null, people: null, ...detail });
  return id;
}

beforeEach(() => {
  titles.length = 0;
  details.clear();
  infos.clear();
  invoke.mockReset();
  invoke.mockImplementation(async (cmd: string) => (cmd === "drive_labels" ? { "F:": "TOSHIBA EXT" } : undefined));
});

describe("Copy for Grimoire", () => {
  it("copies titles, their files and what's in them, in the shape Grimoire reads", async () => {
    // Frieren's drive isn't plugged in: its files go out without being opened (one was read before).
    const show = addTitle(
      { name: "Frieren", online: false },
      {
        name: "Frieren", year: 2023, kind: "anime",
        seasons: [{ id: 1, number: 1, label: "Season 1", meta: null, rating: null }],
        files: [file(1, "F:\\Anime\\Frieren\\01.mkv"), file(2, "F:\\Anime\\Frieren\\02.mkv")],
      },
    );
    addTitle(
      { name: "Frieren Movie", parentId: show },
      {
        name: "Frieren Movie", year: 2024, kind: "anime", isMovie: true, parentName: "Frieren",
        meta: { extra: { originalLanguage: "ja" } } as unknown as TitleDetail["meta"],
        files: [file(3, "F:\\Anime\\Frieren\\Movie.mkv", { role: "movie", seasonId: null, episode: null, name: null })],
      },
    );
    infos.set("F:\\Anime\\Frieren\\Movie.mkv", { width: 3840, height: 2160, videoCodec: "hevc", bitDepth: 10, hdr: true, audio: [] } as unknown as FileInfo);
    addTitle({ name: "Something Else" }, { name: "Something Else", files: [file(4, "D:\\Shows\\x.mkv")] });
    infos.set("F:\\Anime\\Frieren\\01.mkv", {
      width: 1920, height: 1080, videoCodec: "hevc", bitDepth: 10, hdr: false,
      audio: [{ codec: "eac3", channels: 6, profile: null, lang: "jpn", title: null, default: true }],
    } as unknown as FileInfo);

    const result = await copyForGrimoire([show]);

    expect(result).toEqual({ titles: 2, files: 3, unread: 1 });
    expect(invoke).toHaveBeenCalledWith("drive_labels", { letters: ["F:"] });
    const [cmd, { text }] = invoke.mock.calls.find(([c]) => c === "copy_text")!;
    expect(cmd).toBe("copy_text");
    const out = JSON.parse(text);
    expect(out).toMatchObject({ app: "Da Librarby", for: "Grimoire", version: 1, drives: { "F:": "TOSHIBA EXT" } });
    expect(typeof out.made).toBe("string");
    expect(out.library).toEqual(["Frieren", "Frieren Movie", "Something Else"]);
    expect(out.titles.map((t: { name: string }) => t.name)).toEqual(["Frieren", "Frieren Movie"]);
    expect(out.titles[1]).toMatchObject({ movie: true, partOf: "Frieren", language: "ja", year: 2024 });
    expect(out.titles[1].files[0]).toMatchObject({ role: "movie", read: true, width: 3840, hdr: true });
    expect(out.titles[0].files[0]).toEqual({
      role: "episode", season: 1, seasonName: "Season 1", episode: 1, episodeEnd: null, name: "Episode 1", extraGroup: null,
      drive: "F:", bytes: 1_000_000, read: true, width: 1920, height: 1080, codec: "hevc", bitDepth: 10, hdr: false,
      audio: [{ codec: "eac3", channels: 6, profile: null, lang: "jpn", title: null, default: true }],
    });
    // A file that couldn't be read still goes out, with its size and drive.
    expect(out.titles[0].files[1]).toMatchObject({ read: false, bytes: 2_000_000, drive: "F:", codec: null, audio: [] });
  });

  it("says how it went", () => {
    expect(copiedText({ titles: 1, files: 1, unread: 0 })).toBe("Copied for Grimoire: 1 title, 1 file. Paste it on Grimoire's Torrented page.");
    expect(copiedText({ titles: 2, files: 24, unread: 3 })).toBe(
      "Copied for Grimoire: 2 titles, 24 files (3 couldn't be read: is their drive plugged in?). Paste it on Grimoire's Torrented page.",
    );
  });
});
