import type { ListedJob } from "@/data/jobs";
import type { ApplicationState } from "@/data/today";
import { isList, LISTS } from "@/domain/lists";
import { STANDING_LABEL } from "@/domain/standing";
import { capital, count, payOf } from "@/domain/words";
import { Button } from "@/ui/button";
import { Problem } from "@/ui/notice";
import { linkTo } from "@/ui/route";
import styles from "./jobs.module.css";

const STATE: Record<ApplicationState, string> = {
  ready: "Ready for you",
  approved: "Approved",
  filled: "Form filled in",
  sent: "Sent",
  heard: "Heard back",
  interview: "Interview",
  offer: "Offer",
  rejected: "Turned down",
};

function stateOf({ skipped, closed, read, state, doubts }: ListedJob): string {
  if (skipped) return "Skipped";
  if (state) return closed ? `${STATE[state]}. It has closed.` : STATE[state];
  if (doubts.length > 0) return "Doesn’t add up";
  return read ? "No résumé yet" : "Not read yet";
}

interface Props {
  job: ListedJob;
  /** A posting is being read, this one or another. */
  busy: boolean;
  reading: boolean;
  problem: string | null;
  onRead: () => void;
}

export function JobRow({ job, busy, reading, problem, onRead }: Props) {
  const where = [job.place, payOf(job), isList(job.publicList) ? `On ${LISTS[job.publicList].name}` : ""]
    .filter(Boolean)
    .join(". ");
  const again = job.listed ? "Read it" : "Read it again";
  return (
    <li className={styles.row}>
      <a className={styles.job} href={linkTo("jobs", job.id)}>
        <span className={styles.who}>
          <b>{job.company}</b>
          <span>{job.title}</span>
        </span>
        <span className={styles.quiet}>{where}</span>
        <Standings job={job} />
        <span className={styles.state}>{stateOf(job)}</span>
      </a>
      {reading ? (
        <p role="status" className={styles.reading}>
          Claude is reading it.
        </p>
      ) : job.read ? null : (
        <Button aria-label={`${again}: ${job.company}`} onClick={onRead} disabled={busy}>
          {again}
        </Button>
      )}
      <Problem>{problem}</Problem>
    </li>
  );
}

/** The marks from Today's tabs, and the same in words. */
function Standings({ job: { standings, counts } }: { job: ListedJob }) {
  if (standings.length === 0) return <span />;
  const { proven, word, gap } = counts;
  return (
    <span className={styles.standings}>
      <span className={styles.marks} title={`${proven} proven, ${word} on your word, ${gap} not yet`}>
        {standings.map((standing, i) => (
          <i key={i} className={styles[standing]} title={STANDING_LABEL[standing]} />
        ))}
      </span>
      <span className={styles.quiet}>
        {capital(count(proven))} proven, {count(word)} on your word, {count(gap)} not yet.
      </span>
    </span>
  );
}
