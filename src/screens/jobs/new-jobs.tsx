import { useEffect, useRef, useState } from "react";
import { prepareAnswers } from "@/data/answers";
import { skip } from "@/data/applications";
import { bringBack, type ListedJob } from "@/data/jobs";
import { makeResume } from "@/data/resumes";
import { hideCompany } from "@/data/searches";
import { isAboutTheCompany } from "@/domain/doubts";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { linkTo } from "@/ui/route";
import { DoubtRow, FoundRow } from "./found-row";
import styles from "./found.module.css";
import type { Reading } from "./reading";

/** One large employer can bring hundreds. */
const FIRST_SHOWN = 40;

interface Gone {
  job: ListedJob;
  hidden: boolean;
}

/** The new jobs, then those that don't add up. A skipped one can come straight back. */
export function NewJobs({ jobs, reading }: { jobs: ListedJob[]; reading: Reading }) {
  const { run, busy, problem } = useAct();
  const [at, setAt] = useState<string | null>(null);
  const [gone, setGone] = useState<Gone | null>(null);
  const [all, setAll] = useState(false);
  const good = jobs.filter((job) => job.doubts.length === 0);
  const isAboutThem = (job: ListedJob) => Number(job.doubts.some(isAboutTheCompany));
  const doubtful = jobs.filter((job) => job.doubts.length > 0).sort((a, b) => isAboutThem(b) - isAboutThem(a));

  const act = async (job: ListedJob, work: (n: Native) => Promise<void>, after: Gone | null) => {
    setAt(job.id);
    if (await run(work)) setGone(after);
  };
  const make = async (job: ListedJob) => {
    setAt(job.id);
    const made = await run(async (n) => {
      await makeResume(n, job.id);
      await prepareAnswers(n, job.id);
    });
    if (made) window.location.assign(linkTo("resume", job.id));
  };
  const problemOf = (job: ListedJob) =>
    (at === job.id ? problem : null) ?? (reading.jobId === job.id ? reading.problem : null);
  const rowOf = (job: ListedJob) => ({
    job,
    busy: busy || reading.busy,
    problem: problemOf(job),
    onSkip: () => void act(job, (n) => skip(n, job.id), { job, hidden: false }),
  });

  return (
    <>
      <GoneLine gone={gone} busy={busy} onBack={(job) => void act(job, (n) => bringBack(n, job.id), null)} />
      {good.some((job) => job.read) ? (
        <p className={styles.key}>
          <span>
            <i className={styles.proven} />
            Proven
          </span>
          <span>
            <i className={styles.word} />
            Your word
          </span>
          <span>
            <i className={styles.gap} />
            Not yet
          </span>
        </p>
      ) : null}
      {good.length > 0 ? (
        <ul aria-label="New jobs">
          {(all ? good : good.slice(0, FIRST_SHOWN)).map((job) => (
            <FoundRow
              key={job.id}
              {...rowOf(job)}
              reading={reading.busy && reading.jobId === job.id}
              onRead={() => reading.read(job.id)}
              onMake={() => void make(job)}
            />
          ))}
        </ul>
      ) : null}
      {all || good.length <= FIRST_SHOWN ? null : (
        <Button onClick={() => setAll(true)}>Show all {good.length} new jobs</Button>
      )}
      {doubtful.length > 0 ? (
        <>
          <h2 className={styles.doubts} id="doubts">
            {doubtful.length === 1 ? "One that doesn’t add up" : `${capital(count(doubtful.length))} that don’t add up`}{" "}
            <span>You’re asked for proof. So are they.</span>
          </h2>
          <ul aria-labelledby="doubts">
            {doubtful.map((job) => (
              <DoubtRow
                key={job.id}
                {...rowOf(job)}
                onHide={() => void act(job, (n) => hideCompany(n, job.company), { job, hidden: true })}
              />
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

/** What just left the list. Its button takes the focus, which was on a row that is gone. */
function GoneLine({ gone, busy, onBack }: { gone: Gone | null; busy: boolean; onBack: (job: ListedJob) => void }) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gone) line.current?.focus({ preventScroll: true });
  }, [gone]);
  return (
    <div role="status" className={styles.done} ref={line} tabIndex={-1}>
      {gone ? (
        <>
          <span>
            {gone.hidden
              ? `${gone.job.company} won’t be shown again. Your searches have the list of companies never to show.`
              : `You skipped ${gone.job.company}.`}
          </span>
          {gone.hidden ? null : (
            <Button look="text" onClick={() => onBack(gone.job)} disabled={busy}>
              Bring it back
            </Button>
          )}
        </>
      ) : null}
    </div>
  );
}
