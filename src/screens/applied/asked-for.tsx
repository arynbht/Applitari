import { useCallback, useId } from "react";
import { jobById } from "@/data/jobs";
import { STANDING_LABEL } from "@/domain/standing";
import type { Native } from "@/native/native";
import { useLoad } from "@/ui/app-context";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./applied.module.css";

/** Each thing their posting asked for, and how it stands now. */
export function AskedFor({ jobId }: { jobId: string }) {
  const id = useId();
  const { data: job, problem } = useLoad(useCallback(({ db }: Native) => jobById(db, jobId), [jobId]));
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>What they asked for</h2>
      <Problem>{problem}</Problem>
      {job?.asks.length === 0 ? (
        <p className={styles.quiet}>Their posting hasn’t been read, so nobody has listed it.</p>
      ) : null}
      <ul className={styles.lines}>
        {job?.asks.map((ask) => (
          <li key={ask.id}>
            <span>{ask.text}</span>
            <b className={`${styles.tag} ${styles[ask.standing]}`}>{STANDING_LABEL[ask.standing]}</b>
          </li>
        ))}
      </ul>
      <a className={styles.link} href={linkTo("jobs", jobId)}>
        Read their posting
      </a>
    </section>
  );
}
