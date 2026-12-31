import { useState, type SyntheticEvent } from "react";
import { addInterview } from "@/data/interviews";
import { recordReply, type Reply, type SentJob } from "@/data/sent";
import { dayOf } from "@/domain/days";
import { InterviewFields, readInterview } from "@/screens/interview/interview-fields";
import { useAct, useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import styles from "./applied.module.css";

const REPLIES: [Reply, string][] = [
  ["interview", "They want to talk"],
  ["heard", "They wrote back, nothing decided"],
  ["offer", "They made an offer"],
  ["rejected", "They said no"],
];

/** Writes down what an employer said, the day they said it, and when they want to talk. */
export function TheyAnswered({ job, onClose }: { job: SentJob; onClose: () => void }) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const [reply, setReply] = useState<Reply>("interview");
  const today = dayOf(native.now());

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    const said = formText(event);
    const time = reply === "interview" ? readInterview(said) : null;
    const on = said("on");
    // Adding the first interview writes the reply down too, both or neither.
    const together = time?.day && (job.state === "sent" || job.state === "heard");
    const saved = await run(async (n) => {
      if (!together) await recordReply(n, job.jobId, reply, on);
      if (time?.day) await addInterview(n, job.jobId, time, on);
    });
    if (saved) onClose();
  }

  return (
    <Dialog title={`What did ${job.company} say?`} onClose={onClose}>
      <form className={styles.body} onSubmit={(e) => void save(e)}>
        <div className={styles.kinds} role="radiogroup" aria-label="What they said">
          {REPLIES.map(([is, label]) => (
            <label key={is}>
              <input type="radio" name="reply" checked={reply === is} onChange={() => setReply(is)} />
              {label}
            </label>
          ))}
        </div>
        <TextField label="The day they said it" name="on" type="date" defaultValue={today} max={today} required />
        {reply === "interview" ? <InterviewFields hint="Leave the day empty if it isn’t settled yet." /> : null}
        <Problem>{problem}</Problem>
        <Button look="main" type="submit" disabled={busy}>
          Write it down
        </Button>
      </form>
    </Dialog>
  );
}
