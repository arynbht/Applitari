import { useId, useRef, useState, type SyntheticEvent } from "react";
import { removeLine, rewordLine } from "@/data/resumes";
import type { ResumeLine as Line } from "@/domain/resume";
import { STANDING_LABEL } from "@/domain/standing";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextArea } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./resume.module.css";

interface Props {
  line: Line;
  /** After a yes, a line can be read but not changed. */
  locked: boolean;
  /** Something else is changing the résumé. */
  busy: boolean;
  onLeftOut: () => void;
}

/** One line on the page. Opened, it shows the fact it came from. */
export function ResumeLine({ line, locked, busy, onLeftOut }: Props) {
  const [open, setOpen] = useState(false);
  const behind = useId();

  return (
    <li>
      <button
        type="button"
        className={styles.line}
        aria-expanded={open}
        aria-controls={open ? behind : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className={styles.words}>{line.text}</span>
        <span className={`${styles.mark} ${styles[line.standing]}`}>{STANDING_LABEL[line.standing]}</span>
      </button>
      {open ? (
        <div id={behind} role="group" aria-label="Behind this line" className={styles.behind}>
          <p>In your words: {line.fact}</p>
          <p className={`${styles.standing} ${styles[line.standing]}`}>{STANDING_LABEL[line.standing]}</p>
          {locked ? null : <Actions line={line} busy={busy} onLeftOut={onLeftOut} />}
        </div>
      ) : null}
    </li>
  );
}

function Actions({ line, busy, onLeftOut }: Omit<Props, "locked">) {
  const act = useAct();
  const [changing, setChanging] = useState(false);
  const change = useRef<HTMLButtonElement>(null);
  const held = busy || act.busy;

  function stopChanging() {
    setChanging(false);
    change.current?.focus();
  }

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const text = formText(event)("text");
    if (await act.run(({ db }) => rewordLine(db, line.id, text))) stopChanging();
  }

  async function leaveOut() {
    if (await act.run(({ db }) => removeLine(db, line.id))) onLeftOut();
  }

  return (
    <>
      <div className={styles.buttons}>
        <Button ref={change} aria-expanded={changing} onClick={() => setChanging(!changing)} disabled={held}>
          Change the words
        </Button>
        <Button onClick={() => void leaveOut()} disabled={held}>
          Leave it out
        </Button>
      </div>
      {changing ? (
        <form onSubmit={(e) => void save(e)} className={styles.form}>
          <TextArea
            label="The line"
            name="text"
            required
            autoFocus
            maxLength={600}
            defaultValue={line.text}
            hint="It can’t state a number your fact doesn’t have."
          />
          <div className={styles.buttons}>
            <Button type="submit" disabled={held}>
              Save these words
            </Button>
            <Button onClick={stopChanging}>Keep it as it was</Button>
          </div>
        </form>
      ) : null}
      <Problem>{act.problem}</Problem>
    </>
  );
}
