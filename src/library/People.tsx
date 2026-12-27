// People you can click: the cast on a show's or film's page, and a page with everything of one person that's
// in the library.
import { useCallback, useEffect, useRef, useState } from "react";
import { library, type Role, type Someone, type TitleDetail, type TitleSummary } from "./api";
import { Card } from "./Browse";
import { castOf, Face, playedAs } from "./Face";
import { BackIcon } from "../ui/icons";

export function PersonButton({ person, onPerson }: { person: { name: string; photo: string | null; note: string | null }; onPerson: (name: string) => void }) {
  return (
    <button className="person" onClick={() => onPerson(person.name)} title={`Everything with ${person.name} that's here`}>
      <Face name={person.name} photo={person.photo} />
      <span className="person__name">{person.name}</span>
      {person.note && <span className="person__role">{person.note}</span>}
    </button>
  );
}

export function Cast({ title, onPerson }: { title: TitleDetail; onPerson: (name: string) => void }) {
  const cast = castOf(title);
  if (cast.length === 0) return null;
  return (
    <section className="tp__section tp__cast">
      <h2 className="section-title">{title.kind === "anime" ? "Voices" : "Cast"}</h2>
      <div className="cast">
        {cast.map((p) => (
          <PersonButton key={`${p.name}-${p.character}`} person={{ name: p.name, photo: p.photo, note: playedAs(p.character) }} onPerson={onPerson} />
        ))}
      </div>
    </section>
  );
}

/** "Directed by A, B" / "Created by A": each a way to more of theirs. */
export function Makers({ title, onPerson }: { title: TitleDetail; onPerson: (name: string) => void }) {
  const names = (title.isMovie ? title.meta?.extra?.directors : title.people?.creators) ?? [];
  if (names.length === 0) return null;
  return (
    <div className="tp__credits">
      {title.isMovie ? "Directed by" : "Created by"}{" "}
      {names.slice(0, 3).map((name, i) => (
        <span key={name}>
          {i > 0 && ", "}
          <button className="link" onClick={() => onPerson(name)}>
            {name}
          </button>
        </span>
      ))}
      {names.length > 3 && ` and ${names.length - 3} more`}
    </div>
  );
}

export const roleText = (role: Role) => (role.job ? (role.job === "Director" ? "Directed it" : "Created it") : playedAs(role.character) ? `as ${playedAs(role.character)}` : "In the cast");

/** Someone's page: what of theirs is here. */
export function PersonPage({
  name,
  titles,
  covered,
  onBack,
  onOpen,
  onPlay,
  onScrolled,
}: {
  name: string;
  titles: TitleSummary[];
  /** A show page is open on top of it; it stays where it was. */
  covered: boolean;
  onBack: () => void;
  onOpen: (id: number, from?: HTMLElement | null) => void;
  onPlay: (titleId: number) => void;
  onScrolled: (scrolled: boolean) => void;
}) {
  const [person, setPerson] = useState<Someone | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(() => void library.person(name).then(setPerson), [name]);
  useEffect(() => {
    load();
    const off = library.onChanged(load);
    return () => void off.then((f) => f());
  }, [load]);
  useEffect(() => {
    if (!covered) onScrolled((ref.current?.scrollTop ?? 0) > 8);
  }, [covered, onScrolled]);

  const byId = new Map(titles.map((t) => [t.id, t]));
  // (The oldest first: a career, in order.)
  const roles = (person?.roles ?? [])
    .map((role) => ({ role, title: byId.get(role.titleId) }))
    .filter((r): r is { role: Role; title: TitleSummary } => !!r.title)
    .sort((a, b) => (a.title.year ?? 9999) - (b.title.year ?? 9999));
  const seen = roles.filter((r) => r.title.watched > 0).length;

  return (
    <div ref={ref} className={`view view--hero people-page ${covered ? "is-covered" : ""}`} onScroll={(e) => onScrolled(e.currentTarget.scrollTop > 8)}>
      <button className="btn btn--ghost btn--small tp__back" onClick={onBack} title="Back (Esc)" data-sfx="back">
        <BackIcon />
        Back
      </button>
      {person && (
        <section className="grid-page page-in">
          <header className="people-page__head">
            <Face name={person.name} photo={person.photo} />
            <div>
              <h1 className="grid-page__title">{person.name}</h1>
              <p className="people-page__sub">
                {roles.length === 1 ? "In one title here" : `In ${roles.length} titles here`}
                {seen > 0 && (seen < roles.length ? `. You know ${seen === 1 ? "one" : seen} of them already` : seen === 1 ? ", and you know it already" : ", and you know them all already")}
              </p>
            </div>
          </header>
          <div className="grid">
            {roles.map(({ role, title }) => (
              <div key={title.id} className="credit">
                <Card title={title} onOpen={onOpen} onPlay={onPlay} />
                <span className="credit__as">{roleText(role)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
