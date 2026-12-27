// One button's sign, as it's on the controller in your hands: for the line of hints, and for beside a button
// on the page that it presses.
import { usePad } from "./pad";
import { sign, type PadButton, type PadKind } from "./rules";

const ROUND: PadButton[] = ["ok", "back", "more", "search"];

export function PadSignFor({ b, kind }: { b: PadButton; kind: PadKind }) {
  return <span className={`pad-sign pad-sign--${ROUND.includes(b) ? `round pad-sign--${b}` : "wide"} pad-sign--${kind}`}>{sign(b, kind)}</span>;
}

/** Only there while the controller is used. */
export function PadSign({ b }: { b: PadButton }) {
  const { on, kind } = usePad();
  return on ? <PadSignFor b={b} kind={kind} /> : null;
}
