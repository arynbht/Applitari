import { useEffect, useState, type SyntheticEvent } from "react";
import { saidIt, savePlan } from "@/data/interviews";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextArea } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./interview.module.css";
import type { Talk } from "./talk";
import { Points } from "./talk-points";

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** The question, what to say, and how long it is taking. Nothing is recorded. */
export function Practice({ talk, onClose }: { talk: Talk; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, []);
  const said = async () => {
    if (await run((n) => saidIt(n, talk.ref))) onClose();
  };
  return (
    <Dialog title={talk.question} onClose={onClose}>
      <p className={styles.sub}>Say your answer aloud. Nobody is listening, and nothing is recorded.</p>
      <p className={styles.clock} role="timer" aria-label="Time so far">
        {Math.floor(seconds / 60)}:{twoDigits(seconds % 60)}
      </p>
      {talk.points.length > 0 ? <Points points={talk.points} /> : <p>You have no plan for this one yet.</p>}
      <Problem>{problem}</Problem>
      <div className={styles.dialogButtons}>
        <Button look="main" onClick={() => void said()} disabled={busy}>
          I said it
        </Button>
        <Button onClick={() => setSeconds(0)}>Start again</Button>
      </div>
    </Dialog>
  );
}

/** The person's own words for a question, which come before anything the app has. */
export function PlanDialog({ talk, onClose }: { talk: Talk; onClose: () => void }) {
  const { run, busy, problem } = useAct();
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const plan = formText(event)("plan");
    if (await run((n) => savePlan(n, talk.ref, plan))) onClose();
  }
  return (
    <Dialog title={talk.question} onClose={onClose}>
      <form className={styles.form} onSubmit={(e) => void save(e)}>
        <TextArea
          label="What you will say"
          name="plan"
          rows={5}
          defaultValue={talk.plan}
          hint="If you haven’t done it, say so first. Then the nearest true thing, and how you would learn it."
        />
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Keep it
        </Button>
      </form>
    </Dialog>
  );
}
