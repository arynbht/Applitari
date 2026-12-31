import { useId, useState, type MouseEvent } from "react";
import type { Fact } from "@/data/facts";
import { nextProof, STANDING_LABEL } from "@/domain/standing";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { MarkedText } from "@/ui/marked-text";
import { Problem } from "@/ui/notice";
import { AddProof } from "@/screens/today/add-proof";
import { FactForm } from "./fact-form";
import styles from "./proof.module.css";

/** One fact as a bar: mint with its proof on it, or butter with the one thing that would prove it. */
export function FactRow({ fact }: { fact: Fact }) {
  const [open, setOpen] = useState<"proof" | "change" | null>(null);
  const { run, problem } = useAct();
  const words = useId();
  const close = () => setOpen(null);
  const visit = (url: string) => (event: MouseEvent) => {
    event.preventDefault();
    void run((native) => native.openUrl(url));
  };

  return (
    <li className={`${styles.row} ${styles[fact.standing]}`}>
      <p id={words} className={styles.words}>
        <MarkedText text={fact.text} number={fact.openNumber} />
      </p>
      <div className={styles.side}>
        {fact.proofs.map(({ label, url }, i) =>
          url ? (
            <a key={i} className={styles.proof} href={url} onClick={visit(url)}>
              {label}
            </a>
          ) : (
            <span key={i} className={styles.proof}>
              {label}
            </span>
          ),
        )}
        {fact.standing === "word" ? (
          <Button aria-describedby={words} onClick={() => setOpen("proof")}>
            {nextProof(fact.openNumber)}
          </Button>
        ) : null}
        <Button look="text" className={styles.change} aria-describedby={words} onClick={() => setOpen("change")}>
          Change
        </Button>
      </div>
      <em className={styles.standing}>{STANDING_LABEL[fact.standing]}</em>
      <Problem>{problem}</Problem>
      {open === "proof" ? <AddProof factId={fact.id} number={fact.openNumber} onClose={close} /> : null}
      {open === "change" ? <FactForm placeId={fact.placeId} fact={fact} onClose={close} /> : null}
    </li>
  );
}
