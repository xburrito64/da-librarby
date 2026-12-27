// Texts a theme may replace with its own (see `extras.copy` in themes.ts).
import { useThemeInfo } from "./theme";
import { areFiller } from "../library/fillerRules";

export interface Copy {
  /** The search box, empty. */
  searchPlaceholder: string;
  /** A search that found nothing. */
  searchNone: string;
  /** No library folders yet. */
  emptyTitle: string;
  emptyText: string;
  /** Folders added, but no videos found (yet). */
  emptyScanTitle: string;
  emptyScanText: string;
  /** Shown in the navigation while folders are scanned; `place` is the folder, or "". */
  scanning: (place: string) => string;
  /** Lines shown, one at random, at the end of the home screen. None by default. */
  homeEnd: string[];
  /** Used instead of `homeEnd` between midnight and 5 in the morning. */
  lateNight: string[];
  /** Added to `homeEnd` in December. */
  december: string[];
  /** Searching for exactly one of these words (lower case) shows its message. */
  searchSecrets: Record<string, string>;
  /** Clicking the app's name while already on Home says these, one after another. */
  brandLines: string[];
  /** Said (with the "save" sound) back in the library after watching the last episode of a season... */
  seasonDone: (show: string, season: string) => string;
  /** ...or of a whole show. */
  showDone: (show: string) => string;
  /** Said in the player when the sleep timer has paused the video. */
  sleepDone: string;
  /** Said when a show's opening was skipped by itself, and when that's offered. */
  openingSkipped: string;
  openingOffer: string;
  /** Several episodes played without a touch: is anyone there? The second line says how to answer. */
  stillThere: string;
  stillThereHow: (episodes: number) => string;
  /** Someone's back after sleeping through episodes. `where`: "S1E12, at 14:05". */
  lastAwake: (where: string) => string;
  /** A subtitle file is held over the video. */
  dropSubtitles: string;
  /** The watch-time page: its name in the navigation and as its title, and what it says while empty. */
  statsTab: string;
  statsEmpty: string;
  /** An extra line under the page's title, given the seconds ever watched. None by default. */
  statsLine?: (seconds: number) => string;
  /** The names of its facts (the day with the most watching, episodes finished after midnight,
   *  the favourite day, the biggest binge) and of the hour watched most (shown by themes that show
   *  it on its own). */
  statsFacts: { longest: string; late: string; day: string; binge: string; peak: string };
  /** The mark on an episode that's filler, and on one that's partly filler. */
  fillerTag: string;
  fillerPartTag: string;
  /** Filler is next (`which`: "57 to 71" or "26", null when they aren't numbered in a row). */
  fillerAhead: (ahead: { which: string | null; count: number }) => string;
  /** The first offer to cover what hasn't been watched. */
  veilOffer: string;
  /** Over a film's name, between the episodes it came out between. */
  filmHere: string;
  /** A show is opened after a long break ("6 weeks"); and what the look back is called. */
  lookBack: (away: string) => string;
  storySoFar: string;
  /** "What shall we watch?": the button on Home; the three cards' heading; asking for others, and, once
   *  that's been done twice, for the app to pick; what it says then, and the way out of that; and when
   *  there's nothing that fits. */
  /** A controller is picked up (once each time the app runs)... */
  padHello: string;
  /** ...and when its battery is nearly empty. */
  padSleepy: string;
  tonight: { button: string; title: string; again: string; decide: string; decided: string; refuse: string; none: string };
  /** A movie page's "Check" button shows this in place of the description. None by default.
   *  Lines after the first that start with "* " get the same mark as a text box's first line. */
  check?: (movie: CheckInfo) => string;
  /** A season card's facts as a line of its own (`left`: the time still to watch, if any). None by
   *  default (the facts are listed). */
  seasonLine?: (season: { episodes: number; watched: number; left: string | null }) => string;
}

export interface CheckInfo {
  name: string;
  /** 0-100. */
  score: number | null;
  year: number | null;
  minutes: number | null;
  tagline: string | null;
  genres: string[];
}

const COPY: Copy = {
  searchPlaceholder: "Search",
  searchNone: "Nothing found. Try another word.",
  emptyTitle: "Your library is empty",
  emptyText: "Add the folders or drives where your anime, shows and movies live, and they'll appear here.",
  emptyScanTitle: "Nothing here yet",
  emptyScanText: "No videos were found in your folders so far. If a scan is running, they'll show up in a moment.",
  scanning: (place) => `Scanning${place ? ` ${place}` : ""}…`,
  homeEnd: [],
  lateNight: [],
  december: [],
  searchSecrets: {},
  brandLines: [],
  seasonDone: (show, season) => `${season} of ${show} finished. On to the next one!`,
  showDone: (show) => `You've finished ${show}. Every episode watched!`,
  sleepDone: "Sleep timer: paused. Good night!",
  openingSkipped: "Opening skipped",
  openingOffer: "Always skip this show's opening?",
  stillThere: "Still there?",
  stillThereHow: (n) => `${n} episodes went by on their own. Move the mouse and the next one plays.`,
  lastAwake: (where) => `You were last awake around ${where}.`,
  dropSubtitles: "Drop it to use these subtitles",
  fillerTag: "Filler",
  fillerPartTag: "Part filler",
  fillerAhead: (a) => `${areFiller(a)}. Skip ${a.count === 1 ? "it" : "them"}?`,
  veilOffer: "Hide spoilers until you've watched an episode?",
  filmHere: "This film came out here",
  lookBack: (away) => `It's been ${away}. A quick look back?`,
  storySoFar: "The story so far",
  padHello: "Controller in hand. Lean back.",
  padSleepy: "Your controller's battery is nearly empty.",
  tonight: {
    button: "What shall we watch?",
    title: "One of these?",
    again: "Three others",
    decide: "You pick, then",
    decided: "This one. Trust me.",
    refuse: "No, let me look around",
    none: "Nothing here fits that right now. Try asking for something else.",
  },
  statsTab: "Watch time",
  statsEmpty: "Nothing watched yet. Once you've watched something, how much and when shows up here.",
  statsFacts: { longest: "Longest day", late: "Night owl", day: "Favourite day", binge: "Biggest binge", peak: "Busiest hour" },
};

export function useCopy(): Copy {
  const theme = useThemeInfo();
  return { ...COPY, ...theme?.extras?.copy };
}
