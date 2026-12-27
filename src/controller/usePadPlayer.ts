// The controller while a video plays: like a remote. Down (or up) goes to the buttons on the screen, which
// are then gone through like anything else; back leaves them, and then the video.
import { useEffect, useRef } from "react";
import { comeBack, go, press, slide, targetsIn } from "./moving";
import { onPadPress, onPadTurn, padView } from "./pad";
import { isDir, windBy, type PadButton } from "./rules";
import { BUMP, feel } from "./rumble";
import { nearest } from "../ui/keyboardNav";

/** What the player offers it. */
export interface PadPlayer {
  /** In the corner the library has the controller. */
  corner: boolean;
  visible: boolean;
  menuOpen: boolean;
  pause: () => void;
  seek: (seconds: number) => void;
  volume: (by: number) => void;
  chapter: (by: number) => void;
  said: () => void;
  back: () => void;
  closeMenu: () => void;
  openMenu: (id: "tracks" | "cast") => void;
  showControls: () => void;
  fullscreen: () => void;
}

const root = () => document.querySelector<HTMLElement>(".player:not(.player--corner)");
const BUTTONS = "button, input[type='range']";

/** Going through the buttons on the screen. */
const among = () => root()?.contains(document.activeElement) ?? false;

/** What's being asked or offered: skip the opening, play the next one, go back there. */
const offer = () =>
  root()?.querySelector<HTMLElement>(".upnext__filler-btn.is-main") ??
  root()?.querySelector<HTMLElement>(".player__skip") ??
  root()?.querySelector<HTMLElement>(".upnext__card") ??
  root()?.querySelector<HTMLElement>(".player__toast-btn");

const STEP = 10;
/** How often a trigger winds a little, and the stick turns the volume (ms). */
const WIND_MS = 120;

export function usePadPlayer(player: PadPlayer) {
  const now = useRef(player);
  now.current = player;

  // The buttons are gone: it's a remote again.
  useEffect(() => {
    if (!player.visible && among()) (document.activeElement as HTMLElement).blur();
  }, [player.visible]);

  // A menu opened: on what's picked in it. Closed again: back on the button that opened it, if one did.
  useEffect(() => {
    if (!player.menuOpen || !padView().on) return;
    const from = among() ? (document.activeElement as HTMLElement) : null;
    const menu = root()?.querySelector<HTMLElement>(".player__menu");
    const all = menu ? targetsIn(menu, BUTTONS) : [];
    const first = all.find((b) => b.classList.contains("is-active")) ?? all[0];
    if (first) go(first, true);
    else (document.activeElement as HTMLElement | null)?.blur?.();
    return () => {
      if (!padView().on) return;
      if (from?.isConnected) go(from, true);
      else if (among()) (document.activeElement as HTMLElement).blur();
    };
  }, [player.menuOpen]);

  // Back in the library, or it's over: on what you played it from. (Once the library shows again.)
  useEffect(() => {
    if (player.corner) return;
    return () => {
      if (padView().on) for (const ms of [250, 700]) window.setTimeout(() => !root() && comeBack(), ms);
    };
  }, [player.corner]);

  useEffect(() => {
    const stops = [
      onPadPress(({ button, repeat }) => {
        const p = now.current;
        const el = root();
        if (p.corner || !el) return false;
        // "Anyone there?": yes, and that's all this press says.
        if (el.querySelector(".upnext--ask:not(:has(button))")) return true;
        p.showControls();
        // (A menu is left with back, not by walking out of it.)
        const buttons = () => targetsIn(el.querySelector(".player__menu") ?? el, BUTTONS);
        if (among() || p.menuOpen) {
          const at = document.activeElement as HTMLElement;
          if (isDir(button)) {
            if (at instanceof HTMLInputElement && (button === "left" || button === "right")) return slide(at, button);
            const all = buttons();
            const to = all.includes(at) ? nearest(at, all, button) : all[0];
            if (to) go(to, true);
            else feel(BUMP);
            return true;
          }
          if (repeat) return true;
          if (button === "ok" && among()) {
            press(at);
            return true;
          }
          if (button === "back" || (p.menuOpen && (button === "menu" || button === "view"))) {
            if (p.menuOpen) p.closeMenu();
            else at.blur();
            return true;
          }
        }
        if (button === "left" || button === "right") p.seek(button === "left" ? -STEP : STEP);
        else if (repeat) return true;
        else if (button === "up" || button === "down") {
          const main = (button === "down" ? null : offer()) ?? el.querySelector<HTMLElement>(".player__btn--main");
          if (main) go(main, true);
        } else if (button === "ok") p.pause();
        else if (button === "back") p.back();
        else if (button === "more") {
          const what = offer();
          if (what) what.click();
          else feel(BUMP);
        } else if (button === "search") p.said();
        else if (button === "lb") p.chapter(-1);
        else if (button === "rb") p.chapter(1);
        else if (button === "menu") p.openMenu("tracks");
        else if (button === "view") p.openMenu("cast");
        else if (button === "r3") p.fullscreen();
        return true;
      }),
    ];
    let due = 0;
    stops.push(
      onPadTurn(({ y, left, right }, ms) => {
        const p = now.current;
        if (p.corner || !root()) return false;
        due -= ms;
        if (due > 0) return true;
        due = WIND_MS;
        const wind = windBy(left, right);
        if (wind) {
          p.showControls();
          p.seek(wind);
        } else if (Math.abs(y) > 0.15) {
          p.showControls();
          p.volume(y > 0 ? -3 : 3);
        }
        return true;
      }),
    );
    return () => stops.forEach((stop) => stop());
  }, []);
}

/** For the line of hints; null: no video in front. */
export function playerHints(): [PadButton, string][] | null {
  const el = root();
  if (!el) return null;
  // (A menu lies where they'd be.)
  if (el.querySelector(".player__menu")) return [];
  if (among())
    return [
      ["ok", "Choose"],
      ["back", "Back to the video"],
    ];
  return [
    ["ok", el.classList.contains("player--paused") ? "Play" : "Pause"],
    ["search", "What did they say?"],
    ["menu", "Sound and subtitles"],
    ["down", "All the buttons"],
    ["back", "Library"],
  ];
}
