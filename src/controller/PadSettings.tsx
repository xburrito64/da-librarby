// Settings → Controller: what's connected, how it feels, and what every button does.
import { usePad, setPadSettings, type PadSettings as Values } from "./pad";
import { PadSignFor } from "./PadSign";
import { KIND_NAMES, type PadButton } from "./rules";
import { feel, HELLO } from "./rumble";

const RUMBLES: [Values["rumble"], string][] = [
  ["off", "Off"],
  ["soft", "Soft"],
  ["full", "Full"],
];
const SIZES: [number, string][] = [
  [1, "The same"],
  [1.2, "Bigger"],
  [1.4, "Huge"],
];

const LIBRARY: [PadButton[], string][] = [
  [["ok"], "Open or play what's chosen"],
  [["back"], "One step back"],
  [["more"], "The menu a right click opens"],
  [["l3"], "Peek at what's covered"],
  [["search"], "Search, with a keyboard on the screen"],
  [["lb", "rb"], "The page or season beside this one"],
  [["lt", "rt"], "A screenful up or down"],
  [["view"], "What shall we watch?"],
  [["menu"], "Settings, or back to what plays in the corner"],
];
const VIDEO: [PadButton[], string][] = [
  [["ok"], "Pause and play"],
  [["left", "right"], "10 seconds back or on"],
  [["lt", "rt"], "Wind: the further you pull, the faster"],
  [["more"], "Whatever is offered: skip the opening, next episode"],
  [["search"], "What did they say?"],
  [["lb", "rb"], "The chapter before or after"],
  [["down"], "To the buttons on the screen"],
  [["menu"], "Sound and subtitles"],
  [["view"], "Who's in this?"],
  [["back"], "Back to the library"],
];

function Meanings({ title, list, kind }: { title: string; list: [PadButton[], string][]; kind: ReturnType<typeof usePad>["kind"] }) {
  return (
    <div className="shortcuts">
      <h4 className="shortcuts__group">{title}</h4>
      {list.map(([buttons, what]) => (
        <div key={what} className="shortcuts__row">
          <span className="shortcuts__keys">
            {buttons.map((b) => (
              <PadSignFor key={b} b={b} kind={kind} />
            ))}
          </span>
          <span className="shortcuts__what">{what}</span>
        </div>
      ))}
    </div>
  );
}

export default function PadSettings() {
  const { here, kind, name, battery, settings } = usePad();
  return (
    <section>
      <h3 className="settings__title">Controller</h3>
      <p className="settings__text">
        {here
          ? `${/pretend/i.test(name) ? KIND_NAMES[kind] : name || KIND_NAMES[kind]} is connected${battery != null ? `, its battery at ${battery}%` : ""}.`
          : "Plug one in or connect it over Bluetooth: Xbox, PlayStation, Nintendo Switch, Steam and most others work."}{" "}
        It's only used while Da Librarby is in front, so it never gets in the way of a game.
      </p>
      <div className="toggle-row choice-row">
        <span className="toggle-row__text">
          <span className="toggle-row__label">Vibration</span>
          <span className="toggle-row__hint">Little moments you can feel: a door that sticks, a present that opens, the end of a row.</span>
        </span>
        <span className="choice-row__choices" role="radiogroup" aria-label="Vibration">
          {RUMBLES.map(([value, label]) => (
            <button
              key={value}
              className={`choice ${settings.rumble === value ? "is-on" : ""}`}
              role="radio"
              aria-checked={settings.rumble === value}
              onClick={() => {
                setPadSettings({ rumble: value });
                feel(HELLO, true);
              }}
            >
              {label}
            </button>
          ))}
        </span>
      </div>
      <div className="toggle-row choice-row">
        <span className="toggle-row__text">
          <span className="toggle-row__label">From the sofa</span>
          <span className="toggle-row__hint">How big everything gets while you use the controller. A click of the mouse brings the usual size back.</span>
        </span>
        <span className="choice-row__choices" role="radiogroup" aria-label="From the sofa">
          {SIZES.map(([value, label]) => (
            <button key={value} className={`choice ${settings.size === value ? "is-on" : ""}`} role="radio" aria-checked={settings.size === value} onClick={() => setPadSettings({ size: value })}>
              {label}
            </button>
          ))}
        </span>
      </div>
      <Meanings title="In the library" list={LIBRARY} kind={kind} />
      <Meanings title="While watching" list={VIDEO} kind={kind} />
      <p className="settings__text">Pressing the right stick fills the screen, anywhere. In Snowdin, press the left one while nothing covered is chosen to say hello to the dog.</p>
    </section>
  );
}
