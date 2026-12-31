import { useEffect, useRef, useState } from "react";
import { answerCard, type ReviewCard } from "@/data/guides";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import styles from "./learn.module.css";

const DAY = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** The questions that are due, one at a time, or the day the next one comes back. */
export function Review({ due, next }: { due: ReviewCard[]; next: string | null }) {
  const section = useRef<HTMLElement>(null);
  const [card] = due;
  if (!card && !next) return null;
  return (
    <section ref={section} tabIndex={-1}>
      <h2>Review</h2>
      {card ? (
        <Question key={card.id} card={card} onAnswered={() => section.current?.focus({ preventScroll: true })} />
      ) : (
        <p>No questions are due. The next one is on {DAY.format(new Date(`${next}T00:00:00Z`))}.</p>
      )}
    </section>
  );
}

function Question({ card, onAnswered }: { card: ReviewCard; onAnswered: () => void }) {
  const { run, busy, problem } = useAct();
  const [shown, setShown] = useState(false);
  const answer = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (shown) answer.current?.focus();
  }, [shown]);

  async function say(knew: boolean) {
    if (await run((n) => answerCard(n, card.id, knew))) onAnswered();
  }

  return (
    <div className={styles.row}>
      <p className={styles.question}>{card.question}</p>
      {shown ? (
        <>
          <p ref={answer} tabIndex={-1}>
            {card.answer}
          </p>
          <div className={styles.buttons}>
            <Button onClick={() => void say(true)} disabled={busy}>
              I knew it
            </Button>
            <Button onClick={() => void say(false)} disabled={busy}>
              Not yet
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.buttons}>
          <Button onClick={() => setShown(true)}>Show the answer</Button>
        </div>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}
