import { useCallback, useEffect, useId, useRef, useState } from "react";
import { goWithoutLetter, letterFor, putLetterBack, writeLetter, type SavedLetter } from "@/data/letters";
import type { Resume } from "@/domain/resume";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { draftLetter } from "@/work/draft-letter";
import { LetterDownloads } from "./letter-downloads";
import styles from "./letter.module.css";

interface Typed {
  text: string;
  /** Written from a blank page, so it leans on none of the facts behind the last one. */
  afresh: boolean;
}

/** What was typed and not saved, by job. It outlasts a look at another screen. */
const halfWritten = new WeakMap<Native, Map<string, Typed>>();

function halfWrittenIn(native: Native): Map<string, Typed> {
  const jobs = halfWritten.get(native) ?? new Map<string, Typed>();
  halfWritten.set(native, jobs);
  return jobs;
}

interface Props {
  jobId: string;
  company: string;
  person: Resume["person"];
  /** How far the application is. Only one waiting for a yes can have its letter changed. */
  state: string;
}

/** The cover letter beside a job's résumé: have it drafted, change it, take it away, or go without. */
export function CoverLetter({ jobId, company, person, state }: Props) {
  const id = useId();
  const { native } = useApp();
  const { data: letter, problem } = useLoad(useCallback((n: Native) => letterFor(n.db, jobId), [jobId]));
  const act = useAct();
  const [typing, setTyping] = useState(() => halfWrittenIn(native).get(jobId) ?? null);
  const [drafting, setDrafting] = useState(false);
  const [asking, setAsking] = useState(false);
  const part = useRef<HTMLElement>(null);
  const loaded = letter !== undefined;
  const toLetter = () => part.current?.focus({ preventScroll: true });

  // Today leads straight to the letter, which on a phone is far below the résumé.
  useEffect(() => {
    if (loaded && window.location.hash.endsWith("/letter")) part.current?.focus();
  }, [loaded]);

  if (letter === undefined) return <Problem>{problem}</Problem>;
  if (state !== "ready") return <Settled letter={letter} state={state} company={company} person={person} />;

  function type(next: Typed | null) {
    setTyping(next);
    if (next) halfWrittenIn(native).set(jobId, next);
    else halfWrittenIn(native).delete(jobId);
  }

  function write(next: Typed) {
    setAsking(false);
    type(next);
  }

  function stopWriting() {
    type(null);
    toLetter();
  }

  async function save(typed: Typed) {
    if (await act.run((n) => writeLetter(n, jobId, typed.text, typed))) stopWriting();
  }

  /** The button pressed is gone once it worked, so the letter takes the focus. */
  async function choose(what: typeof putLetterBack) {
    if (await act.run(({ db }) => what(db, jobId))) toLetter();
  }

  async function draft() {
    setAsking(false);
    setDrafting(true);
    const stillWanted = () => !halfWrittenIn(native).has(jobId);
    await act.run((n) => draftLetter(n, jobId, { mineToo: true, stillWanted }));
    setDrafting(false);
  }

  const fromBlank = () => write({ text: "", afresh: true });

  return (
    <section ref={part} tabIndex={-1} className={styles.letter} aria-labelledby={id}>
      <h2 id={id}>Your cover letter</h2>
      {typing ? (
        <LetterForm
          typed={typing}
          busy={act.busy}
          keep={letter ? "Keep it as it was" : "Never mind"}
          onType={type}
          onSave={(typed) => void save(typed)}
          onKeep={stopWriting}
        />
      ) : letter ? (
        <>
          <p>{whereItStands(letter)}</p>
          <div className={`${styles.page} ${letter.leftOut ? styles.out : ""}`}>{letter.text}</div>
          <Choices
            leftOut={letter.leftOut}
            busy={act.busy}
            onSend={() => void choose(putLetterBack)}
            onChange={() => write({ text: letter.text, afresh: false })}
            onStartAgain={() => setAsking(true)}
            onGoWithout={() => void choose(goWithoutLetter)}
          />
          <LetterDownloads company={company} letter={{ person, text: letter.text }} />
          {letter.drafted ? <LeansOn facts={letter.facts} /> : null}
        </>
      ) : (
        <>
          <p>None goes along yet. Many jobs don’t ask for one.</p>
          <div className={styles.buttons}>
            <Button onClick={() => void draft()} disabled={act.busy}>
              Draft it from my facts
            </Button>
            <Button onClick={fromBlank}>Write it myself</Button>
          </div>
        </>
      )}
      {drafting ? <p role="status">Claude is drafting your letter from your facts.</p> : null}
      <Problem>{act.problem ?? problem}</Problem>
      {asking ? (
        <StartAgain
          yours={letter?.drafted === 0}
          onDraft={() => void draft()}
          onBlank={fromBlank}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </section>
  );
}

/** After the yes, the letter can be read and taken away, and not changed. */
function Settled({ letter, state, company, person }: Omit<Props, "jobId"> & { letter: SavedLetter | null }) {
  const waiting = state === "approved" || state === "filled";
  if (letter?.leftOut !== null)
    return (
      <section className={styles.letter}>
        <h2>No cover letter</h2>
        <p>{waiting ? "You approved this application without one." : "This application went out without one."}</p>
      </section>
    );
  return (
    <section className={styles.letter}>
      <h2>Your cover letter</h2>
      <p>{waiting ? "You approved this letter with the résumé." : "As it was sent."}</p>
      <div className={styles.page}>{letter.text}</div>
      <LetterDownloads company={company} letter={{ person, text: letter.text }} />
    </section>
  );
}

interface ChoicesProps {
  leftOut: SavedLetter["leftOut"];
  busy: boolean;
  onSend: () => void;
  onChange: () => void;
  onStartAgain: () => void;
  onGoWithout: () => void;
}

function Choices({ leftOut, busy, onSend, onChange, onStartAgain, onGoWithout }: ChoicesProps) {
  return (
    <div className={styles.buttons}>
      {leftOut ? (
        <Button onClick={onSend} disabled={busy}>
          Send it along
        </Button>
      ) : null}
      <Button onClick={onChange} disabled={busy}>
        Change the letter
      </Button>
      <Button onClick={onStartAgain} disabled={busy}>
        Start the letter again
      </Button>
      {leftOut === "you" ? null : (
        <Button onClick={onGoWithout} disabled={busy}>
          Go without one
        </Button>
      )}
    </div>
  );
}

function whereItStands({ leftOut, drafted }: SavedLetter): string {
  if (leftOut === "fact")
    return "Something it says about you has changed in My proof, so it stays behind for now. Read it, then change it or send it along.";
  if (leftOut === "you") return "You go without one. Its words are kept here.";
  return drafted ? "Drafted from your facts. Read it before you approve." : "In your own words.";
}

function LeansOn({ facts }: { facts: string[] }) {
  return (
    <div className={styles.facts}>
      <p>It leans on these facts of yours:</p>
      <ul>
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
    </div>
  );
}

interface FormProps {
  typed: Typed;
  busy: boolean;
  /** What leaving the form without saving is called. */
  keep: string;
  onType: (typed: Typed) => void;
  onSave: (typed: Typed) => void;
  onKeep: () => void;
}

function LetterForm({ typed, busy, keep, onType, onSave, onKeep }: FormProps) {
  return (
    <form className={styles.form} onSubmit={(event) => onSave({ ...typed, text: formText(event)("letter") })}>
      <TextArea
        label="The letter"
        name="letter"
        rows={16}
        required
        autoFocus
        defaultValue={typed.text}
        onChange={(e) => onType({ ...typed, text: e.target.value })}
        hint="From the greeting to your name. Your own words aren’t checked against your facts."
      />
      <div className={styles.buttons}>
        <Button type="submit" disabled={busy}>
          Save the letter
        </Button>
        <Button look="text" onClick={onKeep}>
          {keep}
        </Button>
      </div>
    </form>
  );
}

interface StartAgainProps {
  /** The person wrote the letter that is there now. */
  yours: boolean;
  onDraft: () => void;
  onBlank: () => void;
  onClose: () => void;
}

function StartAgain({ yours, onDraft, onBlank, onClose }: StartAgainProps) {
  return (
    <Dialog title="Start the letter again?" onClose={onClose}>
      <p>
        {yours ? "You wrote this one, and a new draft replaces your words." : "A new draft replaces this one."} If you
        write on a blank page, this one stays until you save another.
      </p>
      <div className={`${styles.buttons} ${styles.asked}`}>
        <Button look="main" autoFocus={!yours} onClick={onDraft}>
          Draft a new one
        </Button>
        <Button autoFocus={yours} onClick={onBlank}>
          Write on a blank page
        </Button>
      </div>
    </Dialog>
  );
}
