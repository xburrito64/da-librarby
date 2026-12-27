// Someone's photo (or their initials), and who's in a show or film: for the library and the player.
import { img, type Person, type TitleDetail } from "./api";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function Face({ name, photo }: { name: string; photo: string | null }) {
  return (
    <span className="person__photo">
      {photo ? (
        <img src={img(photo)} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add("is-loaded")} />
      ) : (
        <span className="person__initials">{initials(name)}</span>
      )}
    </span>
  );
}

/** Who somebody plays, without the "(voice)" that goes without saying. */
export const playedAs = (character: string | null) => character?.replace(/\s*\((voice|archive footage|uncredited)[^)]*\)/gi, "").trim() || null;

/** Who's in a show or film. */
export const castOf = (title: TitleDetail): Person[] => (title.isMovie ? title.meta?.extra?.cast : title.people?.cast) ?? [];
