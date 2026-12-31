// Everything of the controller's that's on the screen, and what's said when one is picked up.
import { useEffect } from "react";
import { useCopy } from "../theme/copy";
import PadChoices from "./PadChoices";
import PadHints from "./PadHints";
import PadKeys from "./PadKeys";
import { onPad, padView } from "./pad";
import { feel, HELLO } from "./rumble";

const say = (text: string) => window.dispatchEvent(new CustomEvent("da:say", { detail: text }));
/** Worth a word below this (percent). */
const SLEEPY = 15;

let greeted = false;
let warned = false;

export default function PadScreen() {
  const copy = useCopy();
  useEffect(
    () =>
      onPad((event) => {
        if (event === "hello") feel(HELLO, true);
        else if (event === "up" && !greeted) {
          greeted = true;
          if (!document.querySelector(".player:not(.player--corner), .tv-over.is-big")) say(copy.padHello);
        } else if (event === "press" && !warned && (padView().battery ?? 100) <= SLEEPY) {
          warned = true;
          say(copy.padSleepy);
        }
      }),
    [copy],
  );
  return (
    <>
      <PadHints />
      <PadKeys />
      <PadChoices />
    </>
  );
}
