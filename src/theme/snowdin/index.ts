// Snowdin: a cozy snowy town at night, after the little RPG this app's name comes from.
// Everything here (pixel art, sounds, wording) is made for Da Librarby; nothing is taken from the game.
import "@fontsource-variable/pixelify-sans";
import "./snowdin.css";
import type { Theme } from "../themes";
import type { CheckInfo } from "../copy";
import { areFiller } from "../../library/fillerRules";
import { HEART_RED, ICONS, heartScroll, setHeartColors } from "./art";
import { setScrollLook } from "../autoscroll";
import { SOUNDS } from "./sounds";
import Decor from "./Decor";
import TvDrawing from "./TvDrawing";
import Encounter from "./Encounter";
import { signClick } from "./sign";

/** The game's stat screen, for watching: LV goes up with hours watched (2 h for LV 2, 8 h for
 *  LV 3, 18 h for LV 4, ... up to LV 20), EXP is minutes watched, NEXT the minutes to the next LV. */
function statLine(seconds: number) {
  const hours = seconds / 3600;
  const lv = Math.min(20, 1 + Math.floor(Math.sqrt(hours / 2)));
  const exp = Math.floor(seconds / 60);
  const next = lv >= 20 ? 0 : Math.max(0, Math.ceil(2 * lv * lv * 60 - exp));
  return `* LV ${lv}    EXP ${exp}    NEXT ${next}`;
}

/** A remark about a movie, by its first genre that has one. */
const CHECK_REMARKS: Record<string, string> = {
  animation: "It's drawn by hand. Mostly.",
  family: "It smells like hot cocoa.",
  fantasy: "It believes in you.",
  comedy: "It tells you a joke. You laugh politely.",
  horror: "It's trying very hard to be scary.",
  romance: "It's blushing.",
  adventure: "It wants to go on an adventure. With you.",
  "science fiction": "It beeps at you.",
  action: "It's flexing.",
  drama: "It's having a moment.",
  music: "It hums a little tune.",
  mystery: "It knows something you don't.",
};

/** The game's CHECK on a movie: its length as HP, its score as ATK, its year as DEF. */
function checkLines(m: CheckInfo) {
  const stats = [m.minutes && `HP ${m.minutes}`, m.score != null && `ATK ${m.score}`, m.year && `DEF ${m.year}`].filter(Boolean);
  const remark = m.genres.map((g) => CHECK_REMARKS[g.toLowerCase()]).find(Boolean) ?? "It's waiting for you to press Play.";
  return [
    // The text box draws the first line's "*" itself.
    `${m.name.toUpperCase()}${stats.length ? ` - ${stats.join(" ")}` : ""}`,
    `* ${remark}`,
    m.tagline ? `* It says: "${m.tagline}"` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const SNOWDIN: Theme = {
  id: "snowdin",
  name: "Snowdin",
  description: "A cozy snowy town at night. Pixel text, warm windows, falling snow, little blips, and a red heart that follows you.",
  dark: true,
  extras: {
    options: [
      { id: "snow", label: "Falling snow", default: true },
      {
        id: "intro",
        label: "Battle start",
        hint: "Pressing Play starts like an encounter: the screen goes dark and the heart flashes.",
        default: true,
      },
      { id: "pointer", label: "Heart pointer", hint: "The mouse pointer becomes the heart.", default: true },
      {
        id: "heart",
        label: "Heart colour",
        kind: "color",
        // The seven colours a soul can have in the game.
        choices: [
          { value: HEART_RED, label: "Red: Determination" },
          { value: "#fca600", label: "Orange: Bravery" },
          { value: "#ffff00", label: "Yellow: Justice" },
          { value: "#00c000", label: "Green: Kindness" },
          { value: "#42fcff", label: "Light blue: Patience" },
          { value: "#003cff", label: "Blue: Integrity" },
          { value: "#d535d9", label: "Purple: Perseverance" },
        ],
        default: HEART_RED,
      },
      {
        id: "pointerOnly",
        label: "Colour only the pointer",
        hint: "The heart colour is used for the mouse pointer only; the other hearts stay red.",
        default: false,
      },
      { id: "typing", label: "Typing text", hint: "Descriptions type themselves out the first time you see them.", default: true },
      { id: "sounds", label: "Sounds", hint: "Little blips when you point at and pick things. Never during a video.", default: true },
      {
        id: "music",
        label: "Music",
        hint: "Your own music file, quietly in the background (see Your own files below). Never during a video.",
        choices: [
          { value: "off", label: "Off" },
          { value: "quiet", label: "Quiet" },
          { value: "normal", label: "Normal" },
          { value: "loud", label: "Loud" },
        ],
        default: "normal",
      },
      {
        id: "volume",
        label: "Sound volume",
        choices: [
          { value: "quiet", label: "Quiet" },
          { value: "normal", label: "Normal" },
          { value: "loud", label: "Loud" },
        ],
        default: "normal",
      },
    ],
    copy: {
      searchPlaceholder: "Search",
      searchNone: "* But nobody came.",
      fillerAhead: (a) => `* The path splits here. One side is snowed over.\n* (${areFiller(a)}.)`,
      veilOffer: "* The windows ahead are frosted over.\n* (Leave the frost on until you've watched an episode?)",
      filmHere: "* A film came out here.",
      lookBack: (away) => `* You've been gone for ${away}.\n* (Look back at your footprints?)`,
      padHello: "* You pick up the controller.\n* It's warm. Somebody has been sitting on it.\n* (It was the dog.)",
      padSleepy: "* Your controller is falling asleep.\n* (Its battery is nearly empty.)",
      tonight: {
        button: "What shall we watch?",
        title: "* Three presents in the snow. No name tags.",
        again: "Leave them. Look for others",
        decide: "Let the dog decide",
        decided: "* The dog sat down on this one. It won't move.",
        refuse: "Pet the dog and look around",
        none: "* You dig in the snow. There's only more snow.\n* (Try asking for something else.)",
      },
      emptyTitle: "* The shelves are empty.",
      emptyText: "* Add the folders or drives where your anime, shows and movies live, and they'll fill these shelves.",
      emptyScanTitle: "* Nothing on the shelves yet.",
      emptyScanText: "* No videos turned up so far. If the shelves are still being searched, they'll appear in a moment.",
      scanning: (place) => `* Looking through ${place || "the shelves"}…`,
      homeEnd: [
        "* The shelves are full of shows. It fills you with DETERMINATION.",
        "* You hear a dog snoring somewhere between the shelves.",
        "* The snow keeps falling outside. It's cozy in here.",
        "* Warm light spills out of the windows onto the snow.",
        "* Somewhere in town, someone is telling a terrible pun.",
        "* You feel like you're going to have a good time.",
      ],
      lateNight: [
        "* It's late. Someone motherly would want you in bed by now.",
        "* The whole town is asleep. Only the shelves are still awake.",
        "* It's past midnight. You hear a faint snore from the sentry station.",
      ],
      december: [
        "* Lights, presents and snow everywhere. It's Gyftmas in town.",
        "* Someone left a present under the tree. It's labelled \"for whoever is reading this\".",
      ],
      searchSecrets: {
        determination: "* You search the shelves for it... and find it was in you all along. You're filled with DETERMINATION.",
        librarby: "* It's spelled like that on purpose. Probably.",
        snowdin: "* You're already here. Welcome!",
        sans: "* You hear a rimshot somewhere in the distance.",
        papyrus: "* A tall skeleton would like you to know that he could find it much faster.",
        toriel: "* It smells like butterscotch-cinnamon pie in here.",
        dog: "* A little white dog runs off with your search. You let it.",
        "annoying dog": "* A little white dog runs off with your search. You let it.",
        "spaghetti": "* There is a plate of cold spaghetti here. Nobody is sure who made it.",
      },
      sleepDone: "* (You feel sleepy. The video paused for you.)",
      openingSkipped: "* (You skipped the opening.)",
      openingOffer: "* Skip this show's opening every time?",
      stillThere: "* ...\n* Are you asleep?",
      stillThereHow: (n) => `* (${n} episodes went by. Move the mouse to stay determined.)`,
      lastAwake: (where) => `* You were last awake around ${where}.\n* Someone had put a blanket on you.`,
      dropSubtitles: "* (Drop the subtitles here.)",
      statsTab: "Stat",
      statsEmpty: "* You haven't watched anything yet. Your STATs are waiting.",
      statsLine: statLine,
      check: checkLines,
      seasonDone: (show, season) => `* (${season} of ${show} complete. Your progress was saved.)`,
      seasonLine: ({ episodes, watched, left }) => {
        const eps = `${episodes} episode${episodes === 1 ? "" : "s"}`;
        if (watched >= episodes) return `* All ${eps} watched.\n* It fills you with DETERMINATION.`;
        const time = left ? ` About ${left} to go.` : "";
        if (watched === 0) return `* ${episodes === 1 ? "An episode blocks" : `${eps} block`} the way.${time}`;
        return `* You watched ${watched} of ${eps}.${time}`;
      },
      showDone: (show) => `* (You watched every episode of ${show}. It fills you with DETERMINATION.)`,
      brandLines: [
        "* It's the Librarby. Somebody misspelled the sign.",
        "* You think about fixing the sign. You decide it has character.",
        "* The sign is still misspelled.",
        "* You knock on the sign. Nobody's there.",
        "* It's still the Librarby. It fills you with determination.",
      ],
    },
    sounds: SOUNDS,
    ownFiles: {
      font: true,
      sounds: [
        { name: "move", label: "Pointing at something" },
        { name: "select", label: "Picking something" },
        { name: "back", label: "Going back" },
        { name: "save", label: "Saved / marked watched" },
        { name: "nope", label: "Nothing found" },
        { name: "text", label: "Text typing" },
        { name: "encounter-flicker", label: "Battle start: the heart flashing" },
        { name: "encounter-fly", label: "Battle start: the heart flying" },
      ],
      music: true,
    },
    typing: true,
    icons: ICONS,
    apply: (options) => {
      const color = String(options.heart ?? HEART_RED);
      setHeartColors(options.pointerOnly === true ? HEART_RED : color, color);
      document.documentElement.classList.toggle("sd-heart-pointer", options.pointer !== false);
      setScrollLook("snowdin", options.pointer !== false ? heartScroll(color) : null);
    },
    TvDrawing,
    Decor,
    PlayIntro: Encounter,
    brandClick: signClick,
  },
};
