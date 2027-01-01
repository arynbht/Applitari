import { useState, type ReactNode } from "react";
import { allPlaces, type Fact, type Place } from "@/data/facts";
import { capital, count, span } from "@/domain/words";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { FactForm } from "./fact-form";
import { FactRow } from "./fact-row";
import { PlaceForm } from "./place-form";
import styles from "./proof.module.css";

const load = ({ db }: Native) => allPlaces(db);

/** Everything the person can claim, what proves it, and what still rests on their word. */
export function ProofScreen({ importer }: { importer?: ReactNode }) {
  const { data: places, problem } = useLoad(load);
  const [adding, setAdding] = useState(false);

  if (!places) return <PageTop here="proof" title={problem ? "Your proof didn’t load." : ""} more={problem} />;

  const actions = (
    <div className={styles.actions}>
      <Button look="main" onClick={() => setAdding(true)}>
        Add a place
      </Button>
      {importer}
      {places.length > 0 ? (
        <a className={styles.versions} href={linkTo("versions")}>
          Your résumé versions
        </a>
      ) : null}
    </div>
  );

  return (
    <>
      {places.length === 0 ? (
        <>
          <PageTop here="proof" title="Your proof is empty." />
          <div className="band">
            <Empty action={actions}>Add a place where you worked, studied or made something, then what you did.</Empty>
          </div>
        </>
      ) : (
        <>
          <PageTop here="proof" {...headline(places.flatMap((p) => p.facts))}>
            {actions}
          </PageTop>
          <div className={`band ${styles.places}`}>
            {places.map((place) => (
              <PlaceFacts key={place.id} place={place} />
            ))}
          </div>
        </>
      )}
      <Problem>{problem}</Problem>
      {adding ? <PlaceForm onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function headline(facts: Fact[]) {
  const all = facts.length;
  if (all === 0) return { title: "You have no facts yet." };
  const proven = facts.filter((f) => f.standing === "proven").length;
  const word = all - proven;
  const title = `You have ${count(all)} ${all === 1 ? "fact" : "facts"}.`;
  if (proven === 0) return { title, more: "None is proven yet." };
  return {
    title,
    good: `${capital(count(proven))} ${proven === 1 ? "is" : "are"} proven.`,
    more: word > 0 ? `${capital(count(word))} ${word === 1 ? "is" : "are"} on your word.` : null,
  };
}

function PlaceFacts({ place }: { place: Place }) {
  const [open, setOpen] = useState<"fact" | "place" | null>(null);
  const close = () => setOpen(null);
  const when = [place.role, span(place.started, place.ended)].filter(Boolean).join(". ");

  return (
    <section>
      <header className={styles.head}>
        <h2>{place.name}</h2>
        {when ? <p>{when}</p> : null}
        <Button look="text" aria-label={`Change ${place.name}`} onClick={() => setOpen("place")}>
          Change
        </Button>
      </header>
      <ul>
        {place.facts.map((fact) => (
          <FactRow key={fact.id} fact={fact} />
        ))}
      </ul>
      <Button
        look="text"
        className={styles.add}
        aria-label={`Add a fact to ${place.name}`}
        onClick={() => setOpen("fact")}
      >
        Add a fact
      </Button>
      {open === "fact" ? <FactForm placeId={place.id} onClose={close} /> : null}
      {open === "place" ? <PlaceForm place={place} onClose={close} /> : null}
    </section>
  );
}
