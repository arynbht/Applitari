import { useEffect, useRef, useState, type ChangeEvent, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { allPlaces } from "@/data/facts";
import { capital, count, month, span } from "@/domain/words";
import type { Native } from "@/native/native";
import { pdfText } from "@/work/pdf-text";
import {
  alreadyThere,
  isSaved,
  readResume,
  saveImport,
  type FoundResume,
  type ImportPerson,
  type ImportPlace,
} from "@/work/read-resume";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Empty, Problem } from "@/ui/notice";
import styles from "./import-resume.module.css";
import { MONTH } from "./place-form";

interface Props {
  /** What was pasted before and not read yet. */
  typed?: string;
  onType?: (text: string) => void;
}

/** Reads an old résumé into places and facts, and saves the ones the person ticks. */
export function ImportResume({ typed = "", onType }: Props) {
  const [open, setOpen] = useState(false);
  // Kept out here, so that closing the window doesn't lose it.
  const [text, setText] = useState(typed);
  const type = (words: string) => {
    setText(words);
    onType?.(words);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>Read my résumé</Button>
      {/* Outside the blue field, whose button colours would reach into the window. */}
      {open
        ? createPortal(<ImportDialog text={text} onText={type} onClose={() => setOpen(false)} />, document.body)
        : null}
    </>
  );
}

interface DialogProps {
  text: string;
  onText: (text: string) => void;
  onClose: () => void;
}

function ImportDialog({ text, onText, onClose }: DialogProps) {
  const [found, setFound] = useState<FoundResume | null>(null);
  const saved = () => {
    onText("");
    onClose();
  };

  return (
    <Dialog title={found ? "What was found" : "Read my résumé"} onClose={onClose}>
      {found ? (
        <Found found={found} onSaved={saved} onAgain={() => setFound(null)} />
      ) : (
        <Paste text={text} onText={onText} onFound={setFound} />
      )}
    </Dialog>
  );
}

interface PasteProps {
  text: string;
  onText: (text: string) => void;
  onFound: (found: FoundResume) => void;
}

function Paste({ text, onText, onFound }: PasteProps) {
  const { run, busy, problem } = useAct();

  function read(event: SyntheticEvent) {
    event.preventDefault();
    void run(async (native) => onFound(await readResume(native, text)));
  }

  function choose({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0];
    // Cleared, so choosing the same file again reads it again.
    target.value = "";
    if (file) void run(async () => onText(await pdfText(new Uint8Array(await file.arrayBuffer()))));
  }

  return (
    <form onSubmit={read} className={styles.form}>
      <TextArea
        label="Your résumé"
        rows={10}
        value={text}
        onChange={(e) => onText(e.target.value)}
        hint="Claude reads these words and splits them into places and facts. Nothing is saved until you say so."
      />
      <TextField
        label="Or choose a PDF"
        type="file"
        accept="application/pdf,.pdf"
        disabled={busy}
        onChange={choose}
        hint="Its words appear in the box above."
      />
      <Problem>{problem}</Problem>
      <Button look="main" type="submit" disabled={busy}>
        {busy ? "Reading" : "Read it"}
      </Button>
    </form>
  );
}

const load = ({ db }: Native) => allPlaces(db);

interface FoundProps {
  found: FoundResume;
  onSaved: () => void;
  onAgain: () => void;
}

function Found({ found: { person, places, dropped }, onSaved, onAgain }: FoundProps) {
  const { run, busy, problem } = useAct();
  const { data: mine } = useLoad(load);
  const form = useRef<HTMLFormElement>(null);
  // The button that was pressed is gone, so a keyboard starts again at the top of the list.
  useEffect(() => form.current?.querySelector("input")?.focus(), []);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const chosen = ticked(places, said);
    const details = said("details") ? person : undefined;
    const saved = await run(async (native) => {
      if (chosen.length === 0 && !details) throw new Error("Tick what you want to add first.");
      // Only an end typed here: one Claude read can't be changed in this window.
      const backwards = chosen.find((p) => p.endUnread && p.started && p.ended && p.ended < p.started);
      if (backwards) throw new Error(`${backwards.name} ends before it starts.`);
      await saveImport(native, chosen, details);
    });
    if (saved) onSaved();
  }

  const leftOut = whyLeftOut(dropped);
  const known = alreadyThere(mine ?? [], places);
  const noneNamed = places.length === 0 && dropped.places > 0;
  const again = <Button onClick={onAgain}>Paste it again</Button>;

  if (places.length === 0 && !Object.values(person).some((detail) => detail.length > 0))
    return (
      <Empty action={again}>
        {noneNamed ? leftOut : "No places were found. Paste the part that says where you worked and what you did."}
      </Empty>
    );

  return (
    <form ref={form} onSubmit={(e) => void save(e)} className={styles.form}>
      {leftOut.map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
      {known > 0 ? (
        <p>
          {capital(count(known))} of these {known === 1 ? "is" : "are"} in your proof already, and won’t be added again.
        </p>
      ) : null}
      <Details person={person} />
      {places.map((place, i) => (
        <PlaceFound key={i} place={place} at={i} saved={isSaved(mine ?? [], place)} />
      ))}
      <Problem>{problem}</Problem>
      <Button look="main" type="submit" disabled={busy}>
        Add to my proof
      </Button>
      {noneNamed ? again : null}
    </form>
  );
}

/** The places with their ticked facts and typed ends. A place with no facts is ticked on its own. */
function ticked(places: ImportPlace[], said: (name: string) => string): ImportPlace[] {
  return places.flatMap((place, i) => {
    const facts = place.facts.filter((_, j) => said(`fact ${i} ${j}`));
    if (facts.length === 0 && !said(`place ${i}`)) return [];
    const ended = place.endUnread ? said(`ended ${i}`) || null : place.ended;
    return [{ ...place, facts, ended }];
  });
}

function whyLeftOut({ places, numbers, words, long }: FoundResume["dropped"]): string[] {
  const leftOut = (n: number, one: string) =>
    `${capital(count(n))} ${n === 1 ? `${one} was` : `${one}s were`} left out because`;
  const lines = (n: number) => leftOut(n, "line");
  return [
    places
      ? `${leftOut(places, "place")} ${places === 1 ? "its name isn’t" : "their names aren’t"} in your résumé.`
      : "",
    numbers ? `${lines(numbers)} ${numbers === 1 ? "its number isn’t" : "their numbers aren’t"} in your résumé.` : "",
    words ? `${lines(words)} ${words === 1 ? "it isn’t" : "they aren’t"} in your résumé’s own words.` : "",
    long
      ? `${lines(long)} ${long === 1 ? "it is" : "they are"} over 600 characters. Add the main points yourself.`
      : "",
  ].filter(Boolean);
}

function Details({ person: { name, email, phone, links } }: { person: ImportPerson }) {
  const details = [name, email, phone, ...links.map((l) => l.url)].filter(Boolean);
  if (details.length === 0) return null;
  return (
    <section aria-label="Your details">
      <h3 className={styles.name}>Your details</h3>
      <p className={styles.quiet}>Only the ones you haven’t written yet are added.</p>
      <Tick name="details">{details.join(", ")}</Tick>
    </section>
  );
}

interface PlaceFoundProps {
  place: ImportPlace;
  at: number;
  /** It is in the proof already, so an end given here would change nothing. */
  saved: boolean;
}

function PlaceFound({ place, at, saved }: PlaceFoundProps) {
  const { started, ended, endUnread } = place;
  const dates = endUnread ? started && `Started ${month(started)}` : span(started, ended);
  const when = [place.role, dates].filter(Boolean).join(". ");
  return (
    <section aria-label={place.name}>
      <h3 className={styles.name}>{place.name}</h3>
      {when ? <p className={styles.quiet}>{when}</p> : null}
      {endUnread && !saved ? (
        <div className={styles.ended}>
          <TextField label="When it ended" name={`ended ${at}`} {...MONTH} hint="Leave empty if you’re still there." />
        </div>
      ) : null}
      {place.facts.map((fact, i) => (
        <Tick key={i} name={`fact ${at} ${i}`}>
          {fact.text}
          {fact.skills.length > 0 ? <span className={styles.quiet}>{fact.skills.join(", ")}</span> : null}
        </Tick>
      ))}
      {place.facts.length === 0 ? <Tick name={`place ${at}`}>Add this place, with no facts yet.</Tick> : null}
    </section>
  );
}

function Tick({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className={styles.row}>
      <input type="checkbox" name={name} defaultChecked />
      <span>{children}</span>
    </label>
  );
}
