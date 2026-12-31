// Checks how the player names audio and subtitle tracks, picks the ones chosen last time for a
// show, and writes times.
import { beforeEach, describe, expect, it, vi } from "vitest";

const setProperty = vi.fn();
vi.mock("./mpv", () => ({ mpv: { setProperty: (...args: unknown[]) => setProperty(...args) } }));
// (The icons draw the themes' pictures, which needs a real page; no icons are shown here.)
vi.mock("../ui/icons", () => ({}));

const { applyTrackPrefs, readable, trackDetail, trackLabel } = await import("./tracks");
const { formatTime } = await import("./controls");
type Track = import("./tracks").Track;

const audio = (id: number, lang?: string, title?: string, extra: Partial<Track> = {}): Track => ({ id, type: "audio", lang, title, ...extra });
const sub = (id: number, lang?: string, title?: string, extra: Partial<Track> = {}): Track => ({ id, type: "sub", lang, title, ...extra });

describe("track names", () => {
  it("names a track by its language and title", () => {
    expect(trackLabel(audio(1, "jpn"))).toBe("Japanese");
    expect(trackLabel(sub(2, "eng", "Signs & Songs"))).toBe("English · Signs & Songs");
    expect(trackLabel(sub(3, "eng", "English (Full)"))).toBe("English (Full)");
    expect(trackLabel(audio(4))).toBe("Track 4");
    expect(trackLabel(audio(5, "und", "Commentary"))).toBe("Commentary");
  });

  it("adds channels, forced and file subtitles", () => {
    expect(trackDetail(audio(1, "eng", undefined, { "demux-channel-count": 6 }))).toBe("5.1");
    expect(trackDetail(audio(1, "eng", undefined, { "demux-channel-count": 2 }))).toBe("Stereo");
    expect(trackDetail(sub(1, "eng", undefined, { forced: true, external: true }))).toBe("Forced · File");
    expect(trackDetail(sub(1, "eng"))).toBeUndefined();
  });
});

describe("subtitles nobody chose, on the TV", () => {
  const en = sub(3, "en", "Signs"), full = sub(4, "en", "Full");
  it("are English instead of something else", () => {
    expect(readable([sub(1, "pt", "ptBR", { selected: true }), en, full], {}).sub).toEqual({ lang: "en", title: "Full" });
  });
  it("stay as they are when chosen, English, off or without an English one", () => {
    const foreign = sub(1, "pt", "ptBR", { selected: true });
    expect(readable([foreign, full], { sub: { lang: "pt" } }).sub).toEqual({ lang: "pt" });
    expect(readable([foreign, full], { sub: "off" }).sub).toBe("off");
    expect(readable([sub(1, "en", "Signs", { selected: true }), full], {}).sub).toBeUndefined();
    expect(readable([sub(1, "pt"), full], {}).sub).toBeUndefined();
    expect(readable([foreign], {}).sub).toBeUndefined();
  });
});

describe("remembered track choices", () => {
  beforeEach(() => setProperty.mockClear());
  const list = [audio(1, "jpn", undefined, { selected: true }), audio(2, "eng"), sub(3, "eng", "Signs"), sub(4, "eng", "Full", { selected: true })];

  it("picks the same language and name as last time", () => {
    applyTrackPrefs(list, { audio: { lang: "eng" }, sub: { lang: "eng", title: "Signs" } });
    expect(setProperty.mock.calls).toEqual([
      ["aid", 2],
      ["sid", 3],
    ]);
  });

  it("falls back to the language when the name differs", () => {
    applyTrackPrefs([audio(1, "jpn", "Main", { selected: true }), audio(2, "eng", "Dub")], { audio: { lang: "eng", title: "English" } });
    expect(setProperty.mock.calls).toEqual([["aid", 2]]);
  });

  it("leaves tracks already chosen alone", () => {
    applyTrackPrefs(list, { audio: { lang: "jpn" }, sub: { lang: "eng", title: "Full" } });
    expect(setProperty).not.toHaveBeenCalled();
  });

  it("turns subtitles off when they were off", () => {
    applyTrackPrefs(list, { sub: "off" });
    expect(setProperty.mock.calls).toEqual([["sid", "no"]]);
  });
});

describe("times", () => {
  it("writes minutes and seconds, with hours when needed", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65.9)).toBe("1:05");
    expect(formatTime(1436)).toBe("23:56");
    expect(formatTime(3725)).toBe("1:02:05");
    expect(formatTime(-5)).toBe("0:00");
  });
});
