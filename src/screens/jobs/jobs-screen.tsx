import { useState } from "react";
import { listJobs, type ListedJob } from "@/data/jobs";
import { latestLook, type DaysLook } from "@/data/looks";
import { savedSearches } from "@/data/searches";
import type { Search } from "@/domain/posting";
import { fits } from "@/domain/rules";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { Companies } from "./companies";
import found from "./found.module.css";
import { newHeadline, openHeadline, readyLine, stillOpen } from "./headline";
import { JobPage } from "./job-page";
import { JobRow } from "./job-row";
import styles from "./jobs.module.css";
import look from "./look.module.css";
import { NewJobs } from "./new-jobs";
import { OfficialSites } from "./official-sites";
import { PasteJob, type Typed } from "./paste-job";
import { useReading, type Reading } from "./reading";
import { SearchDialog } from "./search-dialog";
import { ALL, SearchTabs } from "./search-tabs";
import { LeftOut, WhereItLooked } from "./where-it-looked";
import { YourSearches } from "./your-searches";

export function JobsScreen({ id }: { id: string | null }) {
  return id === null ? <JobList /> : <JobPage id={id} />;
}

/** One large employer can bring hundreds. */
const FIRST_SHOWN = 40;

const load = async ({ db }: Native) => ({
  jobs: await listJobs(db),
  look: await latestLook(db),
  searches: await savedSearches(db),
});

/** The new jobs of the latest look, and every other open one. */
function split(jobs: ListedJob[], latest: DaysLook | null) {
  const shown = new Set(latest?.postings.filter((posting) => posting.why === null).map((posting) => posting.jobId));
  return { fresh: jobs.filter((job) => shown.has(job.id)), others: jobs.filter((job) => !shown.has(job.id)) };
}

const inSearch = (jobs: ListedJob[], search: Search | undefined) =>
  search ? jobs.filter((job) => fits({ ...job, remote: job.remote === 1 }, search)) : jobs;

type Open = { kind: "paste" } | { kind: "search"; search: Search | null };

function JobList() {
  const { native } = useApp();
  const { data, problem } = useLoad(load);
  const reading = useReading();
  const [open, setOpen] = useState<Open | null>(null);
  const [typed, setTyped] = useState<Typed>({});
  const [chosen, setChosen] = useState(ALL);

  if (!data) return <PageTop here="jobs" title={problem ? "Your jobs didn’t load." : ""} more={problem} />;
  const { jobs, look: latest, searches } = data;
  const search = searches.find((one) => one.id === chosen);
  const { fresh, others } = split(jobs, latest);
  const shown = inSearch(fresh, search);
  const headline = latest ? newHeadline(shown, latest.before, native.now()) : openHeadline(jobs);
  const close = () => setOpen(null);

  return (
    <>
      <PageTop
        here="jobs"
        {...headline}
        above={
          <SearchTabs
            searches={searches.map((one) => ({ ...one, fresh: inSearch(fresh, one).length }))}
            fresh={latest ? fresh.length : null}
            chosen={search?.id ?? ALL}
            choose={setChosen}
            onAdd={() => setOpen({ kind: "search", search: null })}
          />
        }
      >
        <div role="tabpanel" id="found" aria-labelledby={`search-${search?.id ?? ALL}`}>
          <NewJobs jobs={shown} reading={reading} />
        </div>
        <OtherJobs
          jobs={inSearch(others, search)}
          folded={shown.length > 0}
          counted={latest !== null}
          reading={reading}
          onPaste={() => setOpen({ kind: "paste" })}
        />
        <Problem>{problem}</Problem>
      </PageTop>
      <div className="band">
        <div className={look.look}>
          <WhereItLooked look={latest} />
          {latest ? <LeftOut postings={latest.postings} /> : null}
          <YourSearches searches={searches} onChange={(one) => setOpen({ kind: "search", search: one })} />
        </div>
        <div className={styles.low}>
          <Companies />
          <OfficialSites />
        </div>
      </div>
      {open?.kind === "search" ? (
        <SearchDialog
          search={open.search}
          only={searches.length === 1}
          onClose={close}
          onSaved={(id) => {
            close();
            setChosen(id);
          }}
          onPaste={() => setOpen({ kind: "paste" })}
        />
      ) : null}
      {open?.kind === "paste" ? (
        <PasteJob
          typed={typed}
          onType={setTyped}
          onClose={close}
          onSaved={(id) => {
            close();
            setTyped({});
            // It may not fit the search that is open, and would then be nowhere to be seen.
            setChosen(ALL);
            reading.read(id);
          }}
        />
      ) : null}
    </>
  );
}

interface OtherProps {
  jobs: ListedJob[];
  /** There are new jobs above, so these start as one line. */
  folded: boolean;
  /** The headline is about new jobs, so this line says how many are open. */
  counted: boolean;
  reading: Reading;
  onPaste: () => void;
}

/** Open jobs from before the latest look, and those the person pasted. */
function OtherJobs({ jobs, folded, counted, reading, onPaste }: OtherProps) {
  const [unfolded, setUnfolded] = useState(false);
  const [all, setAll] = useState(false);
  const paste = (
    <Button look={folded ? "second" : "main"} onClick={onPaste} disabled={reading.busy}>
      Paste a posting
    </Button>
  );
  if (jobs.length === 0) {
    return folded ? (
      <div className={found.older}>{paste}</div>
    ) : (
      <Empty action={paste}>Paste a posting you found, or follow a company and check it for jobs.</Empty>
    );
  }
  const showing = !folded || unfolded;
  return (
    <>
      <div className={found.older}>
        {counted ? <OtherCount jobs={jobs} /> : null}
        {folded ? (
          <Button aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>
            {unfolded ? "Put them away" : "Show them"}
          </Button>
        ) : null}
        {paste}
      </div>
      {showing ? (
        <ul aria-label="Open jobs">
          {(all ? jobs : jobs.slice(0, FIRST_SHOWN)).map((job) => (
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
      ) : null}
      {!showing || all || jobs.length <= FIRST_SHOWN ? null : (
        <Button onClick={() => setAll(true)}>Show all {jobs.length} jobs</Button>
      )}
    </>
  );
}

function OtherCount({ jobs }: { jobs: ListedJob[] }) {
  const open = stillOpen(jobs);
  const many = open.length === 0 ? "No" : capital(count(open.length));
  return (
    <p>
      <b>
        {many} other open {open.length === 1 ? "job" : "jobs"}.
      </b>{" "}
      {readyLine(open)}
    </p>
  );
}
