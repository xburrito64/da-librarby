// Checks for the controller: whose buttons say what, where a stick points, and the keyboard on the screen.
import { describe, expect, it } from "vitest";
import { heldButtons, KEYS, nextKey, repeatAfter, sign, stickDir, windBy, type PadButton, type PadKind, type PadState } from "./rules";

const pad = (kind: PadKind, buttons: number, axes: number[] = [0, 0, 0, 0, 0, 0]): PadState => ({ pads: 1, kind, name: "", buttons, axes, battery: null, fresh: false });
const held = (s: PadState, was: PadButton[] = []) => [...heldButtons(s, new Set(was))].sort();

describe("buttons", () => {
  it("A says yes on each of them, wherever it sits", () => {
    for (const kind of ["xbox", "steam", "playstation"] as const) {
      expect(held(pad(kind, 1))).toEqual(["ok"]);
      expect(held(pad(kind, 2))).toEqual(["back"]);
    }
    // On a Nintendo controller A is the right one of the four.
    expect(held(pad("switch", 2))).toEqual(["ok"]);
    expect(held(pad("switch", 1))).toEqual(["back"]);
    expect([sign("ok", "switch"), sign("back", "switch"), sign("ok", "playstation"), sign("more", "switch")]).toEqual(["A", "B", "✕", "Y"]);
  });

  it("are told apart, the maker's logo left alone", () => {
    expect(held(pad("xbox", 1 << 5))).toEqual([]);
    expect(held(pad("xbox", (1 << 6) | (1 << 11) | (1 << 14)))).toEqual(["menu", "right", "up"]);
  });

  it("triggers don't flutter on the edge", () => {
    const half = pad("xbox", 0, [0, 0, 0, 0, 0.4, 0]);
    expect(held(half)).toEqual([]);
    expect(held(half, ["lt"])).toEqual(["lt"]);
  });
});

describe("the stick", () => {
  it("points one way, and carries on more easily than it starts", () => {
    expect(stickDir(0.4, 0, null)).toBeNull();
    expect(stickDir(0.4, 0, "right")).toBe("right");
    expect(stickDir(0.2, 0, "right")).toBeNull();
    expect([stickDir(0, -1, null), stickDir(0, 1, null), stickDir(-1, 0.2, null)]).toEqual(["up", "down", "left"]);
  });

  it("keeps its way on a diagonal, but turns when it's meant", () => {
    expect(stickDir(0.7, 0.75, "right")).toBe("right");
    expect(stickDir(0.3, 0.9, "right")).toBe("down");
  });

  it("goes faster the longer it's held", () => {
    const waits = [0, 1, 5, 20].map(repeatAfter);
    expect([...waits].sort((a, b) => b - a)).toEqual(waits);
  });

  it("winds gently at first", () => {
    expect(windBy(0, 0)).toBe(0);
    expect(windBy(0, 0.2)).toBeLessThan(1.5);
    expect(windBy(0, 1)).toBeGreaterThan(10);
    expect(windBy(1, 0)).toBe(-windBy(0, 1));
  });
});

describe("the keyboard on the screen", () => {
  it("goes round its edges", () => {
    expect(nextKey([1, 0], "left")).toEqual([1, 9]);
    expect(nextKey([4, 2], "right")).toEqual([4, 0]);
    expect(nextKey([0, 3], "up")).toEqual([4, 0]);
  });

  it("gets from a letter to the wide key under it, and back up to the middle of it", () => {
    expect([nextKey([3, 2], "down"), nextKey([3, 6], "down"), nextKey([3, 9], "down")]).toEqual([[4, 0], [4, 1], [4, 2]]);
    expect(nextKey([4, 0], "up")).toEqual([3, 2]);
    expect(nextKey([4, 2], "down")).toEqual([0, 8]);
  });

  it("never leaves the board", () => {
    KEYS.forEach((row, r) => row.forEach((_, c) => (["up", "down", "left", "right"] as const).forEach((dir) => {
      const [a, b] = nextKey([r, c], dir);
      expect(KEYS[a][b]).toBeDefined();
    })));
  });
});
