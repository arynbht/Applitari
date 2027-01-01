import { useId } from "react";
import { linkTo } from "@/ui/route";
import styles from "./settings.module.css";

/** The way to the person's own rules, which have a page of their own. */
export function OwnRulesLink() {
  const id = useId();
  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id}>Your own rules</h2>
      <p>Say what to read, prepare, put first or skip without you. A rule never approves or sends anything.</p>
      <a className={styles.go} href={linkTo("rules")}>
        See your rules
      </a>
    </section>
  );
}
