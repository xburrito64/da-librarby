// The controller with Da Librarby TV over the whole window: it's the remote. (The little one
// in a theme's drawing is one more thing to go to.)
import { useEffect } from "react";
import { onPad, onPadPress } from "../controller/pad";
import type { PadButton } from "../controller/rules";
import { tab } from "../controller/moving";
import { quit, tvMode, tvPad, tvPress } from "./engine";

export function usePadTv() {
  useEffect(() => {
    const stops = [
      onPadPress(({ button, repeat }) => {
        const mode = tvMode();
        if ((button === "lb" || button === "rb") && mode && mode !== "options" && mode !== "guide") {
          // The TV is one of the pages: on to the one beside it. (It's marked as the open one until the next drawing.)
          if (repeat) return true;
          const by = button === "rb" ? 1 : -1;
          quit();
          return tab(by);
        }
        return tvPress(button, repeat);
      }),
      onPad((event) => {
        if (event === "up") tvPad(true);
        else if (event === "down") tvPad(false);
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);
}

const HINTS: Record<string, [PadButton, string][]> = {
  // (They come with the next press.)
  asleep: [],
  options: [
    ["ok", "Choose"],
    ["back", "Back"],
  ],
  guide: [
    ["ok", "Switch to it"],
    ["back", "Close"],
  ],
  off: [
    ["ok", "Switch it on"],
    ["menu", "Options"],
    ["rb", "Next page"],
    ["back", "Back"],
  ],
};
const WATCHING: [PadButton, string][] = [
  ["up", "Zap"],
  ["right", "Louder"],
  ["more", "What's on"],
  ["search", "From the beginning"],
  ["menu", "Options"],
];

/** For the line of hints; null: the TV isn't in front. */
export function tvHints(): [PadButton, string][] | null {
  const mode = tvMode();
  if (!mode) return null;
  return HINTS[mode] ?? [["ok", mode === "close" ? "Lean back" : "Up close"], ...WATCHING, ["back", mode === "close" ? "Lean back" : "Back"]];
}
