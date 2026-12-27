// A keyboard on the screen, to type with a controller: into the search (what's found shows above it as you
// go), or any other box.
import { useEffect, useRef, useState } from "react";
import { playSound } from "../theme/sound";
import { onPadPress, usePad } from "./pad";
import { PadSign } from "./PadSign";
import { isDir, KEYS, nextKey } from "./rules";
import { BUMP, feel } from "./rumble";
import { go, settle } from "./moving";

let show: ((box: HTMLInputElement | null) => void) | null = null;

/** What was chosen before, to go back to when nothing's typed. */
let from: HTMLElement | null = null;

/** Opens it for `box`. */
export function openKeys(box: HTMLInputElement) {
  from = document.activeElement === box ? null : (document.activeElement as HTMLElement | null);
  box.focus({ preventScroll: true });
  playSound("select");
  show?.(box);
}

const LABELS: Record<string, string> = { space: "Space", delete: "Delete", done: "Done" };

export default function PadKeys() {
  const { on } = usePad();
  const [box, setBox] = useState<HTMLInputElement | null>(null);
  const [at, setAt] = useState<[number, number]>([1, 0]);
  const [text, setText] = useState("");
  const now = useRef(at);
  now.current = at;

  useEffect(() => {
    show = (b) => {
      setBox(b);
      setText(b?.value ?? "");
      setAt([1, 0]);
    };
    return () => {
      show = null;
    };
  }, []);

  const open = box != null && on;
  // (Put down: the mouse and the real keyboard have it from here.)
  useEffect(() => {
    if (!on) setBox(null);
  }, [on]);

  useEffect(() => {
    if (!open || !box) return;
    const write = (value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value);
      box.dispatchEvent(new Event("input", { bubbles: true }));
      setText(value);
    };
    const close = () => {
      setBox(null);
      box.blur();
      // The first thing found.
      window.setTimeout(() => {
        const found = box.value.trim() && document.querySelector<HTMLElement>(".search .card, .search .found, .search .person, .search button");
        if (found && box.closest(".nav__search")) go(found, true);
        else if (!box.value && from?.isConnected && from !== document.body) go(from, true);
        else if (box.isConnected) go(box, true);
        else settle();
      }, 180);
    };
    const erase = () => {
      if (!box.value) return feel(BUMP);
      write(box.value.slice(0, -1));
      playSound("move");
    };
    const type = (key: string) => {
      if (key === "done") {
        playSound("select");
        return close();
      }
      if (key === "delete") return erase();
      write(box.value + (key === "space" ? " " : key));
      playSound("select");
    };
    return onPadPress(({ button, repeat }) => {
      if (isDir(button)) {
        setAt(nextKey(now.current, button));
        playSound("move");
      } else if (button === "more") erase();
      else if (repeat) return true;
      else if (button === "ok") type(KEYS[now.current[0]][now.current[1]]);
      else if (button === "search") type("space");
      else if (button === "back" || button === "menu") {
        playSound("back");
        close();
      }
      return true;
    });
  }, [open, box]);

  if (!open) return null;
  // (A key or password stays covered here too: this is read from across the room.)
  const shown = box?.type === "password" ? "•".repeat(text.length) : text;
  return (
    <div className="pad-keys">
      <div className="pad-keys__text">
        {shown || <span className="pad-keys__hint">{box?.placeholder || "Type something"}</span>}
        <span className="pad-keys__caret" />
      </div>
      {KEYS.map((row, r) => (
        <div className="pad-keys__row" key={r}>
          {row.map((key, c) => (
            <span key={key} className={`pad-keys__key ${LABELS[key] ? `pad-keys__key--${key}` : ""} ${at[0] === r && at[1] === c ? "is-at" : ""}`}>
              {key === "space" && <PadSign b="search" />}
              {key === "delete" && <PadSign b="more" />}
              {key === "done" && <PadSign b="menu" />}
              {LABELS[key] ?? key}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
