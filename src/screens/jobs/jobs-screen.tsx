import { useState } from "react";
import { listJobs, type ListedJob } from "@/data/jobs";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { readPosting } from "@/work/read-posting";
import { Companies } from "./companies";
import { JobPage } from "./job-page";
import { JobRow } from "./job-row";
import styles from "./jobs.module.css";
import { PasteJob } from "./paste-job";
import { RulesForm } from "./rules-form";

export function JobsScreen({ id }: { id: string | null }) {
  return id === null ? <JobList /> : <JobPage id={id} />;
}

const load = ({ db }: Native) => listJobs(db);

/** What was found, the companies followed and what the person will consider. */
function JobList() {
  const { data: jobs, problem } = useLoad(load);
  const reading = useReading();
  const [pasting, setPasting] = useState(false);

  if (!jobs) return <PageTop here="jobs" title={problem ? "Your jobs didn’t load." : ""} more={problem} />;

  const paste = (
    <Button look="main" onClick={() => setPasting(true)} disabled={reading.busy}>
      Paste a posting
    </Button>
  );

  return (
    <>
      <PageTop here="jobs" {...headline(jobs)}>
        {jobs.length === 0 ? (
          <Empty action={paste}>Paste a posting you found, or follow a company and check it for jobs.</Empty>
        ) : (
          <>
            <div className={styles.actions}>{paste}</div>
            <ul aria-label="Open jobs">
              {jobs.map((job) => (
                <JobRow
                  key={job.id}
                  job={job}
                  busy={reading.busy}
                  reading={reading.busy && reading.jobId === job.id}
                  problem={reading.jobId === job.id ? reading.problem : null}
                  onRead={() => reading.read(job.id)}
                />
              ))}
            </ul>
          </>
        )}
        <Problem>{problem}</Problem>
      </PageTop>
      <div className={`band ${styles.low}`}>
        <Companies />
        <RulesForm />
      </div>
      {pasting ? (
        <PasteJob
          onClose={() => setPasting(false)}
          onSaved={(id) => {
            setPasting(false);
            reading.read(id);
          }}
        />
      ) : null}
    </>
  );
}

/** One posting read at a time, kept here so it carries on after the window that asked for it closes. */
function useReading() {
  const { run, busy, problem } = useAct();
  const [jobId, setJobId] = useState<string | null>(null);
  const read = (id: string) => {
    setJobId(id);
    void run((n) => readPosting(n, id));
  };
  return { read, jobId, busy, problem };
}

function headline(jobs: ListedJob[]) {
  const open = jobs.length;
  if (open === 0) return { title: "No open jobs yet." };
  const ready = jobs.filter((j) => j.state === "ready" && !j.skipped).length;
  return {
    title: `${capital(count(open))} open ${open === 1 ? "job" : "jobs"}.`,
    good: ready === 0 ? null : `${capital(count(ready))} ${ready === 1 ? "is" : "are"} ready for you.`,
  };
}
