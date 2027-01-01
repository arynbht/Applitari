import { useId, useState, type SyntheticEvent } from "react";
import { addAsked, addInterview, changeInterview, removeInterview, type Preparation } from "@/data/interviews";
import { isOver, lengthOf, timeOf, type Interview } from "@/domain/applied";
import { hasEnded } from "@/domain/coming-up";
import { longDay, weekday } from "@/domain/days";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { InterviewFields, readInterview } from "./interview-fields";
import { ThankYou } from "./thank-you";
import styles from "./interview.module.css";

const fullDay = (day: string) => `${weekday(day)}, ${longDay(day)}`;

/** Each interview with this employer, and what to write down once one is over. */
export function Interviews({ it, clock }: { it: Preparation; clock: string }) {
  const [times, after] = [useId(), useId()];
  const [changing, setChanging] = useState<Interview | "new" | null>(null);
  const [writing, setWriting] = useState<Interview | null>(null);
  const { run, problem } = useAct();
  const [thanking, setThanking] = useState<Preparation["interviews"][number] | null>(null);
  const over = it.interviews.filter((i) => isOver(i, clock));
  const last = over.at(-1);
  return (
    <>
      <section aria-labelledby={times}>
        <h2 id={times}>When</h2>
        <ul className={styles.times}>
          {it.interviews.map((i) => (
            <li key={i.id}>
              <span>
                {timeOf(i, fullDay)}
                {lengthOf(i) ? <small>{lengthOf(i)}</small> : null}
                {i.withWhom ? <small>With {i.withWhom}</small> : null}
                {i.place ? <small>{i.place}</small> : null}
              </span>
              {i.link && !hasEnded(i, clock) ? (
                <Button look="text" onClick={() => void run((n) => n.openUrl(i.link))}>
                  Join
                </Button>
              ) : null}
              <Button look="text" aria-label={`Change ${timeOf(i, longDay)}`} onClick={() => setChanging(i)}>
                Change
              </Button>
            </li>
          ))}
        </ul>
        <Problem>{problem}</Problem>
        <Button look="text" className={styles.after} onClick={() => setChanging("new")}>
          {it.interviews.length > 0 ? "Add another" : "Add the interview"}
        </Button>
      </section>
      <section aria-labelledby={after}>
        <h2 id={after}>Afterwards</h2>
        <p className={styles.line}>
          {over.length > 0
            ? "What they really asked goes into your next one."
            : "Write down what they really asked. It goes into your next one."}
        </p>
        {over.map((i) => (
          <Button key={i.id} className={styles.write} onClick={() => setWriting(i)}>
            {over.length === 1
              ? "Write down what they really asked"
              : `Write down what they asked on ${longDay(i.day)}`}
          </Button>
        ))}
        {last ? (
          <Button look="text" className={styles.after} onClick={() => setThanking(last)}>
            {last.thanked === "sent" ? "Write another thank-you" : "Write a thank-you"}
          </Button>
        ) : null}
      </section>
      {thanking ? <ThankYou interview={{ ...it, ...thanking }} onClose={() => setThanking(null)} /> : null}
      {changing ? (
        <TimeDialog jobId={it.jobId} time={changing === "new" ? null : changing} onClose={() => setChanging(null)} />
      ) : null}
      {writing ? <WriteDown jobId={it.jobId} interview={writing} onClose={() => setWriting(null)} /> : null}
    </>
  );
}

interface TimeProps {
  jobId: string;
  /** Null for a new one. */
  time: Interview | null;
  onClose: () => void;
}

function TimeDialog({ jobId, time, onClose }: TimeProps) {
  const { run, busy, problem } = useAct();
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const typed = readInterview(formText(event));
    if (await run((n) => (time ? changeInterview(n, time.id, typed) : addInterview(n, jobId, typed)))) onClose();
  }
  const remove = async (id: string) => {
    if (await run((n) => removeInterview(n, id))) onClose();
  };
  return (
    <Dialog title={time ? "Change the interview" : "Add an interview"} onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void save(e)}>
        <InterviewFields time={time ?? undefined} />
        <Problem>{problem}</Problem>
        <div className={styles.dialogButtons}>
          <Button look="main" type="submit" disabled={busy}>
            Keep it
          </Button>
          {time ? (
            <Button onClick={() => void remove(time.id)} disabled={busy}>
              It was called off
            </Button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}

function WriteDown({ jobId, interview, onClose }: { jobId: string; interview: Interview; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const typed = formText(event)("questions");
    if (await run((n) => addAsked(n, jobId, interview.id, typed))) onClose();
  }
  return (
    <Dialog title="What did they really ask?" onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void save(e)}>
        <TextArea
          label="Their questions"
          name="questions"
          rows={6}
          required
          hint="One on each line, as you remember them."
        />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Keep them
        </Button>
      </form>
    </Dialog>
  );
}
