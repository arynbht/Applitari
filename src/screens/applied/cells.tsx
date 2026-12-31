import { useState, type ReactNode } from "react";
import { heardOn } from "@/data/sent";
import { changeJob, keep, setSentOn, setStatus, type GivenAnswer } from "@/data/sheet";
import type { SentJob } from "@/data/sent";
import { nextStep, SAYABLE, statusOf, type SentState, type Status } from "@/domain/applied";
import { shortDay } from "@/domain/days";
import { answersOf, postingOf, siteName, type ColumnId } from "@/domain/sheet";
import { pay } from "@/domain/words";
import { useAct } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { useCopy } from "@/ui/copy";
import { linkTo } from "@/ui/route";
import { EditCell } from "./edit-cell";
import { AnswersGiven } from "./from-you";
import { SavedPosting } from "./saved-posting";
import styles from "./sheet.module.css";

export interface CellProps {
  job: SentJob;
  /** The day and time now. */
  clock: string;
  given: GivenAnswer[];
}

const LOOK: Record<Status, string | undefined> = {
  Sent: styles.out,
  "Heard back": styles.out,
  Interview: styles.talk,
  Offer: styles.talk,
  No: styles.no,
  "No answer": styles.silent,
};

export const StatusTag = ({ status }: { status: Status }) => (
  <span className={`${styles.state} ${LOOK[status]}`}>{status}</span>
);

const Nothing = ({ children }: { children: ReactNode }) => <span className={styles.nothing}>{children}</span>;

function JobCell({ job }: CellProps) {
  const { company, title } = job;
  return (
    <EditCell
      what={`company and role for ${company}`}
      boxes={[
        { label: "Company", value: company },
        { label: "Role", value: title },
      ]}
      save={(n, [name = "", role = ""]) => changeJob(n, job.jobId, { company: name, title: role })}
    >
      <b>{company}</b>
      <small>{title}</small>
    </EditCell>
  );
}

function StatusCell({ job }: CellProps) {
  const status = statusOf(job);
  const options = SAYABLE.map(([state, label]): [string, string] => [
    state,
    state === "sent" ? statusOf({ ...job, state }) : label,
  ]);
  return (
    <EditCell
      what={`status for ${job.company}`}
      boxes={[{ label: "Status", value: job.state, options }]}
      save={(n, [state]) => setStatus(n, job.jobId, state as SentState)}
    >
      <StatusTag status={status} />
    </EditCell>
  );
}

function SentCell({ job, clock }: CellProps) {
  return (
    <EditCell
      what={`the day sent for ${job.company}`}
      boxes={[{ label: "Sent", value: job.sentOn, type: "date", max: clock.slice(0, 10) }]}
      save={(n, [day = ""]) => setSentOn(n, job.jobId, day)}
    >
      {shortDay(job.sentOn)}
    </EditCell>
  );
}

function HeardCell({ job, clock }: CellProps) {
  return (
    <EditCell
      what={`last heard for ${job.company}`}
      boxes={[{ label: "Last heard", value: job.heardOn ?? "", type: "date", max: clock.slice(0, 10) }]}
      save={(n, [day]) => (day ? heardOn(n, job.jobId, day) : setStatus(n, job.jobId, "sent"))}
    >
      {job.heardOn ? shortDay(job.heardOn) : <Nothing>Nothing</Nothing>}
    </EditCell>
  );
}

function NextCell({ job, clock }: CellProps) {
  const next = nextStep(job, clock);
  return (
    <EditCell
      what={`what’s next for ${job.company}`}
      boxes={[{ label: "What’s next", value: next?.what ?? "" }]}
      save={(n, [words]) => keep(n, job.jobId, { next: words })}
    >
      {next ? (
        <>
          {next.what}
          {next.when ? <small>{next.when}</small> : null}
        </>
      ) : (
        <Nothing>Nothing</Nothing>
      )}
    </EditCell>
  );
}

function PayCell({ job }: CellProps) {
  const written = pay(job.payMin, job.payMax);
  return (
    <EditCell
      what={`pay and place for ${job.company}`}
      boxes={[
        { label: "Pay", value: written },
        { label: "Place", value: job.place },
      ]}
      save={(n, [amount = "", place = ""]) => changeJob(n, job.jobId, { pay: amount, place })}
    >
      {written || <Nothing>Pay not given</Nothing>}
      {job.place ? <small>{job.place}</small> : null}
    </EditCell>
  );
}

function ResumeCell({ job }: CellProps) {
  if (job.outside) return <Nothing>Not kept</Nothing>;
  return (
    <a className={styles.link} href={linkTo("resume", job.jobId)} aria-label={`See the résumé for ${job.company}`}>
      See it
    </a>
  );
}

function LoginCell({ job }: CellProps) {
  const { copy, copied, problem } = useCopy();
  const { run, problem: notOpened } = useAct();
  const { signInUrl, signInAs, company } = job;
  return (
    <div className={styles.login}>
      <EditCell
        what={`login for ${company}`}
        boxes={[
          { label: "Sign-in page", value: signInUrl, type: "url" },
          { label: "Email or username", value: signInAs },
        ]}
        save={(n, [url, as]) => keep(n, job.jobId, { signInUrl: url, signInAs: as })}
      >
        {signInUrl || signInAs ? (
          <>
            {siteName(signInUrl) || signInAs}
            {signInUrl && signInAs ? <small>{signInAs}</small> : null}
          </>
        ) : (
          <Nothing>None added</Nothing>
        )}
      </EditCell>
      {signInUrl ? (
        <Button
          look="text"
          aria-label={`Open the sign-in for ${company}`}
          onClick={() => void run((n) => n.openUrl(signInUrl))}
        >
          Open
        </Button>
      ) : null}
      {signInAs ? (
        <Button look="text" aria-label={`Copy ${signInAs} for ${company}`} onClick={() => void copy(signInAs)}>
          {copied === signInAs ? "Copied" : "Copy"}
        </Button>
      ) : null}
      <span role="status" className={problem || notOpened ? styles.wrong : "visually-hidden"}>
        {problem ?? notOpened ?? (copied ? "Copied." : "")}
      </span>
    </div>
  );
}

function PostingCell({ job }: CellProps) {
  const [reading, setReading] = useState(false);
  const { run, busy, problem } = useAct();
  const label = postingOf(job);
  async function open() {
    if (label !== "Open") return setReading(true);
    let gone = false;
    await run(async (n) => {
      gone = !(await n.look(job.url)).opens;
      if (!gone) await n.openUrl(job.url);
    });
    setReading(gone);
  }
  return (
    <div className={styles.stack}>
      <Button
        look="text"
        aria-label={label ? `${label}: ${job.company} posting` : `Add the posting for ${job.company}`}
        onClick={() => void open()}
        disabled={busy}
      >
        {label || "Add it"}
      </Button>
      {problem ? (
        <span role="alert" className={styles.wrong}>
          {problem}
        </span>
      ) : null}
      {reading ? <SavedPosting job={job} onClose={() => setReading(false)} /> : null}
    </div>
  );
}

function StatusPageCell({ job }: CellProps) {
  const { run, problem } = useAct();
  const { statusUrl, company } = job;
  return (
    <div className={styles.stack}>
      {statusUrl ? (
        <Button
          look="text"
          aria-label={`Open the status page for ${company}`}
          onClick={() => void run((n) => n.openUrl(statusUrl))}
        >
          Open
        </Button>
      ) : null}
      <EditCell
        what={`status page for ${company}`}
        boxes={[{ label: "Status page", value: statusUrl, type: "url" }]}
        save={(n, [url]) => keep(n, job.jobId, { statusUrl: url })}
        quiet={statusUrl !== ""}
      >
        {statusUrl ? null : <Nothing>None</Nothing>}
      </EditCell>
      {problem ? (
        <span role="alert" className={styles.wrong}>
          {problem}
        </span>
      ) : null}
    </div>
  );
}

function ContactCell({ job }: CellProps) {
  return (
    <EditCell
      what={`contact for ${job.company}`}
      boxes={[{ label: "Contact", value: job.contact }]}
      save={(n, [contact]) => keep(n, job.jobId, { contact })}
    >
      {job.contact || <Nothing>None</Nothing>}
    </EditCell>
  );
}

function NotesCell({ job }: CellProps) {
  return (
    <EditCell
      what={`notes for ${job.company}`}
      boxes={[{ label: "Notes", value: job.notes, type: "notes" }]}
      save={(n, [notes]) => keep(n, job.jobId, { notes })}
    >
      {job.notes || <Nothing>None</Nothing>}
    </EditCell>
  );
}

function AnswersCell({ job, given }: CellProps) {
  const [reading, setReading] = useState(false);
  const answers = given.filter((a) => a.jobId === job.jobId);
  if (answers.length === 0) return <Nothing>{job.outside ? "Not kept" : "None"}</Nothing>;
  return (
    <>
      <Button
        look="text"
        aria-label={`See ${answersOf(answers.length).toLowerCase()} for ${job.company}`}
        onClick={() => setReading(true)}
      >
        {answersOf(answers.length)}
      </Button>
      {reading ? <AnswersGiven answers={answers} onClose={() => setReading(false)} /> : null}
    </>
  );
}

export const CELLS: Record<ColumnId, (props: CellProps) => ReactNode> = {
  job: JobCell,
  status: StatusCell,
  sent: SentCell,
  heard: HeardCell,
  next: NextCell,
  pay: PayCell,
  resume: ResumeCell,
  login: LoginCell,
  posting: PostingCell,
  statusPage: StatusPageCell,
  contact: ContactCell,
  notes: NotesCell,
  answers: AnswersCell,
};
