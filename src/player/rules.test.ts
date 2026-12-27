// Checks the player's decisions: which subtitles answer "what did they say?", when an opening is skipped
// without asking, when nobody seems to be there, and the sound filters' shape.
import { describe, expect, it, vi } from "vitest";
import type { Skip } from "../library/api";
import type { Track } from "./tracks";

vi.mock("./mpv", () => ({ mpv: {} }));
const { delayText, isPartial, language, seemsAlone, skipsByItself, sleptThroughTimer, subtitlesFor, within } = await import("./rules");
const { soundFilters } = await import("./sound");

const audio = (lang: string): Track => ({ id: 1, type: "audio", lang, selected: true });
const sub = (id: number, lang?: string, title?: string, extra: Partial<Track> = {}): Track => ({ id, type: "sub", lang, title, ...extra });

describe("what did they say", () => {
  it("knows a language by any of its codes", () => {
    expect(language("ger")).toBe("de");
    expect(language("deu")).toBe("de");
    expect(language("eng")).toBe("en");
    expect(language("en-US")).toBe("en");
    expect(language("und")).toBe("");
    expect(language(undefined)).toBe("");
  });

  it("prefers the language spoken, then the show's own, then English", () => {
    const subs = [sub(1, "fre"), sub(2, "eng", "Signs & Songs"), sub(3, "eng", "Full"), sub(4, "deu")];
    expect(subtitlesFor([audio("ger"), ...subs], {})?.id).toBe(4);
    expect(subtitlesFor([audio("jpn"), ...subs], { sub: { lang: "fra" } })?.id).toBe(1);
    expect(subtitlesFor([audio("jpn"), ...subs], { sub: "off" })?.id).toBe(3);
    expect(subtitlesFor([audio("jpn"), sub(1, "pol")], {})?.id).toBe(1);
  });

  it("never picks signs, forced or commentary subtitles", () => {
    expect(isPartial(sub(1, "eng", "Forced"))).toBe(true);
    expect(isPartial(sub(1, "eng", undefined, { forced: true }))).toBe(true);
    expect(isPartial(sub(1, "eng", "Designs by someone"))).toBe(false);
    expect(subtitlesFor([audio("eng"), sub(1, "eng", "Signs/Songs")], {})).toBeNull();
  });
});

describe("skipping an opening", () => {
  const op: Skip = { from: 60, to: 150, sure: true, source: "named" };
  const always = { openings: "always" as const };

  it("shows the button inside it only", () => {
    expect([59, 60, 147, 149, 151].map((t) => within(op, t))).toEqual([false, true, true, false, false]);
    expect(within(null, 60)).toBe(false);
  });

  it("happens by itself only when chosen, sure, and played into", () => {
    expect(skipsByItself(op, 60.2, 0, always, false)).toBe(true);
    expect(skipsByItself(op, 60.2, 0, {}, false)).toBe(false);
    expect(skipsByItself({ ...op, sure: false }, 60.2, 0, always, false)).toBe(false);
    // Jumped into the middle of it, or picked up there: it was wanted.
    expect(skipsByItself(op, 90, 90, always, false)).toBe(false);
    // Found a little late: still played into.
    expect(skipsByItself({ ...op, from: 0, to: 75 }, 4, 0, always, false)).toBe(true);
    // A new season often has a new one.
    expect(skipsByItself(op, 60.2, 0, always, true)).toBe(false);
  });
});

describe("nobody there", () => {
  it("needs several episodes and an hour", () => {
    expect(seemsAlone(3, 3700)).toBe(true);
    expect(seemsAlone(3, 1500)).toBe(false);
    expect(seemsAlone(2, 9000)).toBe(false);
  });
  it("needs less after the sleep timer", () => {
    expect(sleptThroughTimer(1, 1600)).toBe(true);
    expect(sleptThroughTimer(0, 9000)).toBe(false);
  });
});

describe("small things", () => {
  it("says how subtitles are moved", () => {
    expect(delayText(0)).toBe("as they are");
    expect(delayText(0.30000000000000004)).toBe("0.3 s later");
    expect(delayText(-1.2)).toBe("1.2 s earlier");
  });
  it("makes sound filters for the kind of sound", () => {
    expect(soundFilters(0, 0, 6)).toBe("");
    expect(soundFilters(1, 0, 6)).toContain("5.1(side)");
    expect(soundFilters(2, 0, 2)).toContain("channel_layouts=stereo");
    // It made voices clearer, but audibly worse.
    expect(soundFilters(2, 0, 2)).not.toContain("dialoguenhance");
    expect(soundFilters(2, 1, 8)).toMatch(/^@voices:lavfi=\[.*\],@night:lavfi=\[.*\]$/);
  });
});
