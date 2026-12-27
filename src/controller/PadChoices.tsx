// A drop-down list for the controller (the browser's own can only be opened by a mouse or key): the same
// choices as a menu, like the right-click ones.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon } from "../ui/icons";

interface Asked {
  box: HTMLSelectElement;
  done: (value: string) => void;
}

let show: ((asked: Asked) => void) | null = null;

export function choose(box: HTMLSelectElement, done: (value: string) => void) {
  show?.({ box, done });
}

export default function PadChoices() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show = setAsked;
    return () => {
      show = null;
    };
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!asked || !el) return;
    const at = asked.box.getBoundingClientRect();
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(at.bottom + 6, window.innerHeight - height - 8))}px`;
  }, [asked]);

  useEffect(() => {
    if (!asked) return;
    const close = () => setAsked(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close();
      asked.box.focus({ preventScroll: true });
    };
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("mousedown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("mousedown", onDown, true);
    };
  }, [asked]);

  if (!asked) return null;
  return (
    <div ref={ref} className="ctx-menu pad-choices" role="menu">
      {[...asked.box.options]
        .filter((o) => !o.disabled)
        .map((o) => (
          <button
            key={o.value}
            role="menuitemradio"
            aria-checked={o.value === asked.box.value}
            className="ctx-menu__item"
            onClick={() => {
              setAsked(null);
              asked.done(o.value);
            }}
          >
            <span className="ctx-menu__icon">{o.value === asked.box.value && <CheckIcon />}</span>
            {o.text}
          </button>
        ))}
    </div>
  );
}
