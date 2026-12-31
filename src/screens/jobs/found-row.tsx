import type { ReactNode } from "react";
import type { ListedJob } from "@/data/jobs";
import { isAboutTheCompany, reason } from "@/domain/doubts";
import { STANDING_LABEL, type Standing } from "@/domain/standing";
import { payOf } from "@/domain/words";
import { useApp } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import { Credit } from "./credit";
import styles from "./found.module.css";

const ORDER: Record<Standing, number> = { proven: 0, word: 1, gap: 2 };

/** The company, the job and where it was found. All of it opens the job, except a list's own name. */
function Offer({ job }: { job: ListedJob }) {
  return (
    <div className={styles.offer}>
      <b>
        <a href={linkTo("jobs", job.id)}>{job.company}</a>
      </b>
      <span>
        {job.title}. {payOf(job) || "Pay not given"}
      </span>
      <span>
        {job.place ? `${job.place}. ` : ""}
        <Credit job={job} className={job.publicList ? styles.credit : undefined} />
      </span>
    </div>
  );
}

function Does({ children, problem }: { children: ReactNode; problem: string | null }) {
  return (
    <>
      <div className={styles.does}>{children}</div>
      <Problem>{problem}</Problem>
    </>
  );
}

interface Props {
  job: ListedJob;
  busy: boolean;
  /** Claude is reading this one now. */
  reading: boolean;
  problem: string | null;
  onRead: () => void;
  onMake: () => void;
  onSkip: () => void;
}

/** A new job with each thing it asks for as proven, the person's word, or not yet. */
export function FoundRow({ job, busy, reading, problem, onRead, onMake, onSkip }: Props) {
  const { company } = job;
  const asks = [...job.asks].sort((a, b) => ORDER[a.standing] - ORDER[b.standing]);
  const skip = (
    <Button look="text" aria-label={`Skip ${company}`} onClick={onSkip} disabled={busy}>
      Skip
    </Button>
  );
  if (!job.read) {
    return (
      <li className={`${styles.found} ${styles.apart}`}>
        <Offer job={job} />
        <p className={styles.unread} role={reading ? "status" : undefined}>
          {reading ? "Claude is reading it." : "Not read yet, so what it asks for isn’t known."}
        </p>
        <Does problem={problem}>
          <Button className={styles.small} aria-label={`Read it: ${company}`} onClick={onRead} disabled={busy}>
            Read it
          </Button>
          {skip}
        </Does>
      </li>
    );
  }
  return (
    <li className={`${styles.found} ${asks[0]?.standing === "gap" ? styles.apart : styles.touch}`}>
      <Offer job={job} />
      <ul className={styles.meets} aria-label={`What ${company} asks for`}>
        {asks.map(({ text, standing }, i) => (
          <li key={i} className={styles[standing]}>
            {text}
            <span className="visually-hidden">. {STANDING_LABEL[standing]}</span>
          </li>
        ))}
      </ul>
      <Does problem={problem}>
        {job.state ? (
          <a className={styles.see} href={linkTo("resume", job.id)}>
            See the résumé<span className="visually-hidden"> for {company}</span>
          </a>
        ) : (
          <Button
            className={styles.small}
            aria-label={`Make the résumé for ${company}`}
            onClick={onMake}
            disabled={busy}
          >
            Make the résumé
          </Button>
        )}
        {skip}
      </Does>
    </li>
  );
}

interface DoubtProps {
  job: ListedJob;
  busy: boolean;
  problem: string | null;
  onSkip: () => void;
  onHide: () => void;
}

/** A job that doesn't add up, with each reason. It is still the person's to read. */
export function DoubtRow({ job, busy, problem, onSkip, onHide }: DoubtProps) {
  const now = useApp().native.now();
  const hides = job.doubts.some(isAboutTheCompany);
  return (
    <li className={`${styles.found} ${styles.apart} ${styles.doubt}`}>
      <Offer job={job} />
      <ul className={styles.meets} aria-label={`Why ${job.company} doesn’t add up`}>
        {job.doubts.map((doubt) => (
          <li key={doubt.kind} className={styles.gap}>
            {reason(doubt, job, now)}
          </li>
        ))}
      </ul>
      <Does problem={problem}>
        {hides ? (
          <Button className={styles.small} aria-label={`Hide ${job.company}`} onClick={onHide} disabled={busy}>
            Hide them
          </Button>
        ) : (
          <Button className={styles.small} aria-label={`Skip ${job.company}`} onClick={onSkip} disabled={busy}>
            Skip
          </Button>
        )}
        <a className={styles.read} href={linkTo("jobs", job.id)} aria-label={`Read it: ${job.company}`}>
          Read it
        </a>
      </Does>
    </li>
  );
}
