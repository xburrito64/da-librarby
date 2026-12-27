// Settings → General: which rows Home shows and in what order, and the titles hidden from the shelves.
import type { TitleSummary } from "./api";
import { moved, ROWS, setHidden, setHome, useHidden, useHome, wholeOrder, type RowId } from "./homeRules";
import { setRatingSettings, useRatingSettings } from "../rating/settings";
import { ChevronDown, ChevronUp } from "../ui/icons";

export default function HomeSettings({ titles }: { titles: TitleSummary[] }) {
  const { order, off } = useHome();
  const { favourites } = useRatingSettings();
  const hidden = useHidden();
  const isOn = (id: RowId) => (id === "favourites" ? favourites : !off.includes(id));
  const toggle = (id: RowId) => {
    if (id === "favourites") setRatingSettings({ favourites: !favourites });
    else setHome({ order, off: isOn(id) ? [...off, id] : off.filter((r) => r !== id) });
  };
  const changed = off.length > 0 || order.some((id, i) => id !== wholeOrder([])[i]);
  const away = titles.filter((t) => hidden.has(t.id));

  return (
    <>
      <h3 className="settings__title settings__title--next">Home</h3>
      <p className="settings__text">Which rows it shows, and in what order. (On Home itself, right-click a row's name.)</p>
      <ul className="home-rows">
        {order.map((id, i) => {
          const label = ROWS.find((r) => r.id === id)!.label;
          return (
            <li key={id} className={`home-rows__row ${isOn(id) ? "" : "is-off"}`}>
              <button className="icon-btn" disabled={i === 0} onClick={() => setHome({ order: moved(order, id, -1, () => true), off })} title="Move up">
                <ChevronUp />
              </button>
              <button className="icon-btn" disabled={i === order.length - 1} onClick={() => setHome({ order: moved(order, id, 1, () => true), off })} title="Move down">
                <ChevronDown />
              </button>
              <button className="home-rows__name" role="switch" aria-checked={isOn(id)} onClick={() => toggle(id)}>
                <span>{label}</span>
                <span className={`toggle ${isOn(id) ? "is-on" : ""}`} />
              </button>
            </li>
          );
        })}
      </ul>
      {changed && (
        <p className="settings__text">
          <button className="link" onClick={() => setHome(null)} data-sfx="back">
            Back to the usual order
          </button>
        </p>
      )}
      {away.length > 0 && (
        <>
          <h3 className="settings__title settings__title--next">Hidden from the shelves</h3>
          <p className="settings__text">Still on your drive, with their history. Searching finds them too.</p>
          <ul className="home-rows">
            {away.map((t) => (
              <li key={t.id} className="home-rows__row">
                <span className="home-rows__name">{t.name}</span>
                <button className="btn btn--small" onClick={() => setHidden(t.id, false)} data-sfx="save">
                  Put back
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
