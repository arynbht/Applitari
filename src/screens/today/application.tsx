import { useCallback, useState } from "react";
import { answersFor, approve, markSent, skip, takeBack, type Answer } from "@/data/applications";
import { whyHeld } from "@/data/held-answers";
import { prepareApplication } from "@/data/prepare";
import { resumeFor } from "@/data/resumes";
import type { Job } from "@/data/today";
import { isList, LISTS } from "@/domain/lists";
import { capital, count, list } from "@/domain/words";
import type { Native } from "@/native/native";
import { LetterWindow } from "@/screens/resume/letter-window";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { AnswersDialog, useAnswering } from "./answers-dialog";
import styles from "./application.module.css";
import { LetterNote, useLetter } from "./letter-note";

const YOURS = "Gender, race, disability and veteran status are left to you.";

/** The site whose page the person applies on by themselves, as the extension doesn't know its forms. */
function siteWithoutTheExtension({ publicList, url }: Job): string | null {
  if (isList(publicList)) return LISTS[publicList].name;
  return /^https:\/\/(?:jobs|careers)\.smartrecruiters\.com\//i.test(url) ? "SmartRecruiters" : null;
}

function howItGoes(job: Job, pretended: boolean): string {
  if (!job.url)
    return "You saved this job without a link, so send it the way their posting says. Your résumé and answers are ready for it.";
  const name = siteWithoutTheExtension(job);
  if (name) {
    return `This job’s page on ${name} opens in your browser, and you apply from there. The extension doesn’t fill anything in on ${name}, so keep your résumé and answers at hand.`;
  }
  return pretended
    ? "In the installed app, their form is open in your browser now, and the extension is filling it in."
    : "Their form opens in your browser and the extension fills it in. It stops at anything new, and you press their Submit button.";
}

/** The answers and the letter kept for this job, and whether its résumé has any line left to send. */
function useToSend({ id: jobId, company }: Job) {
  const load = useCallback(
    async (n: Native) => {
      const [answers, resume, held] = await Promise.all([answersFor(n, jobId), resumeFor(n.db, jobId), whyHeld(n.db)]);
      return { answers, resume, going: answers.filter(({ question }) => held(question, company) === null) };
    },
    [jobId, company],
  );
  const { data, problem } = useLoad(load);
  const letter = useLetter(jobId);
  const known = data !== undefined && letter.known;
  return {
    answers: data?.answers ?? [],
    /** Without those that are held back. */
    going: data?.going ?? [],
    resume: data?.resume ?? null,
    noLines: data !== undefined && !data.resume?.places.length,
    letter,
    known,
    problem: problem ?? letter.problem,
  };
}

function whatGoes(answers: Answer[], withLetter: boolean): string {
  const kinds = [
    { there: answers.filter((a) => a.byYou), one: "answer you wrote", many: "answers you wrote" },
    { there: answers.filter((a) => !a.byYou && !a.drafted), one: "saved answer", many: "saved answers" },
    {
      there: answers.filter((a) => a.drafted),
      one: "answer drafted from your facts",
      many: "answers drafted from your facts",
    },
  ];
  const named = kinds
    .filter(({ there }) => there.length > 0)
    .map(({ there, one, many }) => `${count(there.length)} ${there.length === 1 ? one : many}`);
  return list(["your résumé for this job", ...(withLetter ? ["your cover letter"] : []), "your details", ...named]);
}

const heldBack = (answers: number): string =>
  answers === 0 ? "" : `${capital(count(answers))} ${answers === 1 ? "answer is" : "answers are"} held back.`;

type Read = "answers" | "letter" | null;

interface ReadingProps {
  what: Read;
  job: Job;
  answering: ReturnType<typeof useAnswering>;
  onClose: () => void;
}

/** The window over Today with what the person asked to read. */
function Reading({ what, job, answering, onClose }: ReadingProps) {
  if (what === "letter") return <LetterWindow jobId={job.id} onClose={onClose} />;
  if (what !== "answers") return null;
  return <AnswersDialog jobId={job.id} approved={job.state !== "ready"} answering={answering} onClose={onClose} />;
}

/** Their form, or the résumé to send by hand when the job was saved without a link. */
function WayToApply({ job, onOpen, busy }: { job: Job; onOpen: () => void; busy: boolean }) {
  if (!job.url)
    return (
      <a className={styles.main} href={linkTo("resume", job.id)}>
        Open the résumé
      </a>
    );
  return (
    <Button look="main" onClick={onOpen} disabled={busy}>
      {siteWithoutTheExtension(job) ? "Open their page" : "Open their form"}
    </Button>
  );
}

/** What would go to this employer, and the person's yes or no. Nothing moves without the yes. */
export function Application({ job, next }: { job: Job; next: () => void }) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const toSend = useToSend(job);
  const { letter } = toSend;
  const [opened, setOpened] = useState(false);
  const [reading, setReading] = useState<Read>(null);
  const answering = useAnswering();

  const openForm = () => {
    setOpened(true);
    void run((n) => n.openUrl(job.url));
  };
  const skipJob = () => void run((n) => skip(n, job.id));
  const moveOnAndSkip = () => {
    next();
    skipJob();
  };
  const make = async () => {
    const made = await run((n) => prepareApplication(n, job.id));
    if (made) window.location.hash = linkTo("resume", job.id);
  };
  const read = (
    <Button look="text" onClick={() => setReading("answers")}>
      Read the answers
    </Button>
  );
  const readLetter = () => setReading("letter");
  const dialog = <Reading what={reading} job={job} answering={answering} onClose={() => setReading(null)} />;

  if (job.state === "approved" || job.state === "filled") {
    return (
      <section className={styles.part}>
        <h2>{job.state === "filled" ? "Their form is filled in" : "Approved"}</h2>
        <p>
          {howItGoes(job, native.sample && opened)} {read}{" "}
          <LetterNote jobId={job.id} letter={letter} approved onRead={readLetter} />
        </p>
        <div className={styles.buttons}>
          <WayToApply job={job} onOpen={openForm} busy={busy} />
          <Button onClick={() => void run((n) => markSent(n, job.id))} disabled={busy}>
            I sent it
          </Button>
          <Button onClick={() => void run((n) => takeBack(n, job.id))} disabled={busy}>
            Take it back
          </Button>
        </div>
        <Problem>{problem ?? toSend.problem}</Problem>
        {dialog}
      </section>
    );
  }

  if (!job.state) {
    return (
      <section className={styles.part}>
        <h2>Nothing is ready to send yet</h2>
        <p>
          First Applitari puts together a résumé for this job from your facts. You read it before anything goes out.
        </p>
        <div className={styles.buttons}>
          <Button look="main" onClick={() => void make()} disabled={busy}>
            Make the résumé
          </Button>
          <Button onClick={skipJob} disabled={busy}>
            Skip
          </Button>
        </div>
        <Problem>{problem}</Problem>
      </section>
    );
  }

  if (toSend.noLines) {
    return (
      <section className={styles.part}>
        <h2>Your résumé has no lines</h2>
        <p>Every line is left out, so there is nothing to send. Start again from your facts on the résumé page.</p>
        <div className={styles.buttons}>
          <a className={styles.main} href={linkTo("resume", job.id)}>
            Open the résumé
          </a>
          <Button onClick={moveOnAndSkip} disabled={busy}>
            Skip
          </Button>
        </div>
        <Problem>{problem}</Problem>
      </section>
    );
  }

  return (
    <section className={styles.part}>
      <h2>Ready when you are</h2>
      <p>
        It sends {whatGoes(toSend.going, letter.goes !== null)}. {heldBack(toSend.answers.length - toSend.going.length)}{" "}
        {read}. <LetterNote jobId={job.id} letter={letter} approved={false} onRead={readLetter} /> {YOURS}
      </p>
      <div className={styles.buttons}>
        <Button
          look="main"
          onClick={() =>
            void run((n) => approve(n, job.id, { letter: letter.goes, answers: toSend.answers, resume: toSend.resume }))
          }
          disabled={busy || answering.busy || !toSend.known}
        >
          Approve and apply
        </Button>
        <a className={styles.second} href={linkTo("resume", job.id)}>
          See the résumé
        </a>
        <Button onClick={moveOnAndSkip} disabled={busy}>
          Skip
        </Button>
      </div>
      <Problem>{problem ?? toSend.problem ?? (reading === "answers" ? null : answering.problem)}</Problem>
      {dialog}
    </section>
  );
}
