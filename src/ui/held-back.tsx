import type { HeldWhy } from "@/data/held-answers";
import styles from "./field.module.css";

const WHY: Record<HeldWhy, string> = {
  private: "Held back from every form. It asks something private, so answer it on the form yourself.",
  unsure: "Held back from forms. Open it to change it, and say there that it asks nothing private.",
};

/** Under an answer that is kept and goes nowhere, why that is. */
export function HeldBack({ why }: { why: HeldWhy | null }) {
  return why ? <small className={styles.held}>{WHY[why]}</small> : null;
}
