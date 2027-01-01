import { useCallback, useRef, useState } from "react";
import { takeBack } from "@/data/applications";
import { prepareApplication } from "@/data/prepare";
import { leftOutOf, resumeFor, resumeJob, startedFrom } from "@/data/resumes";
import { versionsForJob, type VersionForJob } from "@/data/versions";
import {
  RESUME_SECTIONS,
  resumeFileName,
  shortLink,
  wordingResult,
  type FileKind,
  type Resume,
  type ResumeLine as Line,
} from "@/domain/resume";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Empty, Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { linkTo } from "@/ui/route";
import { makeFile } from "@/work/paper";
import { wordForJob } from "@/work/word-resume";
import { KeepMine, StartAgain } from "./before-replacing";
import { CoverLetter } from "./letter";
import letterStyles from "./letter.module.css";
import { LeftOut, PlaceLines } from "./resume-line";
import styles from "./resume.module.css";
import { StartFrom } from "./start-from";

type Job = NonNullable<Awaited<ReturnType<typeof resumeJob>>>;

/** The résumé for one job: read it, change it, take it away as a file. */
export function ResumeScreen({ jobId }: { jobId: string | null }) {
  const load = useCallback(
    async ({ db }: Native) => {
      const id = jobId ?? "";
      const [job, resume, leftOut] = await Promise.all([resumeJob(db, id), resumeFor(db, id), leftOutOf(db, id)]);
      const [versions, from] = await Promise.all([versionsForJob(db, id), startedFrom(db, id)]);
      return { job, resume, leftOut, versions, from };
    },
    [jobId],
  );
  const { data, problem } = useLoad(load);

  if (!data) return <PageTop here="proof" title={problem ? "The résumé didn’t load." : ""} more={problem} />;
  if (!data.job || !jobId) return <NoJob />;
  if (data.job.outside) return <SentOutside jobId={jobId} company={data.job.company} />;
  if (!data.resume) return <NoResume jobId={jobId} company={data.job.company} versions={data.versions} />;
  return (
    <>
      <Written {...data} jobId={jobId} job={data.job} resume={data.resume} />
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

interface NoResumeProps {
  jobId: string;
  company: string;
  versions: VersionForJob[];
}

function NoResume({ jobId, company, versions }: NoResumeProps) {
  const { run, busy, problem } = useAct();
  const usual = versions.find((v) => v.usual && v.facts > 0);
  const make = (from?: string | null) => void run((n) => prepareApplication(n, jobId, from));
  return (
    <>
      <PageTop here="proof" title={`No résumé for ${company} yet.`} />
      <div className="band">
        <Empty
          action={
            <div className={styles.buttons}>
              <Button look="main" onClick={() => make()} disabled={busy}>
                Make the résumé
              </Button>
              {versions.length > 0 ? (
                <StartFrom jobId={jobId} versions={versions} from={null} reworded={false} busy={busy} onStart={make} />
              ) : null}
            </div>
          }
        >
          It starts from {usual ? `your usual version, “${usual.name}”` : "your facts"}, in your own words. You read it
          before anything goes out.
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

interface WrittenProps {
  jobId: string;
  job: Job;
  resume: Resume;
  leftOut: Awaited<ReturnType<typeof leftOutOf>>;
  versions: VersionForJob[];
  from: Awaited<ReturnType<typeof startedFrom>>;
}

function Written({ jobId, job, resume, leftOut, versions, from }: WrittenProps) {
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState<"start again" | "word" | null>(null);
  const page = useRef<HTMLElement>(null);
  const lines = resume.places.flatMap((p) => p.lines);
  const locked = job.state !== "ready";
  const { good, none } = provenLines(lines);
  const toPage = () => page.current?.focus({ preventScroll: true });

  async function word(mineToo = false) {
    setAsking(null);
    setNote("Claude is wording your lines.");
    let said: string | null = null;
    await run(async (n) => (said = wordingResult(await wordForJob(n, jobId, { mineToo }))));
    setNote(said);
  }

  async function download(kind: FileKind) {
    setNote(null);
    let said: string | null = null;
    await run(async (n) => {
      const { makePdf } = await import("./download");
      const name = resumeFileName(resume.person.name, job.company, kind);
      said = `Saved as ${await n.saveFile(name, await makeFile(resume, kind, makePdf))}.`;
    });
    setNote(said);
  }

  function startAgain(version: string | null = null) {
    setAsking(null);
    setNote(null);
    void run((n) => prepareApplication(n, jobId, version));
  }

  const reworded = [...lines, ...leftOut].some((l) => l.text !== l.fact);

  return (
    <>
      <PageTop
        here="proof"
        title={`Your résumé for ${job.company}.`}
        good={good}
        more={[`${job.title}.`, from && `Started from “${from.name}”.`, none].filter(Boolean).join(" ")}
      >
        <div className={styles.buttons}>
          <Button look="main" onClick={() => void download("pdf")} disabled={busy || lines.length === 0}>
            Download the PDF
          </Button>
          <Button onClick={() => void download("docx")} disabled={busy || lines.length === 0}>
            Download for Word
          </Button>
          {locked ? null : (
            <>
              <Button
                onClick={() => (lines.some((l) => l.yours) ? setAsking("word") : void word())}
                disabled={busy || lines.length === 0}
              >
                Word it for this job
              </Button>
              {versions.length > 0 ? (
                <StartFrom
                  jobId={jobId}
                  versions={versions}
                  from={from?.id ?? null}
                  reworded={reworded}
                  busy={busy}
                  onStart={startAgain}
                />
              ) : (
                <Button onClick={() => (reworded ? setAsking("start again") : startAgain())} disabled={busy}>
                  Start again from my facts
                </Button>
              )}
            </>
          )}
        </div>
        <p role="status" className={styles.note}>
          {note}
        </p>
        <Problem>{problem}</Problem>
      </PageTop>
      <div className={`band ${letterStyles.both}`}>
        {locked ? <Locked jobId={jobId} job={job} onTakenBack={toPage} /> : null}
        <article ref={page} tabIndex={-1} className={styles.page} aria-label="Résumé">
          <Person person={resume.person} />
          {RESUME_SECTIONS.map(([kind, title]) => {
            const places = resume.places.filter((p) => p.kind === kind);
            return places.length === 0 ? null : (
              <section key={kind}>
                <h2>{title}</h2>
                {places.map((place) => (
                  <PlaceLines key={place.id} place={place} locked={locked} busy={busy} onLeftOut={toPage} />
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
        {locked ? null : <LeftOut jobId={jobId} lines={leftOut} busy={busy} onPutBack={toPage} />}
        <CoverLetter jobId={jobId} company={job.company} person={resume.person} state={job.state} />
      </div>
      {asking === "start again" ? <StartAgain onKeep={() => setAsking(null)} onStart={() => startAgain()} /> : null}
      {asking === "word" ? (
        <KeepMine
          others={lines.some((l) => !l.yours)}
          onClose={() => setAsking(null)}
          onWord={(mineToo) => void word(mineToo)}
        />
      ) : null}
    </>
  );
}

function Locked({ jobId, job, onTakenBack }: { jobId: string; job: Job; onTakenBack: () => void }) {
  const { run, busy, problem } = useAct();
  if (job.state !== "approved" && job.state !== "filled") {
    return (
      <p className={styles.locked}>
        {job.kept
          ? "This application went out, so the résumé stays as it was sent."
          : "This application went out before Applitari kept a copy, so your details and your places are as they are now. What you sent may have said something else."}
      </p>
    );
  }

  async function take() {
    if (await run((n) => takeBack(n, jobId))) onTakenBack();
  }

  return (
    <div className={styles.locked}>
      <p>You approved this résumé, so it can’t be changed.</p>
      <Button onClick={() => void take()} disabled={busy}>
        Take the approval back
      </Button>
      <Problem>{problem}</Problem>
    </div>
  );
}

function Person({ person }: { person: Resume["person"] }) {
  const links = person.links.map((l) => shortLink(l.url));
  const contact = [person.email, person.phone, person.place, ...links].filter(Boolean).join(", ");
  return (
    <header className={styles.person}>
      <p className={styles.name}>{person.name}</p>
      {person.headline ? <p className={styles.headline}>{person.headline}</p> : null}
      <p>{contact}</p>
    </header>
  );
}
