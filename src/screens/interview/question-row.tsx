import { useState } from "react";
import { onDay } from "@/domain/days";
import { gapAnswer } from "@/domain/interview";
import { nextProof, STANDING_LABEL } from "@/domain/standing";
import { AddProof } from "@/screens/today/add-proof";
import { MarkedText } from "@/ui/marked-text";
import styles from "./interview.module.css";
import type { ExpectedTalk, Talk } from "./talk";

interface Props {
  talk: ExpectedTalk;
  today: string;
  /** The first one not said aloud yet, which holds the main button. */
  isNext: boolean;
  chosen: boolean;
  onChoose: () => void;
  onPractise: (talk: Talk) => void;
  onPlan: (talk: Talk) => void;
}

/** The one thing that brings a question nearer to ready, or null when it is. */
function whatToDo({ about, fact, plan, saidOn }: ExpectedTalk) {
  if (about.standing === "word") return { does: "proof" as const, label: nextProof(fact?.openNumber ?? null) };
  if (about.standing === "gap" && !plan) return { does: "plan" as const, label: "Plan what to say" };
  return saidOn ? null : { does: "say" as const, label: "Say it out loud" };
}

/**
 * One question they may ask, and what answers it. Said aloud with proof is one joined bar. Anything
 * less leaves a gap that holds the one thing to do about it.
 */
export function QuestionRow({ talk, today, isNext, chosen, onChoose, onPractise, onPlan }: Props) {
  const [adding, setAdding] = useState(false);
  const { about, fact, question, saidOn } = talk;
  const { standing } = about;
  const joined = standing === "proven" && saidOn !== null;

  const act = whatToDo(talk);
  const run = { proof: () => setAdding(true), plan: () => onPlan(talk), say: () => onPractise(talk) };

  return (
    <li className={joined ? `${styles.row} ${styles.joined}` : styles.row}>
      <button type="button" className={styles.asked} aria-pressed={chosen} onClick={onChoose}>
        <b>{question}</b>
        <span>They ask for “{about.ask}”</span>
      </button>
      {joined ? null : (
        <div className={styles.between}>
          {act ? (
            <button
              type="button"
              className={isNext ? `${styles.act} ${styles.main}` : styles.act}
              aria-label={`${act.label} ${question}`}
              onClick={run[act.does]}
            >
              {act.label}
            </button>
          ) : null}
        </div>
      )}
      <div className={`${styles.answer} ${styles[standing]}`}>
        <p>{fact ? <MarkedText text={fact.text} number={fact.openNumber} /> : gapAnswer(about.notes, talk.plan)}</p>
        <em>
          {STANDING_LABEL[standing]}
          {saidOn ? <small>Said {onDay(saidOn, today)}</small> : null}
        </em>
      </div>
      {adding && fact ? <AddProof factId={fact.id} number={fact.openNumber} onClose={() => setAdding(false)} /> : null}
    </li>
  );
}
