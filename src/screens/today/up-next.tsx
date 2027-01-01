import { useState, type ReactNode } from "react";
import { interviewsUpNext, noteThanks, sayHowItWent } from "@/data/coming-up";
import { reminders, stopReminding, type Reminder } from "@/data/own-rules";
import { lengthOf } from "@/domain/applied";
import { whoAndWhen, WENT, type KnownInterview, type UpNext as Next } from "@/domain/coming-up";
import { dayOf } from "@/domain/days";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { FollowUpDialog, useFollowUps } from "@/screens/applied/follow-up";
import { ThankYou } from "@/screens/interview/thank-you";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./up-next.module.css";

const load = async (native: Native) => ({
  interviews: await interviewsUpNext(native),
  followUps: await reminders(native),
});

/** One line above today's jobs for what has a day of its own: an interview, or a follow-up asked for. */
export function UpNext() {
  const { data, problem } = useLoad(load);
  const [all, setAll] = useState(false);
  const [thanking, setThanking] = useState<KnownInterview | null>(null);
  const [following, setFollowing] = useState<Reminder | null>(null);
  const followUps = useFollowUps();

  const interviews = data?.interviews ?? [];
  const reminded = data?.followUps ?? [];
  const others = interviews.length + reminded.length - 1;
  // On the first line, so that a full week takes no more room than one interview.
  const toggle =
    others > 0 ? (
      <Button look="text" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? "Only this one" : `${capital(count(others))} more`}
      </Button>
    ) : null;
  const lines = [
    ...interviews.map((next, i) => (
      <InterviewLine
        key={next.interview.id}
        next={next}
        onThank={() => setThanking(next.interview)}
        also={i === 0 ? toggle : null}
      />
    )),
    ...reminded.map((reminder, i) => (
      <FollowUpLine
        key={reminder.jobId}
        reminder={reminder}
        onWrite={() => {
          setFollowing(reminder);
          followUps.show(reminder.jobId);
        }}
        also={i === 0 && interviews.length === 0 ? toggle : null}
      />
    )),
  ];
  return (
    <>
      {lines.length > 0 ? <ul aria-label="Coming up">{all ? lines : lines.slice(0, 1)}</ul> : null}
      <Problem>{problem}</Problem>
      {thanking ? <ThankYou interview={thanking} onClose={() => setThanking(null)} /> : null}
      {following && followUps.open === following.jobId ? (
        <FollowUpDialog job={following} followUps={followUps} />
      ) : null}
    </>
  );
}

interface LineProps {
  main: string;
  more: string;
  problem: string | null;
  children: ReactNode;
  /** The way to the other lines, on the first. */
  also: ReactNode;
}

function Line({ main, more, problem, children, also }: LineProps) {
  return (
    <li className={styles.line}>
      <p>
        <b>{main}</b> {more ? <span>{more}</span> : null}
      </p>
      <span className={styles.does}>
        {also}
        {children}
      </span>
      <Problem>{problem}</Problem>
    </li>
  );
}

function aboutIt(interview: KnownInterview): string {
  const { withWhom, place } = interview;
  return capital([withWhom && `with ${withWhom}`, lengthOf(interview), place].filter(Boolean).join(", "));
}

interface InterviewProps {
  next: Next;
  onThank: () => void;
  also: ReactNode;
}

function InterviewLine({ next: { kind, interview }, onThank, also }: InterviewProps) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const { id, jobId, company, link } = interview;

  if (kind === "how") {
    return (
      <Line main={`How did it go with ${company}?`} more="" problem={problem} also={also}>
        {WENT.map(([went, label]) => (
          <Button
            key={went}
            className={styles.small}
            onClick={() => void run((n) => sayHowItWent(n, id, went))}
            disabled={busy}
          >
            {label}
          </Button>
        ))}
      </Line>
    );
  }
  if (kind === "thank") {
    return (
      <Line
        main={`Thank ${company} for the interview?`}
        more="You read it and send it yourself."
        problem={problem}
        also={also}
      >
        <Button className={styles.small} onClick={onThank}>
          Write a thank-you
        </Button>
        <Button look="text" onClick={() => void run((n) => noteThanks(n, id, "no"))} disabled={busy}>
          Not now
        </Button>
      </Line>
    );
  }
  return (
    <Line main={whoAndWhen(interview, dayOf(native.now()))} more={aboutIt(interview)} problem={problem} also={also}>
      {link ? (
        <Button look="text" aria-label={`Join ${company}`} onClick={() => void run((n) => n.openUrl(link))}>
          Join
        </Button>
      ) : null}
      <a className={styles.go} aria-label={`Prepare for ${company}`} href={linkTo("interview", jobId)}>
        Prepare
      </a>
    </Line>
  );
}

interface FollowUpProps {
  reminder: Reminder;
  onWrite: () => void;
  also: ReactNode;
}

/** A follow-up one of the person's own rules reminds them of. */
function FollowUpLine({ reminder: { jobId, company, days }, onWrite, also }: FollowUpProps) {
  const { run, busy, problem } = useAct();
  return (
    <Line main={`Follow up with ${company}?`} more={`No answer for ${count(days)} days.`} problem={problem} also={also}>
      <Button className={styles.small} aria-label={`Write a follow-up to ${company}`} onClick={onWrite}>
        Write a follow-up
      </Button>
      <Button
        look="text"
        aria-label={`Don’t remind me of ${company}`}
        onClick={() => void run((n) => stopReminding(n, jobId))}
        disabled={busy}
      >
        Not now
      </Button>
    </Line>
  );
}
