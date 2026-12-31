import type { CSSProperties, ReactNode } from "react";
import { markSent } from "@/data/applications";
import { letGo, type SentJob, type UnsentJob } from "@/data/sent";
import { isOver, nthInterview, QUIET_DAYS, timeOf } from "@/domain/applied";
import { addDays, longDay, onDay, shortDay, weekday } from "@/domain/days";
import { count } from "@/domain/words";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useNarrow } from "@/ui/narrow";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./applied.module.css";

interface RowProps {
  who: ReactNode;
  /** What holds the two sides apart: the days waited, or the one thing to do. */
  silence: ReactNode;
  days?: number;
  back: ReactNode;
  look: "none" | "talk" | "no";
  problem: string | null;
}

function Row({ who, silence, days, back, look, problem }: RowProps) {
  return (
    <li className={days === undefined ? `${styles.wait} ${styles.unsent}` : styles.wait}>
      {who}
      <div className={styles.silence} style={{ "--d": days } as CSSProperties}>
        {silence}
      </div>
      <div className={`${styles.back} ${styles[look]}`}>{back}</div>
      <Problem>{problem}</Problem>
    </li>
  );
}

/** Approved here, and not known to have gone out. Only the person knows whether it did. */
export function UnsentRow({ job, today }: { job: UnsentJob; today: string }) {
  const { run, busy, problem } = useAct();
  const narrow = useNarrow();
  const filled = job.state === "filled";
  const sentIt = (
    <Button
      className={narrow ? "" : styles.act}
      aria-label={`I sent it: ${job.company}`}
      onClick={() => void run((n) => markSent(n, job.jobId))}
      disabled={busy}
    >
      I sent it
    </Button>
  );
  return (
    <Row
      who={
        <a className={styles.who} href={linkTo("jobs", job.jobId)}>
          <b>{job.company}</b>
          <span>
            {job.title}, {filled ? "form filled in" : "approved"} {shortDay(job.on)}
          </span>
        </a>
      }
      silence={narrow ? null : sentIt}
      back={
        <>
          <p>
            {filled
              ? `The form was filled in ${onDay(job.on, today)}. Did you send it?`
              : `You approved it ${onDay(job.on, today)}. The form isn’t filled in yet.`}
          </p>
          {narrow ? sentIt : null}
          {job.url ? (
            <Button look="text" onClick={() => void run((n) => n.openUrl(job.url))} disabled={busy}>
              Open the form
            </Button>
          ) : null}
        </>
      }
      look="none"
      problem={problem}
    />
  );
}

interface SentProps {
  job: SentJob;
  clock: string;
  chosen: boolean;
  onChoose: () => void;
  onFollowUp: () => void;
  onAnswered: () => void;
}

const inDays = (days: number) => (days === 0 ? "Today" : `${days} ${days === 1 ? "day" : "days"}`);

/** One application: who it went to, how long it waited, and what came back. */
export function SentRow({ job, clock, chosen, onChoose, onFollowUp, onAnswered }: SentProps) {
  const { run, busy, problem } = useAct();
  const narrow = useNarrow();
  const followUp = job.quiet ? (
    <Button
      look="main"
      className={narrow ? "" : styles.act}
      aria-label={`Write a follow-up: ${job.company}`}
      onClick={onFollowUp}
    >
      Write a follow-up
    </Button>
  ) : null;
  return (
    <Row
      who={
        <button type="button" className={styles.who} aria-pressed={chosen} onClick={onChoose}>
          <b>{job.company}</b>
          <span>
            {job.title}, sent {shortDay(job.sentOn)}
          </span>
        </button>
      }
      days={job.waited}
      silence={followUp && !narrow ? followUp : <i>{inDays(job.waited)}</i>}
      back={
        <>
          <Said job={job} clock={clock} />
          {narrow ? followUp : null}
          {job.state === "sent" && (job.followedUp || job.letGoOn) ? (
            <Button
              look="text"
              aria-label={`${job.letGoOn ? "Keep waiting" : "Let it go"}: ${job.company}`}
              onClick={() => void run((n) => letGo(n, job.jobId, !job.letGoOn))}
              disabled={busy}
            >
              {job.letGoOn ? "Keep waiting" : "Let it go"}
            </Button>
          ) : null}
          <Next job={job} clock={clock} onAnswered={onAnswered} />
        </>
      }
      look={job.state === "sent" ? "none" : job.state === "rejected" ? "no" : "talk"}
      problem={problem}
    />
  );
}

const on = (day: string | null) => (day ? ` on ${longDay(day)}` : "");

/** What came back, in a sentence, with one quiet line of what came before it. */
function Said({ job, clock }: { job: SentJob; clock: string }) {
  const [main, before] = said(job, clock);
  return (
    <p>
      {main}
      {before ? <small>{before}</small> : null}
    </p>
  );
}

function said(job: SentJob, clock: string): [string, string?] {
  switch (job.state) {
    case "sent":
      return [stillSilent(job)];
    case "heard":
      return [`They wrote back${on(job.heardOn)}.`];
    case "offer":
      return [`They made an offer${on(job.heardOn)}.`];
    case "rejected":
      return [`They said no${on(job.heardOn)}.`];
    case "interview":
      return aboutInterviews(job, clock);
  }
}

function stillSilent({ letGoOn, followedUpOn, quiet, days, sentOn }: SentJob): string {
  if (letGoOn) return `No answer. You let it go on ${longDay(letGoOn)}.`;
  if (followedUpOn) return `You followed up on ${longDay(followedUpOn)}. No answer yet.`;
  if (quiet) return `No answer in ${count(days)} days.`;
  return `No answer yet. That’s normal until ${longDay(addDays(sentOn, QUIET_DAYS))}.`;
}

function aboutInterviews({ interviews, answeredOn }: SentJob, clock: string): [string, string?] {
  const wrote = answeredOn ? `They wrote back on ${longDay(answeredOn)}.` : undefined;
  const next = interviews.findIndex((i) => !isOver(i, clock));
  const last = interviews.findLast((i) => isOver(i, clock));
  if (next >= 0) {
    const when = timeOf(interviews[next]!, (day) => `${weekday(day)}, ${longDay(day)}`);
    const before = last ? `${next === 1 ? "The first" : "The last one"} was on ${longDay(last.day)}.` : wrote;
    return [`${nthInterview(next)} on ${when}`, before];
  }
  if (last) return [`You talked on ${longDay(last.day)}. They haven’t said more.`, "Write down what they asked."];
  return ["They want to talk. When is it?", wrote];
}

/** The one thing to do about an answer, or a way to write one down. */
function Next({ job, clock, onAnswered }: Pick<SentProps, "job" | "clock" | "onAnswered">) {
  const answered = (label: string) => (
    <Button look="text" aria-label={`${label}: ${job.company}`} onClick={onAnswered}>
      {label}
    </Button>
  );
  if (job.state === "rejected") return null;
  if (job.state === "sent") return answered("They answered");
  if (job.state !== "interview") return answered("They said more");
  const coming = job.interviews.some((i) => !isOver(i, clock));
  const label = coming ? "Prepare" : job.interviews.length > 0 ? "What they asked" : "Add the day";
  return (
    <>
      {coming ? null : answered("They said more")}
      <a className={styles.prepare} aria-label={`${label}: ${job.company}`} href={linkTo("interview", job.jobId)}>
        {label}
      </a>
    </>
  );
}
