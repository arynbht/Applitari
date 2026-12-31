import type { jobById } from "@/data/jobs";
import { hideCompany } from "@/data/searches";
import { isAboutTheCompany, reason } from "@/domain/doubts";
import { useAct, useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import styles from "./job-page.module.css";

type Job = NonNullable<Awaited<ReturnType<typeof jobById>>>;

/** Each reason a posting doesn't add up, with its own words. Nothing for one that does. */
export function WhyDoubted({ job }: { job: Job }) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  if (job.doubts.length === 0) return null;
  return (
    <section className={styles.why} aria-labelledby="why">
      <h2 id="why">This one doesn’t add up</h2>
      <ul>
        {job.doubts.map((doubt) => (
          <li key={doubt.kind}>
            {reason(doubt, job, native.now())}
            {doubt.quote ? <q>{doubt.quote}</q> : null}
          </li>
        ))}
      </ul>
      {!job.skipped && job.doubts.some(isAboutTheCompany) ? (
        <Button onClick={() => void run((n) => hideCompany(n, job.company))} disabled={busy}>
          Never show {job.company}
        </Button>
      ) : null}
      <Problem>{problem}</Problem>
    </section>
  );
}
