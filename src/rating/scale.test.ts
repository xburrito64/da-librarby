// Checks that every rating style reads and writes the same 10–100 score, so switching styles never
// changes a rating.
import { describe, expect, it } from "vitest";
import { describe as say, fromLevel, fromStars, fromTen, stickerParts, starsText, toLevel, toStars, toTen, toTier, TIERS } from "./scale";

describe("rating styles", () => {
  it("shows stars in halves", () => {
    expect(toStars(87)).toBe(4.5);
    expect(toStars(80)).toBe(4);
    expect(toStars(10)).toBe(0.5);
    expect(toStars(100)).toBe(5);
    expect(starsText(4.5)).toBe("4½");
    expect(starsText(0.5)).toBe("½");
    expect(starsText(3)).toBe("3");
  });

  it("gives back the same stars after saving them", () => {
    for (let halves = 1; halves <= 10; halves++) expect(toStars(fromStars(halves / 2))).toBe(halves / 2);
  });

  it("fills five stickers to match", () => {
    expect(stickerParts(87)).toEqual([1, 1, 1, 1, 0.5]);
    expect(stickerParts(10)).toEqual([0.5, 0, 0, 0, 0]);
    expect(stickerParts(100)).toEqual([1, 1, 1, 1, 1]);
  });

  it("shows and reads a score out of ten", () => {
    expect(toTen(87)).toBe("8.7");
    expect(toTen(100)).toBe("10");
    expect(toTen(10)).toBe("1.0");
    expect(fromTen(8.7)).toBe(87);
    expect(fromTen(0)).toBe(10);
    expect(fromTen(12)).toBe(100);
    for (let score = 10; score <= 100; score++) expect(fromTen(Number(toTen(score)))).toBe(score);
  });

  it("turns scores into thumbs and back", () => {
    expect([toLevel(40), toLevel(59), toLevel(60), toLevel(79), toLevel(80)]).toEqual([0, 0, 1, 1, 2]);
    for (const level of [0, 1, 2]) expect(toLevel(fromLevel(level))).toBe(level);
  });

  it("puts each score in exactly one tier, and a tier's own score in that tier", () => {
    expect(toTier(97).tier).toBe("S");
    expect(toTier(85).tier).toBe("A");
    expect(toTier(84).tier).toBe("B");
    expect(toTier(10).tier).toBe("F");
    for (const t of TIERS) expect(toTier(t.score).tier).toBe(t.tier);
  });

  it("says a rating in words", () => {
    expect(say(87, "score")).toBe("8.7 / 10");
    expect(say(87, "stars")).toBe("4½ stars");
    expect(say(20, "stars")).toBe("1 star");
    expect(say(90, "thumbs")).toBe("Loved it");
    expect(say(70, "feelings")).toBe("Liked it");
    expect(say(90, "tier")).toBe("A tier");
  });
});
