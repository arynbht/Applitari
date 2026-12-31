import { around } from "@/domain/standing";
import styles from "./marked-text.module.css";

/** Words with one number underlined, when that number still needs explaining. */
export function MarkedText({ text, number }: { text: string; number: string | null }) {
  if (!number) return text;
  const [before, marked, after] = around(text, number);
  return (
    <>
      {before}
      {marked ? <mark className={styles.mark}>{marked}</mark> : null}
      {after}
    </>
  );
}
