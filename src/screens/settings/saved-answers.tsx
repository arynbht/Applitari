import { useId, useState, type SyntheticEvent } from "react";
import { forgetAnswer, saveAnswer, savedAnswers } from "@/data/answers";
import { whyHeld, whyHeldEverywhere, type HeldWhy } from "@/data/held-answers";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { HeldBack } from "@/ui/held-back";
import { Empty, Problem } from "@/ui/notice";
import { SureQuestion } from "@/ui/sure-question";
import styles from "./settings.module.css";

async function load({ db }: Native) {
  const [saved, held, everywhere] = [await savedAnswers(db), await whyHeld(db), await whyHeldEverywhere(db)];
  return saved.map((a) => ({ ...a, held: everywhere(a.question), unsure: held(a.question) === "unsure" }));
}

type Saved = Awaited<ReturnType<typeof savedAnswers>>[number] & {
  held: HeldWhy | null;
  /** Whether the person still has to say that it asks nothing private before every form can have it. */
  unsure: boolean;
};

/** The answers used on every form. */
export function SavedAnswers() {
  const id = useId();
  const { data: answers, problem } = useLoad(load);
  const [adding, setAdding] = useState(false);

  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Saved answers</h2>
      <p className={styles.sub}>
        For every form. A new or changed answer goes into applications that wait for a yes. Forgetting one takes it out
        of every application that hasn’t gone out, and takes back your yes there.
      </p>
      {answers?.length === 0 ? <Empty>Nothing saved yet. Add an answer that forms keep asking for.</Empty> : null}
      <ul>
        {answers?.map((answer) => (
          <Row key={answer.key} saved={answer} />
        ))}
      </ul>
      <div className={styles.buttons}>
        <Button onClick={() => setAdding(true)}>Add an answer</Button>
      </div>
      <Problem>{problem}</Problem>
      {adding ? <AnswerForm onClose={() => setAdding(false)} /> : null}
    </section>
  );
}

function Row({ saved }: { saved: Saved }) {
  const { run, busy, problem } = useAct();
  const [changing, setChanging] = useState(false);

  return (
    <li className={styles.row}>
      <b className={styles.name}>{saved.question}</b>
      <span className={styles.choices}>
        {saved.held === "private" ? null : (
          <Button look="text" aria-label={`Change the answer to “${saved.question}”`} onClick={() => setChanging(true)}>
            Change
          </Button>
        )}
        <Button
          look="text"
          aria-label={`Forget the answer to “${saved.question}”`}
          onClick={() => void run(({ db }) => forgetAnswer(db, saved.key))}
          disabled={busy}
        >
          Forget
        </Button>
      </span>
      <span className={styles.words}>
        {saved.answer}
        <HeldBack why={saved.held} />
      </span>
      <Problem>{problem}</Problem>
      {changing ? <AnswerForm saved={saved} onClose={() => setChanging(false)} /> : null}
    </li>
  );
}

/** Adds an answer, or changes the words of a saved one. Its question stays as it is. */
function AnswerForm({ saved, onClose }: { saved?: Saved; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  const [typed, setTyped] = useState("");

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const question = saved?.question ?? said("question");
    const sure = said("sure") === "on";
    if (await run((native) => saveAnswer(native, question, said("answer"), { sure }))) onClose();
  }

  return (
    <Dialog title={saved ? "Change this answer" : "Add an answer"} onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void save(e)}>
        {saved ? (
          <p className={styles.name}>{saved.question}</p>
        ) : (
          <>
            <TextField
              label="Question"
              name="question"
              hint="If you already answered this one, the new answer replaces it."
              onChange={(e) => setTyped(e.target.value)}
            />
            <SureQuestion question={typed} />
          </>
        )}
        <TextArea label="Your answer" name="answer" defaultValue={saved?.answer} />
        {saved?.unsure ? <SureQuestion question={saved.question} /> : null}
        <Problem>{problem}</Problem>
        <div className={styles.buttons}>
          <Button look="main" type="submit" disabled={busy}>
            Save this answer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
