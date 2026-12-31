import { useId, useState, type SyntheticEvent } from "react";
import { addToAsk, removeQuestion, type Preparation } from "@/data/interviews";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./interview.module.css";

export function ToAsk({ jobId, questions }: { jobId: string; questions: Preparation["toAsk"] }) {
  const id = useId();
  const { run, busy, problem } = useAct();
  const [adding, setAdding] = useState(false);
  async function add(event: SyntheticEvent<HTMLFormElement>) {
    const typed = formText(event)("question");
    if (await run((n) => addToAsk(n, jobId, typed))) setAdding(false);
  }
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>What to ask them</h2>
      <ul className={styles.points}>
        {questions.map((q) => (
          <li key={q.id} className={styles.own}>
            <span>{q.question}</span>
            <Button
              look="text"
              aria-label={`Remove: ${q.question}`}
              onClick={() => void run((n) => removeQuestion(n, q.id))}
              disabled={busy}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form className={styles.form} onSubmit={(e) => void add(e)}>
          <TextField label="Your question" name="question" required autoFocus />
          <Button type="submit" disabled={busy}>
            Add it
          </Button>
        </form>
      ) : (
        <Button look="text" className={styles.after} onClick={() => setAdding(true)}>
          Add your own
        </Button>
      )}
      <Problem>{problem}</Problem>
    </section>
  );
}
