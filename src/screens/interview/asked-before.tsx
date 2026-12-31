import { useId } from "react";
import { removeQuestion, type AskedQuestion } from "@/data/interviews";
import { longDay, onDay } from "@/domain/days";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import styles from "./interview.module.css";
import { askedTalk, type Talk } from "./talk";

interface Props {
  asked: AskedQuestion[];
  today: string;
  onPractise: (talk: Talk) => void;
  onPlan: (talk: Talk) => void;
}

/** What interviews really asked, from every employer. The next one may ask it too. */
export function AskedBefore({ asked, today, onPractise, onPlan }: Props) {
  const id = useId();
  const { run, busy, problem } = useAct();
  if (asked.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Asked before</h2>
      <p className={styles.sub}>Real questions you wrote down. Others ask them too.</p>
      <ul className={styles.points}>
        {asked.map((q) => {
          const talk = askedTalk(q);
          return (
            <li key={q.id}>
              <b>
                {q.company}
                {q.on ? `, ${longDay(q.on)}` : ""}
                {q.saidOn ? `. Said ${onDay(q.saidOn, today)}` : ""}
              </b>
              {q.question}
              {q.plan ? <p className={styles.sub}>{q.plan}</p> : null}
              <div className={styles.buttons}>
                <Button look="text" aria-label={`Say it out loud: ${q.question}`} onClick={() => onPractise(talk)}>
                  {q.saidOn ? "Say it again" : "Say it out loud"}
                </Button>
                <Button
                  look="text"
                  aria-label={`${q.plan ? "Change your plan" : "Plan what to say"}: ${q.question}`}
                  onClick={() => onPlan(talk)}
                >
                  {q.plan ? "Change your plan" : "Plan what to say"}
                </Button>
                <Button
                  look="text"
                  aria-label={`Remove: ${q.question}`}
                  onClick={() => void run((n) => removeQuestion(n, q.id))}
                  disabled={busy}
                >
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <Problem>{problem}</Problem>
    </section>
  );
}
