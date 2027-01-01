import { describe, expect, it } from "vitest";
import type { TvChannel } from "./api";
import { fills, follow, onNow, showing, wholeState } from "./rules";

const programme = (file: number, at: number, len = 100) => ({ file, title: file, at, len, from: 0, path: "", what: "" });
const channel = (on: TvChannel["on"], off = false): TvChannel => ({ key: "a", number: 1, name: "A", own: null, songs: false, off, shows: [], on });

describe("what's on", () => {
  const c = channel([programme(1, 0), programme(2, 100), programme(3, 200)]);
  it("is the one that hasn't ended", () => {
    expect(onNow(c, 50)?.on.file).toBe(1);
    expect(onNow(c, 100)?.on.file).toBe(2);
    expect(onNow(c, 100)?.next?.file).toBe(3);
  });
  it("stays on the last one when the list runs out", () => {
    expect(onNow(c, 999)).toEqual({ on: c.on[2], next: null });
    expect(onNow(channel([]), 0)).toBeNull();
  });
  it("leaves out channels put away or with nothing on", () => {
    expect(showing([c, channel([], false), channel(c.on, true)])).toEqual([c]);
  });
});

describe("the small picture follows the big one", () => {
  it("lets small differences be, catches up on bigger ones and jumps when it's far off", () => {
    expect(follow(0.05)).toEqual({ speed: 1 });
    expect((follow(0.5) as { speed: number }).speed).toBeGreaterThan(1);
    expect((follow(-0.5) as { speed: number }).speed).toBeLessThan(1);
    expect(follow(-4)).toBe("jump");
  });
  it("cuts the edges only when the shapes are nearly the same", () => {
    expect(fills(1.72, 16 / 9)).toBe(true);
    expect(fills(16 / 9, 4 / 3)).toBe(false);
  });
});

it("makes what was kept whole", () => {
  expect(wholeState(null)).toEqual({ channel: null, on: false, volume: 70, muted: false });
  expect(wholeState({ volume: 400, channel: "own:2" })).toMatchObject({ volume: 70, channel: "own:2" });
  // It stays off until somebody switches it on, however it was left.
  expect(wholeState({ on: true }).on).toBe(false);
});
