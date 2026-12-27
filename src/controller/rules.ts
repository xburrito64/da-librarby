// What a controller's buttons are called and mean, without a screen: which one says yes, how holding a
// direction repeats, and how hard to vibrate. The reading itself is done by src-tauri/src/controller.rs.

export type PadKind = "xbox" | "playstation" | "switch" | "steam";

/** By what they're for. `more` and `search` are the left and the top one of the four. */
export type PadButton = "ok" | "back" | "more" | "search" | "view" | "menu" | "l3" | "r3" | "lb" | "rb" | "lt" | "rt" | "up" | "down" | "left" | "right";

/** The buttons in the order the backend tells them (SDL's; the fifth is the maker's own logo: never used). */
const BITS: (PadButton | null)[] = ["ok", "back", "more", "search", "view", null, "menu", "l3", "r3", "lb", "rb", "up", "down", "left", "right"];

export interface PadState {
  pads: number;
  kind: PadKind;
  name: string;
  buttons: number;
  /** Left stick, right stick (x, y; down is positive), left and right trigger. */
  axes: number[];
  battery: number | null;
  fresh: boolean;
}

export type Dir = "up" | "down" | "left" | "right";

export const isDir = (b: PadButton): b is Dir => b === "up" || b === "down" || b === "left" || b === "right";

/** A trigger counts as pressed from here, and as let go from below that. */
const TRIGGER_ON = 0.5;
const TRIGGER_OFF = 0.3;
const STICK_ON = 0.5;
const STICK_OFF = 0.3;

/** Where the left stick points, if anywhere. It has to go further to start than to carry on (`was`), so it
 *  doesn't stutter on the edge; and diagonals keep the way it was already going. */
export function stickDir(x: number, y: number, was: Dir | null): Dir | null {
  const reach = Math.max(Math.abs(x), Math.abs(y));
  if (reach < (was ? STICK_OFF : STICK_ON)) return null;
  const across = Math.abs(x) - Math.abs(y);
  if (was && Math.abs(across) < 0.25) {
    const still = { up: y < -STICK_OFF, down: y > STICK_OFF, left: x < -STICK_OFF, right: x > STICK_OFF }[was];
    if (still) return was;
  }
  return across > 0 ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up";
}

/** Everything held, by what it's for. On a Nintendo controller the right button is A, and A says yes. */
export function heldButtons(state: PadState, was: ReadonlySet<PadButton>): Set<PadButton> {
  const held = new Set<PadButton>();
  BITS.forEach((b, i) => {
    if (!b || !((state.buttons >> i) & 1)) return;
    held.add(state.kind !== "switch" ? b : b === "ok" ? "back" : b === "back" ? "ok" : b);
  });
  (["lt", "rt"] as const).forEach((b, i) => state.axes[4 + i] > (was.has(b) ? TRIGGER_OFF : TRIGGER_ON) && held.add(b));
  return held;
}

/** How long until a held direction goes another step (ms), after `n` steps: a moment, then faster and faster. */
export const repeatAfter = (n: number) => (n === 0 ? 380 : n < 4 ? 150 : n < 12 ? 105 : 75);

/** What's written on it. */
export function sign(b: PadButton, kind: PadKind): string {
  const ps = kind === "playstation";
  const nintendo = kind === "switch";
  switch (b) {
    case "ok":
      return ps ? "✕" : "A";
    case "back":
      return ps ? "○" : "B";
    case "more":
      return ps ? "□" : nintendo ? "Y" : "X";
    case "search":
      return ps ? "△" : nintendo ? "X" : "Y";
    case "lb":
      return ps ? "L1" : nintendo ? "L" : kind === "steam" ? "L1" : "LB";
    case "rb":
      return ps ? "R1" : nintendo ? "R" : kind === "steam" ? "R1" : "RB";
    case "lt":
      return ps || kind === "steam" ? "L2" : nintendo ? "ZL" : "LT";
    case "rt":
      return ps || kind === "steam" ? "R2" : nintendo ? "ZR" : "RT";
    case "l3":
      return ps || kind === "steam" ? "L3" : "LS";
    case "r3":
      return ps || kind === "steam" ? "R3" : "RS";
    case "view":
      return nintendo ? "−" : "⧉";
    case "menu":
      return nintendo ? "+" : "☰";
    default:
      return { up: "↑", down: "↓", left: "←", right: "→" }[b];
  }
}

export const KIND_NAMES: Record<PadKind, string> = { xbox: "Xbox", playstation: "PlayStation", switch: "Nintendo Switch", steam: "Steam" };

/** How fast a stick or trigger goes at `v` (-1 to 1): gently at first, so small moves stay small. */
export const eased = (v: number) => Math.sign(v) * Math.abs(v) ** 2;

/** How many seconds a trigger pulled this far winds, each time (about eight times a second). */
export const windBy = (left: number, right: number) => {
  const v = right - left;
  return Math.abs(v) < 0.05 ? 0 : Math.sign(v) * (0.6 + 11 * v * v);
};

// ---------- The keyboard on the screen ----------

export const KEYS: string[][] = [
  [..."1234567890"],
  [..."qwertyuiop"],
  [..."asdfghjkl'"],
  [..."zxcvbnm-.&"],
  ["space", "delete", "done"],
];

/** How many letters wide the keys in the last row are. */
const WIDE = [5, 2, 3];

/** From one key to the next that way, round the edges too. */
export function nextKey([row, col]: [number, number], dir: Dir): [number, number] {
  const last = KEYS.length - 1;
  const wide = (r: number) => r === last;
  /** The letter column a wide key starts over, and the wide key under a letter. */
  const middle = (c: number) => WIDE.slice(0, c).reduce((a, b) => a + b, 0) + Math.floor(WIDE[c] / 2);
  const under = (c: number) => (c < WIDE[0] ? 0 : c < WIDE[0] + WIDE[1] ? 1 : 2);
  if (dir === "left" || dir === "right") {
    const n = KEYS[row].length;
    return [row, (col + (dir === "right" ? 1 : n - 1)) % n];
  }
  const to = (row + (dir === "down" ? 1 : last)) % KEYS.length;
  return [to, wide(to) && !wide(row) ? under(col) : wide(row) && !wide(to) ? middle(col) : col];
}
