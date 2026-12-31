import { useCallback, useId, useState, type SubmitEvent } from "react";
import { addAnswer, answersToRead, changeAnswer } from "@/data/answers";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Empty, Problem } from "@/ui/notice";
import { draftAnswer } from "@/work/draft-answer";
import styles from "./answers-dialog.module.css";

type ReadAnswer = Awaited<ReturnType<typeof answersToRead>>[number];

/**
 * One change to the answers at a time. It is held outside the window, so a draft still being
 * written is known after the window is closed and opened again.
 */
export function useAnswering() {
  const act = useAct();
  const [drafting, setDrafting] = useState(false);
  const draft = async (jobId: string, question: string) => {
    setDrafting(true);
    const drafted = await act.run((n) => draftAnswer(n, jobId, question));
    setDrafting(false);
    return drafted;
  };
  return { ...act, drafting, draft };
}

type Answering = ReturnType<typeof useAnswering>;

interface Props {
  jobId: string;
  /** After the yes, the answers can be read and not changed. */
  approved: boolean;
  answering: Answering;
  onClose: () => void;
}

/** What their form will be told, to read and change before saying yes. */
export function AnswersDialog({ jobId, approved, answering, onClose }: Props) {
  const load = useCallback((n: Native) => answersToRead(n.db, jobId), [jobId]);
  const { data: answers, problem } = useLoad(load);
  /** The key of the answer being changed, or "" for one more question. A key is never empty. */
  const [open, setOpenOnly] = useState<string | null>(null);
  const { forget } = answering;
  /** What went wrong belongs to the form it happened in, so it goes with that form. */
  const setOpen = (key: string | null) => {
    forget();
    setOpenOnly(key);
  };
  const add = approved ? null : open === "" ? (
    <NewAnswer jobId={jobId} answering={answering} onDone={() => setOpen(null)} />
  ) : (
    <Button onClick={() => setOpen("")} disabled={answering.busy}>
      Add a question from their form
    </Button>
  );

  return (
    <Dialog title="Your answers" onClose={onClose}>
      <div className={styles.body}>
        {approved ? <p>Take the approval back first to change an answer.</p> : null}
        <Problem>{problem}</Problem>
        {answers?.length === 0 ? (
          <Empty action={add}>There are no answers for this job yet.</Empty>
        ) : (
          <>
            <ul className={styles.rows}>
              {answers?.map((answer) => (
                <Row
                  key={answer.key}
                  jobId={jobId}
                  answer={answer}
                  approved={approved}
                  changing={open === answer.key}
                  setChanging={(changing) => setOpen(changing ? answer.key : null)}
                  answering={answering}
                />
              ))}
            </ul>
            {add}
          </>
        )}
        {answering.drafting ? <p role="status">Claude is drafting an answer from your facts.</p> : null}
      </div>
    </Dialog>
  );
}

interface RowProps {
  jobId: string;
  answer: ReadAnswer;
  approved: boolean;
  changing: boolean;
  setChanging: (changing: boolean) => void;
  answering: Answering;
}

function Row({ jobId, answer, approved, changing, setChanging, answering }: RowProps) {
  const id = useId();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    const said = formText(event);
    const saved = await answering.run((n) => changeAnswer(n, jobId, answer.key, said("answer")));
    if (saved) setChanging(false);
  }

  return (
    <li className={styles.row}>
      <h3 id={id}>{answer.question}</h3>
      {changing ? (
        <form className={styles.form} onSubmit={(e) => void save(e)}>
          <TextArea label="Your answer" name="answer" defaultValue={answer.answer} rows={5} required autoFocus />
          <Problem>{answering.problem}</Problem>
          <div className={styles.buttons}>
            <Button look="main" type="submit" disabled={answering.busy}>
              Save this answer
            </Button>
            <Button look="text" onClick={() => setChanging(false)}>
              Keep it as it was
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className={styles.answer}>{answer.answer}</p>
          {answer.drafted ? (
            <div className={styles.facts}>
              <p>Drafted from these facts of yours:</p>
              <ul>
                {answer.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {approved ? null : (
            <Button
              look="text"
              className={styles.change}
              onClick={() => setChanging(true)}
              disabled={answering.busy}
              aria-describedby={id}
            >
              Change the answer
            </Button>
          )}
        </>
      )}
    </li>
  );
}

function NewAnswer({ jobId, answering, onDone }: { jobId: string; answering: Answering; onDone: () => void }) {
  async function save(event: SubmitEvent<HTMLFormElement>) {
    const drafting = event.nativeEvent.submitter?.getAttribute("value") === "draft";
    const said = formText(event);
    const [question, answer] = [said("question"), said("answer")];
    const saved =
      drafting && !answer.trim()
        ? await answering.draft(jobId, question)
        : await answering.run(async (n) => {
            if (drafting) throw new Error("Empty the answer box to have it drafted, or save your own words.");
            await addAnswer(n, jobId, question, answer);
          });
    if (saved) onDone();
  }

  return (
    <form className={styles.form} onSubmit={(e) => void save(e)}>
      <TextField label="Their question" name="question" required autoFocus readOnly={answering.busy} />
      <TextArea
        label="Your answer"
        name="answer"
        rows={4}
        hint="Leave it empty to have it drafted."
        readOnly={answering.busy}
      />
      <Problem>{answering.problem}</Problem>
      <div className={styles.buttons}>
        <Button look="main" type="submit" disabled={answering.busy}>
          Save this answer
        </Button>
        <Button type="submit" value="draft" disabled={answering.busy}>
          Draft it from my facts
        </Button>
        <Button look="text" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
