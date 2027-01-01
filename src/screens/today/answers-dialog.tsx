import { useCallback, useId, useState, type SubmitEvent } from "react";
import { addAnswer, answersToRead, changeAnswer, companyOf } from "@/data/answers";
import { whyHeld, type HeldWhy } from "@/data/held-answers";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea, TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { HeldBack } from "@/ui/held-back";
import { Empty, Problem } from "@/ui/notice";
import { SureQuestion } from "@/ui/sure-question";
import { draftAnswer } from "@/work/draft-answer";
import styles from "./answers-dialog.module.css";

type ReadAnswer = Awaited<ReturnType<typeof answersToRead>>[number] & { held: HeldWhy | null };

async function loadAnswers({ db }: Native, jobId: string) {
  const [answers, company, held] = [await answersToRead(db, jobId), await companyOf(db, jobId), await whyHeld(db)];
  return { company, answers: answers.map((a): ReadAnswer => ({ ...a, held: held(a.question, company) })) };
}

interface Typed {
  question?: string;
  answer?: string;
}

/**
 * What was typed and not saved, by form: an answer's key, or "" for one more question. The form
 * typed in last comes last. Kept in memory per database and job, so it outlasts the window and a
 * look at another job.
 */
const halfWritten = new WeakMap<Native, Map<string, Map<string, Typed>>>();

function halfWrittenFor(native: Native, jobId: string): Map<string, Typed> {
  const jobs = halfWritten.get(native) ?? new Map<string, Map<string, Typed>>();
  halfWritten.set(native, jobs);
  const forms = jobs.get(jobId) ?? new Map<string, Typed>();
  jobs.set(jobId, forms);
  return forms;
}

/**
 * One change to the answers at a time. It is held outside the window, so a draft still being
 * written is known after the window is closed and opened again.
 */
export function useAnswering() {
  const act = useAct();
  const [drafting, setDrafting] = useState(false);
  /**
   * The key of the form that is open, "" for one more question (a key is never empty), or null for
   * none. Undefined until one is picked, which opens the one last typed in.
   */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const draft = async (jobId: string, question: string, sure: boolean) => {
    setDrafting(true);
    const drafted = await act.run((n) => draftAnswer(n, jobId, question, { sure }));
    setDrafting(false);
    return drafted;
  };
  return { ...act, drafting, draft, picked, setPicked };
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
  const load = useCallback((n: Native) => loadAnswers(n, jobId), [jobId]);
  const { data, problem } = useLoad(load);
  const answers = data?.answers;
  const { native } = useApp();
  const unsaved = halfWrittenFor(native, jobId);
  const { forget, picked, setPicked } = answering;
  const open = picked === undefined ? ([...unsaved.keys()].at(-1) ?? null) : picked;
  /** What went wrong belongs to the form it happened in, so it goes with that form. */
  const setOpen = (key: string | null) => {
    forget();
    setPicked(key);
  };
  const form: Form = {
    typed: (key) => unsaved.get(key),
    keep(key, typed) {
      unsaved.delete(key);
      if (typed) unsaved.set(key, typed);
      setPicked(key);
    },
    /** A save can finish after its window closed, so this leaves any other form as it is. */
    done(key) {
      unsaved.delete(key);
      setPicked((now) => (now === key || now === undefined ? null : now));
    },
  };
  const close = () => {
    setPicked(undefined);
    onClose();
  };
  const add = approved ? null : open === "" ? (
    <NewAnswer jobId={jobId} company={data?.company} answering={answering} form={form} onCancel={() => setOpen(null)} />
  ) : (
    <Button onClick={() => setOpen("")} disabled={answering.busy}>
      Add a question from their form
    </Button>
  );

  return (
    <Dialog title="Your answers" onClose={close}>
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
                  changing={!approved && open === answer.key}
                  setChanging={(changing) => setOpen(changing ? answer.key : null)}
                  answering={answering}
                  form={form}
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

/** What a form keeps while it is half-written. */
interface Form {
  typed: (key: string) => Typed | undefined;
  /** Without `typed` there is nothing half-written to keep. */
  keep: (key: string, typed?: Typed) => void;
  /** Lets go of what was typed and closes its form. */
  done: (key: string) => void;
}

interface RowProps {
  jobId: string;
  answer: ReadAnswer;
  approved: boolean;
  changing: boolean;
  setChanging: (changing: boolean) => void;
  answering: Answering;
  form: Form;
}

function Row({ jobId, answer, approved, changing, setChanging, answering, form }: RowProps) {
  const id = useId();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    const said = formText(event);
    const saved = await answering.run((n) =>
      changeAnswer(n, jobId, answer.key, said("answer"), { sure: said("sure") === "on" }),
    );
    if (saved) form.done(answer.key);
  }

  return (
    <li className={styles.row}>
      <h3 id={id}>{answer.question}</h3>
      {changing ? (
        <form className={styles.form} onSubmit={(e) => void save(e)}>
          <TextArea
            label="Your answer"
            name="answer"
            defaultValue={form.typed(answer.key)?.answer ?? answer.answer}
            onChange={({ target: { value } }) =>
              form.keep(answer.key, value === answer.answer ? undefined : { answer: value })
            }
            rows={5}
            required
            autoFocus
          />
          {answer.held === "unsure" ? <SureQuestion question={answer.question} /> : null}
          <Problem>{answering.problem}</Problem>
          <div className={styles.buttons}>
            <Button look="main" type="submit" disabled={answering.busy}>
              Save this answer
            </Button>
            <Button look="text" onClick={() => form.done(answer.key)}>
              Keep it as it was
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className={styles.answer}>{answer.answer}</p>
          <HeldBack why={answer.held} />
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
          {approved || answer.held === "private" ? null : (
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

interface NewAnswerProps {
  jobId: string;
  company: string | undefined;
  answering: Answering;
  form: Form;
  onCancel: () => void;
}

function NewAnswer({ jobId, company, answering, form, onCancel }: NewAnswerProps) {
  const typed = form.typed("");
  const [asked, setAsked] = useState(typed?.question ?? "");
  const keep = (box: Typed) => {
    const both = { ...form.typed(""), ...box };
    form.keep("", both.question || both.answer ? both : undefined);
  };

  async function save(event: SubmitEvent<HTMLFormElement>) {
    const drafting = event.nativeEvent.submitter?.getAttribute("value") === "draft";
    const said = formText(event);
    const [question, answer, sure] = [said("question"), said("answer"), said("sure") === "on"];
    const saved =
      drafting && !answer.trim()
        ? await answering.draft(jobId, question, sure)
        : await answering.run(async (n) => {
            if (drafting) throw new Error("Empty the answer box to have it drafted, or save your own words.");
            await addAnswer(n, jobId, question, answer, { sure });
          });
    if (saved) form.done("");
  }

  return (
    <form className={styles.form} onSubmit={(e) => void save(e)}>
      <TextField
        label="Their question"
        name="question"
        defaultValue={typed?.question}
        onChange={(e) => {
          setAsked(e.target.value);
          keep({ question: e.target.value });
        }}
        required
        autoFocus
        readOnly={answering.busy}
      />
      <SureQuestion question={asked} company={company} />
      <TextArea
        label="Your answer"
        name="answer"
        defaultValue={typed?.answer}
        onChange={(e) => keep({ answer: e.target.value })}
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
        <Button look="text" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
