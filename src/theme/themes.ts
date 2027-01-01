// The list of themes. Each one is a stylesheet in this folder (see README.md here for how to add one).
import type { ComponentType } from "react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "@fontsource-variable/inter";
import "@fontsource/chakra-petch/400.css";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/fredoka";
import "@fontsource-variable/nunito";

import "./base.css";
import "./velvet.css";
import "./paper.css";
import "./neon.css";
import "./mochi.css";
import type { Copy } from "./copy";
import { areFiller } from "../library/fillerRules";
import type { SoundName, SoundPlayer } from "./sound";
import { SNOWDIN } from "./snowdin";
import { HOLLOW } from "./hollow";

export interface Theme {
  id: string;
  name: string;
  description: string;
  /** Dark themes get a dark window title bar. */
  dark: boolean;
  /** Extra pieces beyond colours, fonts and shapes. All optional. */
  extras?: ThemeExtras;
}

export interface TvDrawingProps {
  /** Switched on. */
  on: boolean;
  /** It can be seen: otherwise nothing has to move. */
  seen: boolean;
  /** Since when it's been off (as performance.now()). */
  offSince: number;
  /** What's on it right now, 640 by 360; null while there's no picture yet. */
  picture: () => HTMLCanvasElement | null;
}

export interface ThemeExtras {
  /** Settings of its own, shown under the theme in Settings → Appearance. */
  options?: ThemeOption[];
  /** Texts that replace the app's usual ones (empty pages, loading lines, flavor). */
  copy?: Partial<Copy>;
  /** Little interface sounds. They play while the theme's "sounds" option is on: made up on the
   *  spot, or the addresses of recordings (with several, one at random each time). */
  sounds?: Partial<Record<SoundName, SoundPlayer | string[]>>;
  /** Descriptions and messages type themselves out while the "typing" option is on. */
  typing?: boolean;
  /** Replacement icons, by name (see src/ui/icons.tsx), drawn from rows of "#" and ".". */
  icons?: Record<string, string[]>;
  /** A folder on this PC where the owner can add their own font ("font.*") and sound files
   *  (named after the sounds below), used instead of the theme's, and background music
   *  ("music.*", played at the "music" option's level). Shown in Settings → Appearance. */
  ownFiles?: { font?: boolean; sounds?: { name: SoundName; label: string }[]; music?: boolean };
  /** Called with the theme's option values while it's the current theme, and again whenever they
   *  change (e.g. to recolour its artwork). */
  apply?: (options: Record<string, boolean | string | undefined>) => void;
  /** Clicking the app's name: return something to say, or null for the usual `copy.brandLines`.
   *  With this, the name no longer goes back Home (it's the theme's toy). `sound` plays one of
   *  the theme's sounds. */
  brandClick?: (args: { sound: (name: SoundName) => void }) => string | null;
  /** Shown over everything when something is played from the library, while its "intro" option
   *  is on. It calls `onCovered` once the screen is covered (the video starts underneath) and
   *  `onDone` when it's finished. `x`, `y`: where the click was; `sound` plays one of the
   *  theme's sounds. */
  PlayIntro?: ComponentType<{ x: number; y: number; sound: (name: SoundName) => void; onCovered: () => void; onDone: () => void }>;
  /** A little TV in the drawing on Home (src/tv/LittleTv.tsx puts it there and takes the clicks). */
  TvDrawing?: ComponentType<TvDrawingProps>;
  /** Drawn behind the library screens (e.g. falling snow); gets the theme's option values. */
  Decor?: ComponentType<{ active: boolean; options: Record<string, boolean | string | undefined> }>;
}

export interface ThemeOption {
  id: string;
  label: string;
  hint?: string;
  /** "color": a colour, picked from `choices` (values are "#rrggbb") or chosen freely. */
  kind?: "color";
  /** Pick one of these (each shown in `font`, if it's a choice of fonts, with its `image` before
   *  it, if it has a picture, like a mouse pointer); a plain on/off switch when left out. */
  choices?: { value: string; label: string; font?: string; image?: string }[];
  default: boolean | string;
}

export const THEMES: Theme[] = [
  {
    id: "velvet",
    name: "Velvet",
    description: "Cinematic and dark. Deep blacks, soft glass, and colour that glows out of the artwork.",
    dark: true,
    extras: {
      copy: {
        fillerAhead: (a) => `An intermission: ${areFiller(a)}.`,
        veilOffer: "Keep the curtain down until you've watched an episode?",
        filmHere: "On the big screen around here",
        lookBack: (away) => `You've been away for ${away}. Shall we rewind a little?`,
        storySoFar: "Previously",
        padHello: "The best seat in the house, and the remote is yours.",
        padSleepy: "Your controller is dimming. It could use a charge.",
        tonight: {
          button: "What's on tonight?",
          title: "Three tickets. Which one?",
          again: "Print three others",
          decide: "Surprise me at the door",
          decided: "Your seat is taken care of.",
          refuse: "I'd rather see the programme",
          none: "The house is dark for that one. Try asking for something else.",
        },
        stillThere: "Anyone left in the seats?",
        stillThereHow: (n) => `${n} episodes without a stir. Move the mouse and the curtain stays up.`,
        lastAwake: (where) => `The usher last saw you awake around ${where}.`,
      },
    },
  },
  {
    id: "paper",
    name: "Paper",
    description: "A film magazine. Warm paper, ink-black serif headlines, thin rules and a red spot colour.",
    dark: false,
    extras: {
      copy: {
        fillerAhead: (a) => `Editor's note: ${areFiller(a)}.`,
        veilOffer: "Shall the editor black out the spoilers?",
        filmHere: "Meanwhile, a film came out",
        lookBack: (away) => `Last issue was ${away} ago. A short recap?`,
        storySoFar: "In our last issues",
        padHello: "Our reader has taken to the armchair. Controller in hand, we're told.",
        padSleepy: "Brief notice: your controller's battery is running out.",
        tonight: {
          button: "Our critics' picks",
          title: "Tonight, our critics recommend",
          again: "Ask three other critics",
          decide: "Let the editor decide",
          decided: "The editor has decided.",
          refuse: "I'll write my own review",
          none: "Our critics shrugged at that one. Try asking for something else.",
        },
        stillThere: "Dear reader, still with us?",
        stillThereHow: (n) => `${n} episodes and not a page turned. Move the mouse to read on.`,
        lastAwake: (where) => `Your bookmark slipped. It was last around ${where}.`,
      },
    },
  },
  {
    id: "neon",
    name: "Neon",
    description: "Synthwave arcade. Midnight purple, glowing magenta and cyan, sharp corners and readouts.",
    dark: true,
    extras: {
      copy: {
        fillerTag: "Side quest",
        fillerPartTag: "Part side quest",
        fillerAhead: (a) => `Side quest detected: ${areFiller(a)}.`,
        veilOffer: "Scramble the spoilers until you've watched an episode?",
        filmHere: "Bonus stage: a film came out here",
        lookBack: (away) => `Save file is ${away} old. Show the quest log?`,
        storySoFar: "Quest log",
        padHello: "Player 1 has joined.",
        padSleepy: "Low power! Player 1's controller needs a recharge.",
        tonight: {
          button: "Pull the lever",
          title: "Three in a row",
          again: "Spin again",
          decide: "Last coin: auto-pick",
          decided: "Jackpot.",
          refuse: "Cash out and browse",
          none: "Out of order for that one. Try another button.",
        },
        stillThere: "Player 1, still there?",
        stillThereHow: (n) => `No input for ${n} episodes. Move the mouse to continue.`,
        lastAwake: (where) => `Last checkpoint: ${where}.`,
      },
    },
  },
  {
    id: "mochi",
    name: "Mochi",
    description: "Soft and cosy. Pastel lavender and peach, rounded everything, bouncy little covers.",
    dark: false,
    extras: {
      copy: {
        fillerAhead: (a) => `Little side snacks! ${areFiller(a)}.`,
        veilOffer: "Let little clouds nap in front of the spoilers?",
        filmHere: "Popcorn! A film came out here",
        lookBack: (away) => `It's been ${away}! Want a cosy little catch-up?`,
        padHello: "Yay, comfy time! Snuggle up, your controller's here.",
        padSleepy: "Your controller is getting sleepy. Tuck it in on its charger?",
        tonight: {
          button: "Turn the capsule machine",
          title: "Pop! Pop! Pop!",
          again: "Three more capsules",
          decide: "You choose for me!",
          decided: "This one wants to come home with you!",
          refuse: "Hmm, let me look a little longer",
          none: "The machine is all out of those. Try something else?",
        },
        stillThere: "Did you doze off?",
        stillThereHow: (n) => `${n} episodes, all cosy and quiet. A little wiggle of the mouse and the next one plays.`,
        lastAwake: (where) => `Good morning! Your eyes were last open around ${where}.`,
      },
    },
  },
  SNOWDIN,
  HOLLOW,
];

export const DEFAULT_THEME = "velvet";

export function findTheme(id: string | null | undefined): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}
