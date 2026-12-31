import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { finishGuide } from "@/data/guides";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./learn.module.css";

interface Props {
  skill: string;
  project: string;
  finished: boolean;
}

/** The small project, and the way it becomes proof. */
export function FinishGuide({ skill, project, finished }: Props) {
  const [asking, setAsking] = useState(false);
  const closed = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone by now, so focus goes to what took its place.
  useEffect(() => {
    if (finished && asking) closed.current?.focus();
  }, [finished, asking]);

  return (
    <section>
      <h2>The project</h2>
      <div className={styles.row}>
        <p>{project}</p>
        {finished ? (
          <p ref={closed} tabIndex={-1}>
            The gap is closed.{" "}
            <a className={styles.link} href={linkTo("proof")}>
              See it in My proof
            </a>
          </p>
        ) : (
          <div className={styles.buttons}>
            <Button look="main" onClick={() => setAsking(true)}>
              I finished the project
            </Button>
          </div>
        )}
      </div>
      {asking && !finished ? <FinishForm skill={skill} onClose={() => setAsking(false)} /> : null}
    </section>
  );
}

function FinishForm({ skill, onClose }: { skill: string; onClose: () => void }) {
  const { run, busy, problem } = useAct();

  function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event);
    const finished = { placeName: text("name"), factText: text("made"), url: text("link") };
    void run((n) => finishGuide(n, skill, finished));
  }

  return (
    <Dialog title="What did you make?" onClose={onClose}>
      <form className={styles.form} onSubmit={save}>
        <TextField label="What it is called" name="name" required autoFocus />
        <TextArea label="What you made, in one sentence" name="made" required maxLength={600} />
        <TextField label="A link to it, if there is one" name="link" inputMode="url" />
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={busy}>
            Add it to my proof
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
