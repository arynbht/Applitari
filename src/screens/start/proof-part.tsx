import type { SyntheticEvent } from "react";
import { forgetTyped, type Typed } from "@/data/start";
import { count } from "@/domain/words";
import { ImportResume } from "@/screens/proof/import-resume";
import { MONTH } from "@/screens/proof/place-form";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { SelectField, TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { saveImport, type ImportPlace } from "@/work/read-resume";
import type { PartProps } from "./start-screen";
import styles from "./start.module.css";
import { useTyped } from "./use-typed";

/** An old résumé brought in, or a first job written by hand. */
export function ProofPart({ start, places, typed, onDone, skip }: PartProps) {
  const resume = useTyped("resume");
  const facts = places.reduce((sum, place) => sum + place.facts.length, 0);
  return (
    <div className={styles.sides}>
      <section aria-labelledby="bring" className={styles.form}>
        <h2 id="bring">Bring in an old résumé</h2>
        {start.left.includes("claude") ? (
          <p>
            Claude splits it into facts, and it isn’t set up yet.{" "}
            <a href={linkTo("start", "claude")}>Set up Claude Code</a> first, or write one job down by hand.
          </p>
        ) : (
          <p>Paste it or choose a PDF. Claude splits it into facts in your own words, and you tick the ones to keep.</p>
        )}
        <div className={styles.buttons}>
          <ImportResume typed={typed.resume?.text} onType={(text) => resume.keep({ text })} />
        </div>
        <Problem>{resume.problem}</Problem>
        {facts > 0 ? (
          <>
            <p role="status" className={styles.says}>
              You have {count(facts)} {facts === 1 ? "fact" : "facts"} from {count(places.length)}{" "}
              {places.length === 1 ? "place" : "places"}.
            </p>
            <p>On My proof you can change them, and add links that show they are true.</p>
            <div className={styles.buttons}>
              <Button look="main" onClick={onDone}>
                Go on
              </Button>
            </div>
          </>
        ) : (
          <div className={styles.buttons}>{skip}</div>
        )}
      </section>
      <FirstJob key={facts} typed={typed.proof} more={facts > 0} />
    </div>
  );
}

function FirstJob({ typed = {}, more }: { typed?: Typed; more: boolean }) {
  const { run, busy, problem } = useAct();
  const typing = useTyped("proof");

  function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const [name, did] = [said("name").trim(), said("did").trim()];
    const place: ImportPlace = {
      kind: said("kind") as ImportPlace["kind"],
      name,
      role: said("role").trim(),
      town: "",
      started: said("started") || null,
      ended: said("ended") || null,
      facts: [{ text: did, skills: [] }],
    };
    void run(async (n) => {
      if (!name) throw new Error("Write where it was.");
      if (!did) throw new Error("Write one thing you did there.");
      if (place.started && place.ended && place.ended < place.started) throw new Error("That ends before it starts.");
      // Let go of first: what is saved shows an empty form for the next one.
      await forgetTyped(n.db, "proof");
      await saveImport(n, [place]);
    });
  }

  return (
    <section aria-labelledby="by-hand" className={styles.form}>
      <h2 id="by-hand">{more ? "Write down another one" : "Or write one job down"}</h2>
      <form className={styles.form} onSubmit={save} onChange={typing.onChange}>
        <div className={styles.pair}>
          <SelectField label="What it was" name="kind" defaultValue={typed.kind}>
            <option value="work">A job</option>
            <option value="project">A project</option>
            <option value="study">Study</option>
          </SelectField>
          <TextField label="Where" name="name" defaultValue={typed.name} hint="The employer, project or school." />
          <TextField label="Your role or course" name="role" defaultValue={typed.role} />
          <div className={styles.pair}>
            <TextField label="Started" name="started" {...MONTH} defaultValue={typed.started} />
            <TextField label="Ended" name="ended" {...MONTH} defaultValue={typed.ended} hint="Empty if still there." />
          </div>
        </div>
        <TextArea
          label="One thing you did there"
          name="did"
          rows={3}
          maxLength={600}
          defaultValue={typed.did}
          hint="A plain sentence, with a number if you have one. You can add more later."
        />
        <Problem>{problem ?? typing.problem}</Problem>
        <div className={styles.buttons}>
          <Button look={more ? "second" : "main"} type="submit" disabled={busy}>
            Add it
          </Button>
        </div>
      </form>
    </section>
  );
}
