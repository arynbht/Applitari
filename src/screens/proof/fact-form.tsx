import { useRef, useState, type SyntheticEvent } from "react";
import { flushSync } from "react-dom";
import { retireFact, saveFact, type Fact } from "@/data/facts";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./proof.module.css";

interface Props {
  placeId: string;
  /** The fact to change. Without one, the form adds a fact. */
  fact?: Fact;
  onClose: () => void;
}

/** A fact's words and skills. Taking it out is asked about once, in the same window. */
export function FactForm({ placeId, fact, onClose }: Props) {
  const { run, busy, problem } = useAct();
  const [asking, setAsking] = useState(false);
  const words = useRef<HTMLTextAreaElement>(null);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const draft = { id: fact?.id, placeId, text: said("text"), skills: said("skills").split(",") };
    if (await run((native) => saveFact(native, draft))) onClose();
  }

  const title = asking ? "Take this fact out?" : fact ? "Change this fact" : "Add a fact";

  return (
    <Dialog title={title} onClose={onClose}>
      {/* Hidden while asking, so "Keep it" comes back to what was typed. */}
      <form onSubmit={(e) => void save(e)} className={styles.form} hidden={asking}>
        <TextArea
          label="What you did"
          name="text"
          ref={words}
          required
          maxLength={600}
          defaultValue={fact?.text}
          hint={
            fact
              ? "If you change the words, an application you approved with them waits for your yes again."
              : undefined
          }
        />
        <TextField
          label="Skills"
          name="skills"
          defaultValue={fact?.skills.join(", ")}
          hint="Separated by commas, such as “React, TypeScript”."
        />
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={busy}>
            Save
          </Button>
          {fact ? <Button onClick={() => setAsking(true)}>Take it out</Button> : null}
        </div>
      </form>
      {asking && fact ? (
        <TakeOut
          factId={fact.id}
          onDone={onClose}
          onKeep={() => {
            flushSync(() => setAsking(false));
            words.current?.focus();
          }}
        />
      ) : null}
    </Dialog>
  );
}

function TakeOut({ factId, onDone, onKeep }: { factId: string; onDone: () => void; onKeep: () => void }) {
  const { run, busy, problem } = useAct();

  async function takeOut() {
    if (await run((native) => retireFact(native, factId))) onDone();
  }

  return (
    <div className={styles.form}>
      <p>
        It stops counting for any job, and you can’t bring it back. Its line leaves every résumé you haven’t sent, and
        an application you approved with it waits for your yes again.
      </p>
      <Problem>{problem}</Problem>
      <div className={styles.buttons}>
        <Button look="main" onClick={() => void takeOut()} disabled={busy}>
          Take it out
        </Button>
        <Button autoFocus onClick={onKeep}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
