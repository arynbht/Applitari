import { useCallback, useState } from "react";
import { startNow, type Part } from "@/data/start";
import { gaps, guideStarts, hasProof, todaysJobs } from "@/data/today";
import { tally } from "@/domain/standing";
import { capital, count, payOf } from "@/domain/words";
import type { Native } from "@/native/native";
import { PART_WORDS } from "@/screens/start/parts";
import { StillToDo } from "@/screens/start/still-to-do";
import { useLoad } from "@/ui/app-context";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { Application } from "./application";
import { AskRow } from "./ask-row";
import { JobTabs } from "./job-tabs";
import { NextSkill } from "./next-skill";
import styles from "./today.module.css";
import { UpNext } from "./up-next";

async function load({ db }: Native, open: string | null) {
  const [jobs, wanted, starts, started, setUp] = await Promise.all([
    todaysJobs(db, 5, open),
    gaps(db),
    guideStarts(db),
    hasProof(db),
    startNow(db),
  ]);
  return { jobs, wanted, starts, started, undone: setUp.shown ? setUp.left[0] : undefined };
}

/** Today's hour: the jobs worth applying to, how each requirement stands, and what to learn next. */
export function TodayScreen() {
  const [chosen, setChosen] = useState<string | null>(null);
  const { data, problem } = useLoad(useCallback((native: Native) => load(native, chosen), [chosen]));
  const [skill, setSkill] = useState<string | null>(null);
  const choose = useCallback((id: string) => {
    setChosen(id);
    setSkill(null);
  }, []);

  if (!data) return <PageTop here="today" title={problem ? "Today didn’t load." : ""} more={problem} />;

  const job = data.jobs.find((j) => j.id === chosen) ?? data.jobs[0];
  if (!job) return <NothingToday started={data.started} undone={data.undone} />;
  // Adding proof can change which job is the best fit. The person stays on the one they had.
  if (job.id !== chosen) setChosen(job.id);

  const { proven, word, gap } = tally(job.asks.map((a) => a.standing));
  const facts = [job.title, job.place, payOf(job)].filter(Boolean).join(". ");
  const missing = job.asks.filter((a) => a.standing === "gap").map((a) => a.skill);
  const next = () => choose(data.jobs[(data.jobs.indexOf(job) + 1) % data.jobs.length]?.id ?? job.id);

  return (
    <>
      <PageTop
        here="today"
        above={
          <>
            <UpNext />
            <JobTabs jobs={data.jobs} chosen={job.id} choose={choose} />
          </>
        }
        title={`${job.company} asks for ${count(job.asks.length)} ${job.asks.length === 1 ? "thing" : "things"}.`}
        good={gap === job.asks.length ? null : `You have ${gap === 0 ? "them all" : count(proven + word)}.`}
        more={`${facts}. ${capital(count(proven))} proven, ${count(word)} on your word.`}
      >
        <ul className={styles.rows} key={job.id}>
          {job.asks.map((ask, i) => (
            <AskRow key={ask.id} ask={ask} order={i} hasGuide={data.starts.some((g) => g.skill === ask.skill)} />
          ))}
        </ul>
      </PageTop>
      <div className={`band ${styles.low}`}>
        <NextSkill
          wanted={data.wanted}
          starts={data.starts}
          chosen={skill ?? data.wanted.find((g) => missing.includes(g.skill))?.skill ?? data.wanted[0]?.skill ?? null}
          choose={setSkill}
        />
        <Application key={job.id} job={job} next={next} />
        <StillToDo />
      </div>
      <Problem>{problem}</Problem>
    </>
  );
}

/** No job to decide on yet, and something in the first start was left for later. */
function StillSettingUp({ next }: { next: Part }) {
  return (
    <>
      <PageTop
        here="today"
        above={<UpNext />}
        title={PART_WORDS[next].next}
        more="Jobs that fit come here, with what they ask for beside what you can show."
      />
      <div className="band">
        <StillToDo />
      </div>
    </>
  );
}

function NothingToday({ started, undone }: { started: boolean; undone: Part | undefined }) {
  if (undone) return <StillSettingUp next={undone} />;
  return (
    <>
      <PageTop
        here="today"
        above={<UpNext />}
        title={started ? "Nothing to decide today." : "Start with what you have done."}
      />
      <div className="band">
        {started ? (
          <Empty action={<a href={linkTo("jobs")}>Go to Jobs</a>}>
            When a job that fits your rules is found, it shows up here with what it asks for beside what you can show.
          </Empty>
        ) : (
          <Empty action={<a href={linkTo("proof")}>Go to My proof</a>}>
            Bring in your résumé, or write down a few things you did. Every job is held up against those.
          </Empty>
        )}
      </div>
    </>
  );
}
