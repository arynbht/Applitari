import { useCallback, useEffect, useRef, type MouseEvent } from "react";
import { dueCards, finishStep, guideFor, jobsAsking, nextDue, type Guide } from "@/data/guides";
import { dayOf } from "@/domain/days";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { buildGuide } from "@/work/build-guide";
import { FinishGuide } from "./finish-guide";
import styles from "./learn.module.css";
import { Review } from "./review";

type Resource = Guide["resources"][number];
type Step = Guide["steps"][number];

const KIND = { book: "Book", course: "Course", reference: "Reference" };
const DOING = { read: "Read", practise: "Practice", make: "Make" };

function asked(jobs: number): string {
  if (jobs === 0) return "None of your open jobs ask for it.";
  return `${capital(count(jobs))} of your jobs ${jobs === 1 ? "asks" : "ask"} for it.`;
}

/** The guide for one skill: what to use, what to do each week, what to go over, and the finish. */
export function GuidePage({ skill }: { skill: string }) {
  const load = useCallback(
    async ({ db, now }: Native) => {
      const today = dayOf(now());
      const [guide, jobs, due, next] = await Promise.all([
        guideFor(db, skill),
        jobsAsking(db, skill),
        dueCards(db, skill, today),
        nextDue(db, skill, today),
      ]);
      return { guide, jobs, due, next };
    },
    [skill],
  );
  const { data, problem } = useLoad(load);

  if (!data) return <PageTop here="learn" title={problem ? "The guide didn’t load." : ""} more={problem} />;
  const { guide, jobs, due, next } = data;
  if (!guide) return <NoGuide skill={skill} jobs={jobs} />;
  const weeks = [...new Set(guide.steps.map((s) => s.week))];

  return (
    <>
      <PageTop
        here="learn"
        title={`Your ${skill} guide.`}
        good={guide.finishedAt ? "The gap is closed." : null}
        more={asked(jobs)}
      />
      <div className={`band ${styles.guide}`}>
        <div className={styles.column}>
          <Resources resources={guide.resources} />
          <section>
            <h2>Steps</h2>
            {weeks.map((week) => (
              <Week key={week} week={week} steps={guide.steps.filter((s) => s.week === week)} />
            ))}
          </section>
        </div>
        <div className={styles.column}>
          <Review due={due} next={next} />
          <FinishGuide skill={skill} project={guide.project} finished={guide.finishedAt !== null} />
        </div>
        <Problem>{problem}</Problem>
      </div>
    </>
  );
}

function NoGuide({ skill, jobs }: { skill: string; jobs: number }) {
  const { run, busy, problem } = useAct();
  return (
    <>
      <PageTop here="learn" title={`No guide for ${skill} yet.`} more={asked(jobs)} />
      <div className="band">
        <Empty
          action={
            <Button look="main" onClick={() => void run((n) => buildGuide(n, skill))} disabled={busy}>
              Build a guide
            </Button>
          }
        >
          A guide is made from books and courses that exist, with a small project and steps for each week.
        </Empty>
        <p role="status">{busy ? "Building your guide. It takes about a minute." : null}</p>
        <Problem>{problem}</Problem>
      </div>
    </>
  );
}

function Resources({ resources }: { resources: Resource[] }) {
  const { run, problem } = useAct();
  const visit = (url: string) => (event: MouseEvent) => {
    event.preventDefault();
    void run((n) => n.openUrl(url));
  };
  return (
    <section>
      <h2>What to use</h2>
      <ul>
        {resources.map(({ id, kind, title, author, url, free }) => (
          <li key={id} className={`${styles.row} ${styles.resource}`}>
            <a className={styles.link} href={url} onClick={visit(url)}>
              {title}
            </a>
            <p>
              {author ? `${KIND[kind]} by ${author}` : KIND[kind]}. {free ? "Free." : "Not free."}
            </p>
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </section>
  );
}

/** A week that is done folds to one line, and can be opened again. */
function Week({ week, steps }: { week: number; steps: Step[] }) {
  const { run, problem } = useAct();
  const fold = useRef<HTMLDetailsElement>(null);
  const done = steps.every((s) => s.done);

  useEffect(() => {
    const details = fold.current!;
    details.open = !done;
    if (done && details.contains(document.activeElement)) details.querySelector("summary")?.focus();
  }, [done]);

  return (
    <details ref={fold} className={styles.week}>
      <summary>{done ? `Week ${week}, done` : `Week ${week}`}</summary>
      <ul>
        {steps.map((step) => (
          <li key={step.id}>
            <label className={styles.step}>
              <input
                type="checkbox"
                checked={step.done}
                onChange={(event) => {
                  const ticked = event.target.checked;
                  void run((n) => finishStep(n, step.id, ticked));
                }}
              />
              <span>
                <b>{DOING[step.kind]}</b> {step.text}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
    </details>
  );
}
