import { useState } from "react";
import type { Ask } from "@/data/today";
import { nextProof, STANDING_LABEL } from "@/domain/standing";
import { MarkedText } from "@/ui/marked-text";
import { linkTo } from "@/ui/route";
import styles from "./ask-row.module.css";
import { AddProof } from "./add-proof";

interface Props {
  ask: Ask;
  order: number;
  hasGuide: boolean;
}

/**
 * One requirement and what answers it. Proven is one joined bar. Anything less leaves a gap, and
 * the gap holds the one thing that would close it.
 */
export function AskRow({ ask, order, hasGuide }: Props) {
  const [adding, setAdding] = useState(false);
  const standing = <em>{STANDING_LABEL[ask.standing]}</em>;

  return (
    <li className={`${styles.row} ${styles[ask.standing]}`} style={{ "--order": order } as React.CSSProperties}>
      <div className={styles.ask}>{ask.text}</div>
      {ask.standing === "word" && ask.factId ? (
        <div className={styles.middle}>
          <button type="button" className={styles.act} onClick={() => setAdding(true)}>
            {nextProof(ask.openNumber)}
          </button>
        </div>
      ) : null}
      {ask.standing === "gap" ? (
        <div className={styles.middle}>
          <a className={styles.act} href={linkTo("learn", ask.skill || ask.text)}>
            {hasGuide ? "Open your guide" : "Build a guide"}
          </a>
        </div>
      ) : null}
      <div className={styles.evidence}>
        <p>{ask.fact ? <MarkedText text={ask.fact} number={ask.openNumber} /> : "Nothing to show yet."}</p>
        {standing}
      </div>
      {adding && ask.factId ? (
        <AddProof factId={ask.factId} number={ask.openNumber} onClose={() => setAdding(false)} />
      ) : null}
    </li>
  );
}
