// Where the spoiler veil is chosen: the offer the first time, a show page's own menu, and Settings.
import { useCopy } from "../theme/copy";
import { useContextMenu } from "../ui/ContextMenu";
import { CheckIcon, UndoIcon } from "../ui/icons";
import Typed from "../ui/Typed";
import type { TitleDetail } from "./api";
import { FULL_VEIL, isOn, NO_VEIL, setShowVeil, setVeil, useVeil, veilAnswered, type Veil } from "./veilRules";

/** The first time a show nobody started is opened: cover what hasn't been watched? */
export function VeilOffer({ title }: { title: TitleDetail }) {
  const copy = useCopy();
  const { all, shows, asked, loaded } = useVeil();
  const episodes = title.files.filter((f) => f.role === "episode");
  const fresh = !title.isMovie && episodes.length > 1 && episodes.every((f) => !f.seen && !f.progress);
  if (!loaded || asked || isOn(all) || shows[title.id] || !fresh) return null;
  return (
    <div className="ask veil-offer" role="group" aria-label="Hide spoilers?">
      <Typed as="p" className="ask__title" text={copy.veilOffer} />
      <p className="ask__text">
        Pictures, titles and descriptions of episodes stay covered until you've watched them. Rest the mouse on one to peek.
      </p>
      <div className="ask__actions">
        <button className="btn btn--small btn--primary" onClick={() => setVeil(FULL_VEIL)} data-sfx="save">
          Yes, everywhere
        </button>
        <button className="btn btn--small" onClick={() => setShowVeil(title.id, FULL_VEIL)} data-sfx="save">
          Only in this show
        </button>
        <button className="btn btn--small" onClick={veilAnswered} data-sfx="back">
          No, show everything
        </button>
      </div>
    </div>
  );
}

const PARTS: [keyof Veil, string][] = [
  ["pictures", "Pictures"],
  ["names", "Titles"],
  ["texts", "Descriptions"],
];

/** "Spoilers hidden" on a show's page: opens a menu with what's covered in this show. */
export function VeilLink({ title }: { title: TitleDetail }) {
  const openMenu = useContextMenu();
  const { all, shows, of } = useVeil();
  if (title.isMovie || !title.files.some((f) => f.role === "episode")) return null;
  const veil = of(title.id);
  const own = shows[title.id];
  return (
    <button
      className="tp__notelink"
      title="What stays covered until you've watched it, in this show"
      onClick={(e) =>
        openMenu(e, [
          ...PARTS.map(([part, label]) => ({
            label: `Hide ${label.toLowerCase()} until watched`,
            icon: veil[part] ? <CheckIcon /> : null,
            onSelect: () => setShowVeil(title.id, { ...veil, [part]: !veil[part] }),
          })),
          "divider" as const,
          isOn(veil)
            ? { label: "Show everything in this show", onSelect: () => setShowVeil(title.id, isOn(all) ? NO_VEIL : null) }
            : { label: "Hide all spoilers in this show", onSelect: () => setShowVeil(title.id, isOn(all) ? null : FULL_VEIL) },
          ...(own ? [{ label: "Same as in Settings", icon: <UndoIcon />, onSelect: () => setShowVeil(title.id, null) }] : []),
        ])
      }
    >
      {isOn(veil) ? "Spoilers hidden" : "Hide spoilers"}
    </button>
  );
}

/** Settings: the same three, for every show. */
export function VeilSetting() {
  const { all } = useVeil();
  return (
    <div className="toggle-row choice-row">
      <span className="toggle-row__text">
        <span className="toggle-row__label">Hide spoilers</span>
        <span className="toggle-row__hint">
          What stays covered of an episode until you've watched it. Rest the mouse on it to peek. A show can have its own choice, on its page.
        </span>
      </span>
      <span className="choice-row__choices">
        {PARTS.map(([part, label]) => (
          <button
            key={part}
            role="checkbox"
            aria-checked={all[part]}
            className={`choice ${all[part] ? "is-on" : ""}`}
            onClick={() => setVeil({ ...all, [part]: !all[part] })}
          >
            {label}
          </button>
        ))}
      </span>
    </div>
  );
}
