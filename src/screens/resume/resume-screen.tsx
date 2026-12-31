import { useCallback, useRef, useState } from "react";
import { prepareApplication } from "@/data/prepare";
import { makeResume, resumeFor, resumeJob } from "@/data/resumes";
import { resumeFileName, type Resume, type ResumeLine as Line, type ResumePlace } from "@/domain/resume";
import { capital, count, span } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { wordForJob } from "@/work/word-resume";
import { ResumeLine } from "./resume-line";
import styles from "./resume.module.css";

type Job = NonNullable<Awaited<ReturnType<typeof resumeJob>>>;

const SECTIONS = [
  ["work", "Work"],
  ["project", "Projects"],
  ["study", "Study"],
] as const;

/** The résumé for one job: read it, change it, take it away as a PDF. */
export function ResumeScreen({ jobId }: { jobId: string | null }) {
  const load = useCallback(
    async ({ db }: Native) => {
      const id = jobId ?? "";
      const [job, resume] = await Promise.all([resumeJob(db, id), resumeFor(db, id)]);
      return { job, resume };
    },
    [jobId],
  );
  const { data, problem } = useLoad(load);

  if (!data) return <PageTop here="proof" title={problem ? "The résumé didn’t load." : ""} more={problem} />;
  if (!data.job || !jobId) return <NoJob />;
  if (data.job.outside) return <SentOutside jobId={jobId} company={data.job.company} />;
  if (!data.resume) return <NoResume jobId={jobId} company={data.job.company} />;
  return (
    <>
      <Written jobId={jobId} job={data.job} resume={data.resume} />
      <Problem>{problem}</Problem>
    </>
  );
}

function NoJob() {
  return (
    <>
      <PageTop here="proof" title="That job isn’t here." />
      <div className="band">
        <Empty
          action={
            <a className={styles.link} href={linkTo("jobs")}>
              Go to Jobs
            </a>
          }
        >
          Choose a job to see its résumé.
        </Empty>
      </div>
    </>
  );
}

function SentOutside({ jobId, company }: { jobId: string; company: string }) {
  return (
    <>
      <PageTop here="proof" title={`No résumé for ${company}.`} />
      <div className="band">
        <Empty
          action={
            <a className={styles.link} href={linkTo("jobs", jobId)}>
              See the job
            </a>
          }
        >
          You sent this one outside Applitari, so there is no résumé for it here.
        </Empty>
      </div>
    </>
  );
}

function NoResume({ jobId, company }: { jobId: string; company: string }) {
  const { run, busy, problem } = useAct();
  return (
    <>
      <PageTop here="proof" title={`No résumé for ${company} yet.`} />
      <div className="band">
        <Empty
          action={
            <Button look="main" onClick={() => void run((n) => prepareApplication(n, jobId))} disabled={busy}>
              Make the résumé
            </Button>
          }
        >
          It starts from your facts, in your own words. You read it before anything goes out.
        </Empty>
        <Problem>{problem}</Problem>
      </div>
    </>
  );
}

function provenLines(lines: Line[]): { good: string | null; none: string | null } {
  const all = lines.length;
  const proven = lines.filter((l) => l.standing === "proven").length;
  if (all === 0) return { good: null, none: "Every line is left out." };
  if (proven === 0) return { good: null, none: "No line is proven yet." };
  if (proven === all) {
    return { good: all === 1 ? "Its one line is proven." : `All ${count(all)} lines are proven.`, none: null };
  }
  const verb = proven === 1 ? "is" : "are";
  return { good: `${capital(count(proven))} of ${count(all)} lines ${verb} proven.`, none: null };
}

function howMany({ changed, kept }: { changed: number; kept: number }): string {
  const lines = changed === 0 ? "No lines" : `${capital(count(changed))} ${changed === 1 ? "line" : "lines"}`;
  if (changed === 0 && kept > 1) return `${lines} changed. All ${count(kept)} kept their words.`;
  return `${lines} changed. ${capital(count(kept))} kept ${kept === 1 ? "its" : "their"} words.`;
}

interface WrittenProps {
  jobId: string;
  job: Job;
  resume: Resume;
}

function Written({ jobId, job, resume }: WrittenProps) {
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const page = useRef<HTMLElement>(null);
  const lines = resume.places.flatMap((p) => p.lines);
  const locked = job.state !== "ready";
  const { good, none } = provenLines(lines);

  async function word() {
    setNote("Claude is wording your lines.");
    let said: string | null = null;
    await run(async (n) => (said = howMany(await wordForJob(n, jobId))));
    setNote(said);
  }

  async function download() {
    setNote(null);
    let said: string | null = null;
    await run(async (n) => {
      const { makePdf } = await import("./download");
      const name = resumeFileName(resume.person.name, job.company);
      said = `Saved as ${await n.saveFile(name, await makePdf(resume))}.`;
    });
    setNote(said);
  }

  function startAgain() {
    setAsking(false);
    setNote(null);
    void run((n) => makeResume(n, jobId));
  }

  const reworded = lines.some((l) => l.text !== l.fact);

  return (
    <>
      <PageTop
        here="proof"
        title={`Your résumé for ${job.company}.`}
        good={good}
        more={[`${job.title}.`, none].filter(Boolean).join(" ")}
      >
        <div className={styles.buttons}>
          <Button look="main" onClick={() => void download()} disabled={busy}>
            Download the PDF
          </Button>
          {locked ? null : (
            <>
              <Button onClick={() => void word()} disabled={busy || lines.length === 0}>
                Word it for this job
              </Button>
              <Button onClick={() => (reworded ? setAsking(true) : startAgain())} disabled={busy}>
                Start again from my facts
              </Button>
            </>
          )}
        </div>
        <p role="status" className={styles.note}>
          {note}
        </p>
        <Problem>{problem}</Problem>
      </PageTop>
      <div className="band">
        {locked ? <Locked state={job.state} /> : null}
        <article ref={page} tabIndex={-1} className={styles.page} aria-label="Résumé">
          <Person person={resume.person} />
          {SECTIONS.map(([kind, title]) => {
            const places = resume.places.filter((p) => p.kind === kind);
            return places.length === 0 ? null : (
              <section key={kind}>
                <h2>{title}</h2>
                {places.map((place) => (
                  <PlaceLines
                    key={place.id}
                    place={place}
                    locked={locked}
                    busy={busy}
                    onLeftOut={() => page.current?.focus({ preventScroll: true })}
                  />
                ))}
              </section>
            );
          })}
          {resume.skills.length > 0 ? (
            <section>
              <h2>Skills</h2>
              <p>{resume.skills.join(", ")}</p>
            </section>
          ) : null}
        </article>
      </div>
      {asking ? <StartAgain onKeep={() => setAsking(false)} onStart={startAgain} /> : null}
    </>
  );
}

function Locked({ state }: { state: string }) {
  if (state !== "approved" && state !== "filled") {
    return <p className={styles.locked}>This application went out, so the résumé stays as it was sent.</p>;
  }
  return (
    <p className={styles.locked}>
      You approved this résumé, so it can’t be changed. Take the approval back first, on{" "}
      <a className={styles.link} href={linkTo("today")}>
        Today
      </a>
      .
    </p>
  );
}

function Person({ person }: { person: Resume["person"] }) {
  const links = person.links.map((l) => l.url.replace(/^https?:\/\//i, "").replace(/\/$/, ""));
  const contact = [person.email, person.phone, person.place, ...links].filter(Boolean).join(", ");
  return (
    <header className={styles.person}>
      <p className={styles.name}>{person.name}</p>
      {person.headline ? <p className={styles.headline}>{person.headline}</p> : null}
      <p>{contact}</p>
    </header>
  );
}

interface PlaceProps {
  place: ResumePlace;
  locked: boolean;
  busy: boolean;
  onLeftOut: () => void;
}

function PlaceLines({ place, ...line }: PlaceProps) {
  const details = [place.role, place.town, span(place.started, place.ended)].filter(Boolean).join(". ");
  return (
    <div className={styles.place}>
      <h3>{place.name}</h3>
      {details ? <p>{details}</p> : null}
      <ul>
        {place.lines.map((own) => (
          <ResumeLine key={own.id} line={own} {...line} />
        ))}
      </ul>
    </div>
  );
}

function StartAgain({ onKeep, onStart }: { onKeep: () => void; onStart: () => void }) {
  return (
    <Dialog title="Start again from your facts?" onClose={onKeep}>
      <p>Your facts’ own words replace every changed line. Lines you left out can come back.</p>
      <div className={`${styles.buttons} ${styles.asked}`}>
        <Button look="main" onClick={onStart}>
          Start again
        </Button>
        <Button autoFocus onClick={onKeep}>
          Keep these words
        </Button>
      </div>
    </Dialog>
  );
}
