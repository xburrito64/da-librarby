// Settings: theme, library folders, online info (TMDB key).
import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
import { copiedText, copyForGrimoire, grimoireCopy, type Progress } from "./grimoire";
import { library, metadata, guessKind, img, updates, KIND_LABELS, type FolderHistory, type Library, type LibraryKind, type TitleSummary, type Update } from "./api";
import { SafetyCopies } from "./SafetyCopies";
import HomeSettings from "./HomeSettings";
import { VeilSetting } from "./VeilChoices";
import { getSetting, setSetting } from "../ui/settings";
import { AUTOPLAY_SECONDS, AUTOPLAY_SETTING } from "../player/useUpNext";
import { STILL_THERE_SETTING } from "../player/useSitting";
import { useCornerPlayerSetting } from "../player/corner";
import { UPDATES_SETTING } from "../ui/UpdateNote";
import { scaleSettings, setScale } from "../ui/scale";
import { THEMES, type ThemeOption } from "../theme/themes";
import { setSeasonalSwitch, setTheme, useSeasonalSwitch, useTheme, useThemeInfo } from "../theme/theme";
import { setThemeOption, useThemeOptions } from "../theme/options";
import { loadOwnFiles, musicFiles, openOwnFolder, useOwnFiles } from "../theme/ownFiles";
import { CheckIcon, CloseIcon, FolderIcon, RefreshIcon } from "../ui/icons";
import PadSettings from "../controller/PadSettings";
import { Stickers } from "../rating/Rating";
import { STYLES, type CoverMode, type TabMode } from "../rating/scale";
import { setRatingSettings, useRatingSettings } from "../rating/settings";

export type SettingsSection = "appearance" | "ratings" | "general" | "library" | "online" | "controller" | "shortcuts" | "about";

const SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: "appearance", label: "Appearance" },
  { id: "ratings", label: "Ratings" },
  { id: "general", label: "General" },
  { id: "library", label: "Library folders" },
  { id: "online", label: "Online info" },
  { id: "controller", label: "Controller" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "about", label: "About" },
];

interface Props {
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
  libraries: Library[];
  titles: TitleSummary[];
  onLibraries: (libraries: Library[]) => void;
  onError: (message: string) => void;
  onClose: () => void;
}

export default function Settings({ section, onSection, libraries, titles, onLibraries, onError, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__panel settings" role="dialog" aria-label="Settings">
        <aside className="settings__side">
          <h2 className="settings__heading">Settings</h2>
          {SECTIONS.map((s) => (
            <button key={s.id} className={`settings__nav ${section === s.id ? "is-active" : ""}`} onClick={() => onSection(s.id)}>
              {s.label}
            </button>
          ))}
        </aside>
        <div className="settings__main">
          <button className="icon-btn settings__close" onClick={onClose} title="Close (Esc)" data-sfx="back">
            <CloseIcon />
          </button>
          {section === "appearance" && <Appearance titles={titles} />}
          {section === "ratings" && <Ratings />}
          {section === "general" && <General titles={titles} onError={onError} />}
          {section === "library" && <Folders libraries={libraries} onChange={onLibraries} onError={onError} />}
          {section === "library" && <SafetyCopies onError={onError} />}
          {section === "library" && <GrimoireCopy onError={onError} />}
          {section === "online" && <Online onError={onError} />}
          {section === "controller" && <PadSettings />}
          {section === "shortcuts" && <Shortcuts />}
          {section === "about" && <About />}
        </div>
      </div>
    </div>
  );
}

/** How big everything is: grows with the window by itself, times the size picked here. */
function InterfaceSize() {
  const [{ percent, auto }, setState] = useState(scaleSettings);
  const change = (next: { percent?: number; auto?: boolean }) => {
    setScale(next);
    setState(scaleSettings());
  };
  return (
    <>
      <h3 className="settings__title">Interface size</h3>
      <p className="settings__text">Makes everything bigger or smaller: text, covers, buttons and pictures.</p>
      <div className="size-row">
        <input
          className="size-row__slider"
          type="range"
          min={70}
          max={160}
          step={5}
          value={percent}
          onChange={(e) => change({ percent: Number(e.target.value) })}
          aria-label="Interface size"
        />
        <span className="size-row__value">{percent}%</span>
        {percent !== 100 && (
          <button className="btn btn--small" onClick={() => change({ percent: 100 })}>
            Reset
          </button>
        )}
      </div>
      <button className="toggle-row" role="switch" aria-checked={auto} onClick={() => change({ auto: !auto })}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">Grow with the window</span>
          <span className="toggle-row__hint">In a big window (or full screen on a large monitor), everything gets bigger too.</span>
        </span>
        <span className={`toggle ${auto ? "is-on" : ""}`} />
      </button>
    </>
  );
}

function Appearance({ titles }: { titles: TitleSummary[] }) {
  const current = useTheme();
  // A few real covers for the little previews.
  const [sample] = useState(() => {
    const withCovers = titles.filter((t) => t.thumb);
    const withBanner = withCovers.find((t) => t.banner) ?? withCovers[0];
    return { name: withBanner?.name ?? "Da Librarby", banner: withBanner?.banner ?? null, covers: withCovers.slice(0, 4).map((t) => t.thumb) };
  });

  return (
    <section>
      <InterfaceSize />
      <h3 className="settings__title">Theme</h3>
      <p className="settings__text">Changes the whole look of the app right away. More themes can be added later.</p>
      <div className="themes">
        {THEMES.map((t) => (
          <button key={t.id} className={`theme-card ${current === t.id ? "is-active" : ""}`} onClick={() => setTheme(t.id)}>
            <span className="theme-card__preview" data-theme={t.id}>
              <span className="tprev">
                <span className="tprev__decor" aria-hidden="true" />
                <span className="tprev__bar">
                  <span className="tprev__brand">Da Librarby</span>
                  <span className="tprev__tabs">
                    <span className="tprev__tab is-active" />
                    <span className="tprev__tab" />
                    <span className="tprev__tab" />
                  </span>
                </span>
                <span className="tprev__hero">
                  {sample.banner && <img src={img(sample.banner)} alt="" />}
                  <span className="tprev__title">{sample.name}</span>
                  <span className="tprev__btn">Play</span>
                </span>
                <span className="tprev__row">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="tprev__cover">
                      {sample.covers[i] && <img src={img(sample.covers[i])} alt="" />}
                    </span>
                  ))}
                </span>
              </span>
            </span>
            <span className="theme-card__text">
              <span className="theme-card__name">
                {t.name}
                {current === t.id && <CheckIcon />}
              </span>
              <span className="theme-card__desc">{t.description}</span>
            </span>
          </button>
        ))}
      </div>
      <SeasonalSwitch />
      <ThemeOptions />
      <OwnFiles />
    </section>
  );
}

/** Hollow's Eve taking over by itself in October. */
function SeasonalSwitch() {
  const on = useSeasonalSwitch();
  return (
    <button className="toggle-row seasonal-row" role="switch" aria-checked={on} onClick={() => setSeasonalSwitch(!on)}>
      <span className="toggle-row__text">
        <span className="toggle-row__label">Hollow's Eve in October</span>
        <span className="toggle-row__hint">
          Switches to Hollow's Eve by itself for October; your own theme is back in November. Picking a theme yourself in October keeps it.
        </span>
      </span>
      <span className={`toggle ${on ? "is-on" : ""}`} />
    </button>
  );
}

/** The current theme's own settings, if it has any. */
function ThemeOptions() {
  const theme = useThemeInfo();
  const values = useThemeOptions();
  const options = theme?.extras?.options ?? [];
  if (!theme || options.length === 0) return null;
  return (
    <div className="theme-options">
      <h3 className="settings__title">{theme.name} options</h3>
      {options.map((o) =>
        o.kind === "color" ? (
          <ColorOption key={o.id} option={o} value={String(values[o.id] ?? o.default)} onChange={(v) => setThemeOption(theme.id, o.id, v)} />
        ) : o.choices ? (
          <div key={o.id} className="toggle-row choice-row">
            <span className="toggle-row__text">
              <span className="toggle-row__label">{o.label}</span>
              {o.hint && <span className="toggle-row__hint">{o.hint}</span>}
            </span>
            <span className="choice-row__choices" role="radiogroup" aria-label={o.label}>
              {o.choices.map((c) => (
                <button
                  key={c.value}
                  role="radio"
                  aria-checked={values[o.id] === c.value}
                  className={`choice ${values[o.id] === c.value ? "is-on" : ""}`}
                  style={c.font ? { fontFamily: c.font } : undefined}
                  onClick={() => setThemeOption(theme.id, o.id, c.value)}
                >
                  {c.image && <img className="choice__image" src={c.image} alt="" />}
                  {c.label}
                </button>
              ))}
            </span>
          </div>
        ) : (
          <button
            key={o.id}
            className="toggle-row"
            role="switch"
            aria-checked={values[o.id] !== false}
            onClick={() => setThemeOption(theme.id, o.id, values[o.id] === false)}
          >
            <span className="toggle-row__text">
              <span className="toggle-row__label">{o.label}</span>
              {o.hint && <span className="toggle-row__hint">{o.hint}</span>}
            </span>
            <span className={`toggle ${values[o.id] !== false ? "is-on" : ""}`} />
          </button>
        ),
      )}
    </div>
  );
}

/** A colour: the theme's presets as swatches, and one more for any colour at all. */
function ColorOption({ option, value, onChange }: { option: ThemeOption; value: string; onChange: (value: string) => void }) {
  const presets = option.choices ?? [];
  const preset = presets.find((c) => c.value.toLowerCase() === value.toLowerCase());
  return (
    <div className="toggle-row choice-row">
      <span className="toggle-row__text">
        <span className="toggle-row__label">{option.label}</span>
        <span className="toggle-row__hint">{preset ? preset.label : `Your own colour (${value.toUpperCase()})`}</span>
      </span>
      <span className="swatches" role="radiogroup" aria-label={option.label}>
        {presets.map((c) => (
          <button
            key={c.value}
            role="radio"
            aria-checked={c === preset}
            aria-label={c.label}
            title={c.label}
            className={`swatch ${c === preset ? "is-on" : ""}`}
            style={{ "--swatch": c.value } as React.CSSProperties}
            onClick={() => onChange(c.value)}
          >
            <span className="swatch__color" />
          </button>
        ))}
        <label className={`swatch swatch--custom ${preset ? "" : "is-on"}`} title="Pick any colour" style={{ "--swatch": value } as React.CSSProperties}>
          <span className="swatch__color" />
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Pick any colour" />
        </label>
      </span>
    </div>
  );
}

/** The current theme's own-files folder: which of the files it looks for are there. */
function OwnFiles() {
  const theme = useThemeInfo();
  const own = useOwnFiles();
  const wanted = theme?.extras?.ownFiles;
  if (!theme || !wanted) return null;
  const rows = [
    ...(wanted.font ? [{ name: "font", label: "Font" }] : []),
    ...(wanted.sounds ?? []),
    ...(wanted.music ? [{ name: "music", label: "Background music", optional: true }] : []),
  ];
  const found = (name: string) => own?.files.find((f) => f.name === name);
  return (
    <div className="own-files">
      <h3 className="settings__title">Your own files</h3>
      <p className="settings__text">
        Want a different font or sounds in {theme.name}
        {wanted.music ? ", or music in the background" : ""}? Put the files in its folder, named as below (a font as .ttf,
        .otf or .woff2; sounds{wanted.music ? " and music" : ""} as .ogg, .mp3 or .wav), then press Reload. They're used
        instead of the built-in ones and stay on this PC only.
        {wanted.music && " Several music files (music-1.ogg, music-2.ogg, ...) take turns."}
      </p>
      <div className="own-files__list">
        {rows.map((r) => {
          const tracks = r.name === "music" && own ? musicFiles(own) : [];
          const file = tracks[0] ?? found(r.name);
          const names = (tracks.length > 0 ? tracks : file ? [file] : []).map((f) => f.path.split(/[\\/]/).pop());
          return (
            <div key={r.name} className="own-files__row">
              <span className="own-files__label">{r.label}</span>
              <span className="own-files__name" title={names.join("\n")}>
                {names.length > 1 ? `${names.length} tracks: ${names.join(", ")}` : (names[0] ?? `${r.name}.…`)}
              </span>
              <span className={`own-files__state ${file ? "is-found" : ""}`}>
                {file ? "In use" : "optional" in r ? "Not added" : "Built-in"}
              </span>
            </div>
          );
        })}
      </div>
      <div className="field-row">
        <button className="btn btn--small" onClick={() => openOwnFolder(theme.id)}>
          <FolderIcon />
          Open folder
        </button>
        <button className="btn btn--small" onClick={() => loadOwnFiles(theme.id)}>
          <RefreshIcon />
          Reload
        </button>
      </div>
    </div>
  );
}

const TAB_MODES: { id: TabMode; label: string }[] = [
  { id: "corner", label: "Corner sticker" },
  { id: "under", label: "Under the name" },
  { id: "off", label: "Off" },
];

const COVER_MODES: { id: CoverMode; label: string }[] = [
  { id: "row", label: "Row of stickers" },
  { id: "hover", label: "When pointed at" },
  { id: "corner", label: "Corner sticker" },
  { id: "off", label: "Off" },
];

/** How ratings look: the style, on the covers, on season tabs and episodes. */
function Ratings() {
  const settings = useRatingSettings();
  const example = 87;
  return (
    <section>
      <h3 className="settings__title">Ratings</h3>
      <p className="settings__text">
        Rate shows, movies, seasons and episodes on their page, with a right-click, or on an episode's card. Every style shows the same rating its own
        way, so switching never loses one. (Here: 8.7 out of 10.)
      </p>
      <div className="rate-styles" role="radiogroup" aria-label="Rating style">
        {STYLES.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={settings.style === s.id}
            className={`rate-style ${settings.style === s.id ? "is-on" : ""}`}
            onClick={() => setRatingSettings({ style: s.id })}
          >
            <span className="rate-style__preview">
              {s.id === "score" ? <span className="rt-num rate-style__num">8.7</span> : <Stickers score={example} style={s.id} size={s.id === "feelings" ? 34 : 22} />}
            </span>
            <span className="rate-style__label">{s.label}</span>
            <span className="rate-style__hint">{s.hint}</span>
          </button>
        ))}
      </div>
      <div className="toggle-row choice-row">
        <span className="toggle-row__text">
          <span className="toggle-row__label">On the covers</span>
          <span className="toggle-row__hint">How a rated show or movie shows its rating on its cover.</span>
        </span>
        <span className="choice-row__choices" role="radiogroup" aria-label="On the covers">
          {COVER_MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={settings.covers === m.id}
              className={`choice ${settings.covers === m.id ? "is-on" : ""}`}
              onClick={() => setRatingSettings({ covers: m.id })}
            >
              {m.label}
            </button>
          ))}
        </span>
      </div>
      <div className="toggle-row choice-row">
        <span className="toggle-row__text">
          <span className="toggle-row__label">On the season tabs</span>
          <span className="toggle-row__hint">A rated season's tab: a sticker on its corner, or its rating under its name.</span>
        </span>
        <span className="choice-row__choices" role="radiogroup" aria-label="On the season tabs">
          {TAB_MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={settings.tabs === m.id}
              className={`choice ${settings.tabs === m.id ? "is-on" : ""}`}
              onClick={() => setRatingSettings({ tabs: m.id })}
            >
              {m.label}
            </button>
          ))}
        </span>
      </div>
      <button className="toggle-row" role="switch" aria-checked={settings.episodes} onClick={() => setRatingSettings({ episodes: !settings.episodes })}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">On episode pictures</span>
          <span className="toggle-row__hint">A small rating on each rated episode's picture. Off, it shows on the episode's card only.</span>
        </span>
        <span className={`toggle ${settings.episodes ? "is-on" : ""}`} />
      </button>
      <button className="toggle-row" role="switch" aria-checked={settings.favourites} onClick={() => setRatingSettings({ favourites: !settings.favourites })}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">"Your favourites" on Home</span>
          <span className="toggle-row__hint">A row of everything you rated 8 out of 10 or more (4 stars, "Loved it"), the best first.</span>
        </span>
        <span className={`toggle ${settings.favourites ? "is-on" : ""}`} />
      </button>
    </section>
  );
}

/** A setting that's on unless it was turned off. */
function useSwitch(key: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    getSetting<boolean>(key).then((v) => setOn(v !== false));
  }, [key]);
  const set = (next: boolean) => {
    setOn(next);
    setSetting(key, next ? null : false);
  };
  return [on, set];
}

const COUNTDOWNS = [5, 10, 20, 0];

/** What the player does by itself: the next episode, asking whether anyone's there, and openings. */
function Playing() {
  const [countdown, setCountdown] = useState(AUTOPLAY_SECONDS);
  const [stillThere, setStillThere] = useSwitch(STILL_THERE_SETTING);
  const [online, setOnline] = useSwitch("ui.aniskip");
  useEffect(() => {
    getSetting<number>(AUTOPLAY_SETTING).then((s) => typeof s === "number" && setCountdown(s));
  }, []);
  return (
    <>
      <div className="toggle-row choice-row">
        <span className="toggle-row__text">
          <span className="toggle-row__label">Next episode starts by itself</span>
          <span className="toggle-row__hint">How long its card counts down once an episode is over.</span>
        </span>
        <span className="choice-row__choices" role="radiogroup" aria-label="Next episode starts by itself">
          {COUNTDOWNS.map((s) => (
            <button
              key={s}
              className={`choice ${countdown === s ? "is-on" : ""}`}
              role="radio"
              aria-checked={countdown === s}
              onClick={() => {
                setCountdown(s);
                setSetting(AUTOPLAY_SETTING, s === AUTOPLAY_SECONDS ? null : s);
              }}
            >
              {s === 0 ? "Off" : `${s} s`}
            </button>
          ))}
        </span>
      </div>
      <button className="toggle-row" onClick={() => setStillThere(!stillThere)} role="switch" aria-checked={stillThere}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">Notice when I fall asleep</span>
          <span className="toggle-row__hint">
            When three episodes went by without a touch of the mouse or keyboard, the next one waits. When you're back, one press
            takes you to where you were last awake, and what played since is unwatched again.
          </span>
        </span>
        <span className={`toggle ${stillThere ? "is-on" : ""}`} />
      </button>
      <button className="toggle-row" onClick={() => setOnline(!online)} role="switch" aria-checked={online}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">Look up openings online</span>
          <span className="toggle-row__hint">
            "Skip intro" comes from the video's chapters and from comparing how episodes sound. For anime, AniSkip (a list made by
            viewers) fills in what's left: it's sent the show's number and the episode, nothing else.
          </span>
        </span>
        <span className={`toggle ${online ? "is-on" : ""}`} />
      </button>
    </>
  );
}

function General({ titles, onError }: { titles: TitleSummary[]; onError: (message: string) => void }) {
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [corner, setCorner] = useCornerPlayerSetting();

  useEffect(() => {
    autostartEnabled().then(setAutostart).catch(() => setAutostart(false));
  }, []);

  const toggle = () => {
    const next = !autostart;
    (next ? enableAutostart() : disableAutostart())
      .then(() => setAutostart(next))
      .catch((e) => onError(String(e)));
  };

  return (
    <section>
      <h3 className="settings__title">General</h3>
      <p className="settings__text">How the app starts, plays and keeps itself up to date.</p>
      <button className="toggle-row" onClick={toggle} disabled={autostart == null} role="switch" aria-checked={!!autostart}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">Start with Windows</span>
          <span className="toggle-row__hint">Opens minimized when you sign in, so your library is ready when you are.</span>
        </span>
        <span className={`toggle ${autostart ? "is-on" : ""}`} />
      </button>
      <button className="toggle-row" onClick={() => setCorner(!corner)} role="switch" aria-checked={corner}>
        <span className="toggle-row__text">
          <span className="toggle-row__label">Keep playing in the corner</span>
          <span className="toggle-row__hint">
            Going back to the library while something plays keeps it playing in a small box in the bottom right. Drag its top-left
            corner to resize it; its cross stops it.
          </span>
        </span>
        <span className={`toggle ${corner ? "is-on" : ""}`} />
      </button>
      <Playing />
      <VeilSetting />
      <div className="toggle-row toggle-row--info">
        <span className="toggle-row__text">
          <span className="toggle-row__label">Finds new files by itself</span>
          <span className="toggle-row__hint">
            Whenever you switch to the app it looks for new, renamed or deleted videos, and drives are noticed within seconds of
            being plugged in or removed. It never keeps a drive busy, so safely removing one still works.
          </span>
        </span>
      </div>
      <HomeSettings titles={titles} />
    </section>
  );
}

const SHORTCUTS: { group: string; keys: [string, string][] }[] = [
  {
    group: "While watching",
    keys: [
      ["Space / K", "Pause / play"],
      ["← / →", "Back / forward 5 seconds (with Shift: 30)"],
      ["J / L", "Back / forward 10 seconds"],
      [", / .", "One frame back / forward (pauses)"],
      ["↑ / ↓", "Volume up / down"],
      ["M", "Mute"],
      ["N", "Next episode"],
      ["W", "What did they say? Back 8 seconds, with subtitles until you're where you were"],
      ["G / H", "Subtitles earlier / later (remembered for the file)"],
      ["Drop a subtitle file", "Use it for this video from now on"],
      ["S", "Screenshot (saved to Pictures › Da Librarby)"],
      ["F", "Fullscreen"],
      ["P", "Mini player: a small video on top of other windows"],
      ["Esc", "Leave fullscreen or the mini player, then back to the library (it plays on in the corner)"],
      ["Click / double-click", "Pause / fullscreen (in the mini player: back to big)"],
      ["Drag the mini player", "Move it; drag its edges to resize"],
      ["Mouse wheel", "Volume"],
    ],
  },
  {
    group: "In the library",
    keys: [
      ["Arrow keys", "Move between covers, buttons and episodes"],
      ["Enter", "Open or play what's chosen"],
      ["Just start typing", "Search shows and episodes"],
      ["Right-click", "More options for a show, episode or card"],
      ["Esc", "Back from a show page, or clear the search"],
      ["Mouse back button", "Back from a show page or the player"],
    ],
  },
];

function Shortcuts() {
  return (
    <section>
      <h3 className="settings__title">Shortcuts</h3>
      <p className="settings__text">Keys and mouse moves that work around the app.</p>
      {SHORTCUTS.map((g) => (
        <div key={g.group} className="shortcuts">
          <h4 className="shortcuts__group">{g.group}</h4>
          {g.keys.map(([keys, what]) => (
            <div key={keys} className="shortcuts__row">
              <span className="shortcuts__keys">
                {keys.split(" / ").map((k, i) => (
                  <span key={i}>
                    {i > 0 && <span className="shortcuts__or">/</span>}
                    <kbd>{k}</kbd>
                  </span>
                ))}
              </span>
              <span className="shortcuts__what">{what}</span>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function About() {
  const [version, setVersion] = useState("");
  const [auto, setAuto] = useState(true);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ text: string; update?: Update } | null>(null);
  useEffect(() => {
    getVersion().then(setVersion).catch(() => {});
    getSetting<boolean>(UPDATES_SETTING).then((v) => setAuto(v !== false));
  }, []);
  const check = () => {
    setChecking(true);
    updates
      .check()
      .then((u) => setResult(u ? { text: `Version ${u.version} is out.`, update: u } : { text: "This is the newest version." }))
      .catch((e) => setResult({ text: String(e) }))
      .finally(() => setChecking(false));
  };
  return (
    <section>
      <h3 className="settings__title">Da Librarby {version && <span className="about__version">{version}</span>}</h3>
      <p className="settings__text">A personal library and player for your anime, shows and movies.</p>
      <div className="update-check">
        <button className="btn btn--small" onClick={check} disabled={checking}>
          <RefreshIcon />
          {checking ? "Looking…" : "Check for updates"}
        </button>
        {result && <span className="update-check__result">{result.text}</span>}
        {result?.update && (
          <button className="btn btn--small btn--primary" onClick={() => openUrl(result.update!.download ?? result.update!.page)}>
            Download
          </button>
        )}
      </div>
      <button
        className="toggle-row"
        role="switch"
        aria-checked={auto}
        onClick={() => {
          setAuto(!auto);
          setSetting(UPDATES_SETTING, !auto);
        }}
      >
        <span className="toggle-row__text">
          <span className="toggle-row__label">Look for updates by itself</span>
          <span className="toggle-row__hint">Asks GitHub now and then whether there's a newer version, and says so in a small note.</span>
        </span>
        <span className={`toggle ${auto ? "is-on" : ""}`} />
      </button>
      <div className="about">
        <p>
          <strong>Show and episode info</strong> comes from AniList (anime) and TMDB (shows, movies and anime episodes). This product
          uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
        <p>
          <strong>One Pace</strong> titles and descriptions come from the One Pace team's episode guide, gathered by the
          one-pace-metadata project.
        </p>
        <p>
          <strong>Filler episodes</strong> come from SkipTheFiller's open list (skipthefiller.com, CC BY 4.0), cut down to the shows
          that have any.
        </p>
        <p>
          <strong>Da Librarby</strong> is free software under the GNU General Public License, version 3 or later. Its source code
          is on GitHub at xburrito64/da-librarby.
        </p>
        <p>
          <strong>Playback</strong> is done by mpv (GPL), whose source code is at github.com/mpv-player/mpv. Controllers are read by SDL (zlib licence). Fonts (SIL Open Font License, via Fontsource): Manrope, Fraunces, Inter, Chakra Petch, JetBrains Mono,
          Fredoka, Nunito, Pixelify Sans, Creepster, Baloo 2, Germania One, Cinzel Decorative, Metamorphous, IM Fell English, Jolly Lodger,
          Pirata One, EB Garamond, Spectral, Almendra and Fondamento.
        </p>
      </div>
    </section>
  );
}

const TMDB_SIGNUP = "https://www.themoviedb.org/signup";
const TMDB_API = "https://www.themoviedb.org/settings/api";

function Online({ onError }: { onError: (message: string) => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [key, setKey] = useState("");

  useEffect(() => {
    metadata.tmdbKey().then(setSaved);
  }, []);

  const save = (value: string | null) =>
    metadata
      .setTmdbKey(value)
      .then(() => metadata.tmdbKey())
      .then((k) => {
        setSaved(k);
        setKey("");
      })
      .catch((e) => onError(String(e)));

  return (
    <section>
      <h3 className="settings__title">Online info</h3>
      <p className="settings__text">
        Covers, descriptions and episode names come from AniList (anime, no key needed) and TMDB (shows and movies). TMDB needs a
        free API key, which is stored only on this computer.
      </p>
      {!saved && (
        <ol className="key-steps">
          <li>
            <span>
              Make a free TMDB account (and confirm it from the email TMDB sends).
            </span>
            <button className="btn btn--small" onClick={() => openUrl(TMDB_SIGNUP)}>
              Open TMDB sign-up
            </button>
          </li>
          <li>
            <span>
              Signed in, open the API page and create a key: choose <em>Developer</em>, accept the terms, and describe the use as
              "Personal media library" (any website, like github.com, is fine).
            </span>
            <button className="btn btn--small" onClick={() => openUrl(TMDB_API)}>
              Open the API page
            </button>
          </li>
          <li>
            <span>
              Copy the <em>API Read Access Token</em> (the long one) or the <em>API Key</em>, paste it here and press Save. The
              covers and descriptions start coming in right away.
            </span>
          </li>
        </ol>
      )}
      <div className="field-row">
        <span className="field-row__label">{saved ? `TMDB key saved (${saved})` : "No TMDB key saved"}</span>
        {saved && (
          <button className="btn btn--small" onClick={() => save(null)}>
            Remove
          </button>
        )}
      </div>
      <form
        className="field-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim()) save(key);
        }}
      >
        <input
          className="input"
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={saved ? "Paste a new key to replace it" : "Paste your TMDB API key"}
          autoComplete="off"
          spellCheck={false}
        />
        <button className="btn btn--small btn--primary" type="submit" disabled={!key.trim()}>
          Save
        </button>
      </form>
    </section>
  );
}

/** "142 watched, 9 ratings and 2 on My List", or null. */
function hangsOn(f: FolderHistory) {
  const parts = [
    f.watched > 0 ? `${f.watched} watched` : null,
    f.ratings > 0 ? `${f.ratings} rating${f.ratings === 1 ? "" : "s"}` : null,
    f.listed > 0 ? `${f.listed} on My List` : null,
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? null);
}

function Folders({ libraries, onChange, onError }: { libraries: Library[]; onChange: (l: Library[]) => void; onError: (m: string) => void }) {
  const [pending, setPending] = useState<{ path: string; kind: LibraryKind } | null>(null);
  /** The folder being taken out, with what hangs on it. */
  const [removing, setRemoving] = useState<FolderHistory | null>(null);
  /** Folders taken out before, and the one about to be forgotten. */
  const [aside, setAside] = useState<FolderHistory[]>([]);
  const [forgetting, setForgetting] = useState<number | null>(null);
  const fail = (e: unknown) => onError(String(e));
  useEffect(() => {
    library.history(true).then(setAside).catch(() => {});
  }, [libraries]);

  const askRemove = (id: number) =>
    library
      .history(false)
      .then((all) => setRemoving(all.find((f) => f.id === id) ?? null))
      .catch(fail);

  const pick = async () => {
    const path = await open({ directory: true, multiple: false, title: "Choose a library folder" });
    if (typeof path === "string") setPending({ path, kind: guessKind(path) });
  };

  const add = () => {
    if (!pending) return;
    library
      .add(pending.path, pending.kind)
      .then((libs) => {
        onChange(libs);
        setPending(null);
      })
      .catch((e) => onError(String(e)));
  };

  return (
    <section>
      <h3 className="settings__title">Library folders</h3>
      <p className="settings__text">
        The folders (or whole drives) where your anime, shows and movies live. Folders named Anime, Cartoons, Shows or Movies inside
        them are sorted automatically.
      </p>
      {libraries.map((lib) => (
        <div key={lib.id} className="folder">
          <span className="folder__path">{lib.path}</span>
          <span className="folder__info">
            {KIND_LABELS[lib.kind]} · {lib.titleCount} title{lib.titleCount === 1 ? "" : "s"}
            {lib.online ? "" : " · offline"}
          </span>
          {removing?.id !== lib.id ? (
            <button className="btn btn--small" onClick={() => askRemove(lib.id)}>
              Remove…
            </button>
          ) : (
            <div className="ask folder__ask">
              <p className="ask__title">Take this folder out of the library?</p>
              <p className="ask__text">
                Its {removing.titles} title{removing.titles === 1 ? "" : "s"} won't show any more. The videos stay where they are, and
                {hangsOn(removing) ? ` ${hangsOn(removing)} are kept: add the folder again and it's all back.` : " you can add it again any time."}
              </p>
              <div className="ask__actions">
                <button
                  className="btn btn--small btn--primary"
                  onClick={() => {
                    setRemoving(null);
                    library.remove(lib.id).then(onChange).catch(fail);
                  }}
                >
                  Take it out
                </button>
                <button className="btn btn--small" onClick={() => setRemoving(null)}>
                  Leave it
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
      {aside.length > 0 && (
        <div className="aside-folders">
          <h4 className="aside-folders__title">Set aside</h4>
          {aside.map((f) => (
            <div key={f.id} className="folder folder--aside">
              <span className="folder__path">{f.path}</span>
              <span className="folder__info">{hangsOn(f) ?? "nothing watched"}</span>
              {forgetting !== f.id ? (
                <>
                  <button className="btn btn--small btn--primary" onClick={() => library.add(f.path, f.kind).then(onChange).catch(fail)}>
                    Bring back
                  </button>
                  <button className="btn btn--small" onClick={() => setForgetting(f.id)}>
                    Forget for good…
                  </button>
                </>
              ) : (
                <div className="ask folder__ask">
                  <p className="ask__title">Forget {f.path} for good?</p>
                  <p className="ask__text">
                    {hangsOn(f) ? `That erases ${hangsOn(f)}. ` : "Nothing in it was watched. "}
                    The videos aren't touched. Only a safety copy could bring it back.
                  </p>
                  <div className="ask__actions">
                    <button
                      className="btn btn--small btn--danger"
                      onClick={() => {
                        setForgetting(null);
                        library
                          .forget(f.id)
                          .then(() => library.history(true))
                          .then(setAside)
                          .catch(fail);
                      }}
                    >
                      Forget it
                    </button>
                    <button className="btn btn--small" onClick={() => setForgetting(null)}>
                      Keep it
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {pending ? (
        <div className="folder folder--new">
          <span className="folder__path">{pending.path}</span>
          <select className="input" value={pending.kind} onChange={(e) => setPending({ ...pending, kind: e.target.value as LibraryKind })}>
            <option value="anime">Anime</option>
            <option value="shows">Shows</option>
            <option value="movies">Movies</option>
          </select>
          <button className="btn btn--small btn--primary" onClick={add}>
            Add
          </button>
          <button className="btn btn--small" onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="field-row">
          <button className="btn btn--small btn--primary" onClick={pick}>
            Add folder…
          </button>
          <button className="btn btn--small" onClick={() => library.rescan()}>
            Look for new files
          </button>
        </div>
      )}
    </section>
  );
}

/** Copies the whole library for the owner's Grimoire app (see grimoire.ts), with how far it is. */
function GrimoireCopy({ onError }: { onError: (m: string) => void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const run = async () => {
    if (grimoireCopy.busy) return;
    grimoireCopy.busy = true;
    setSaid(null);
    setProgress({ done: 0, total: 0 });
    try {
      setSaid(copiedText(await copyForGrimoire("all", setProgress)));
    } catch (e) {
      onError(`Couldn't copy for Grimoire: ${String(e)}`);
    } finally {
      grimoireCopy.busy = false;
      setProgress(null);
    }
  };
  return (
    <section className="settings__more">
      <h3 className="settings__title">Grimoire</h3>
      <p className="settings__text">
        Copies what every file is (resolution, codec, audio, size, drive) for Grimoire's Torrented page. Files not looked at before
        are opened once, so the first time takes a while. One show at a time: right-click its cover.
      </p>
      <div className="field-row">
        <button className="btn btn--small" onClick={() => void run()} disabled={!!progress}>
          {progress ? (progress.total ? `Reading ${progress.done} of ${progress.total}…` : "Getting ready…") : "Copy everything for Grimoire"}
        </button>
      </div>
      {said && <p className="settings__text">{said}</p>}
    </section>
  );
}
