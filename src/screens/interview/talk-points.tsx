import { useId } from "react";
import type { Point } from "@/domain/interview";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import styles from "./interview.module.css";
import type { ExpectedTalk, Talk } from "./talk";

interface Props {
  talk: ExpectedTalk;
  isNext: boolean;
  onPractise: (talk: Talk) => void;
  onPlan: (talk: Talk) => void;
}

/** What to say to the chosen question. */
export function TalkPoints({ talk, isNext, onPractise, onPlan }: Props) {
  const id = useId();
  const from = talk.fact ? "It all comes from My proof." : "You can’t show this yet, so say only what is true.";
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{talk.question}</h2>
      <p className={styles.sub}>
        {isNext ? "Next to say out loud. " : ""}
        {talk.fact && talk.plan ? "It comes from My proof and your plan." : from}
      </p>
      <Points points={talk.points} />
      <div className={styles.buttons}>
        <Button look="text" onClick={() => onPractise(talk)}>
          {talk.saidOn ? "Say it again" : "Say it out loud"}
        </Button>
        <Button look="text" onClick={() => onPlan(talk)}>
          {talk.plan ? "Change your plan" : "Plan what to say"}
        </Button>
      </div>
    </section>
  );
}

export function Points({ points }: { points: Point[] }) {
  const { run, problem } = useAct();
  if (points.length === 0) return null;
  return (
    <>
      <ul className={styles.points}>
        {points.map(({ label, text, link }) => (
          <li key={label}>
            <b>{label}</b>
            {text}{" "}
            {link ? (
              <Button look="text" onClick={() => void run((n) => n.openUrl(link.url))}>
                {link.label}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </>
  );
}
