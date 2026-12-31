// What the controller's buttons do right here: a line along the bottom, with the signs of the controller
// in your hands.
import { useEffect, useState } from "react";
import { hintsHere } from "./moving";
import { onPad, usePad } from "./pad";
import { PadSignFor } from "./PadSign";
import { playerHints } from "./usePadPlayer";
import { tvHints } from "../tv/usePadTv";
import type { PadButton } from "./rules";
import "./controller.css";

export default function PadHints() {
  const { on, kind } = usePad();
  const [hints, setHints] = useState<[PadButton, string][]>([]);
  useEffect(() => {
    const look = () => {
      const next = document.querySelector(".pad-keys") ? [] : (playerHints() ?? tvHints() ?? hintsHere());
      setHints((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    if (!on) return;
    look();
    // (Right after a press, and now and then: what it opened takes a moment, and a video goes on by itself.)
    const stop = onPad((event) => event === "press" && window.setTimeout(look, 30));
    const timer = window.setInterval(look, 400);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [on]);
  if (!on || hints.length === 0) return null;
  return (
    <div className="pad-hints" aria-hidden="true">
      {hints.map(([b, label]) => (
        <span className="pad-hints__one" key={b + label}>
          <PadSignFor b={b} kind={kind} />
          {label}
        </span>
      ))}
    </div>
  );
}
