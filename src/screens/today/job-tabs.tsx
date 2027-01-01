import { useRef, type KeyboardEvent } from "react";
import type { Job } from "@/data/today";
import { STANDING_LABEL, tally } from "@/domain/standing";
import styles from "./job-tabs.module.css";

const DONE: Record<string, string> = { approved: "Approved", filled: "Form filled in" };

interface Props {
  jobs: Job[];
  chosen: string;
  choose: (id: string) => void;
}

/** Today's jobs. Five marks each, so the strongest shows before anything is read. */
export function JobTabs({ jobs, chosen, choose }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = jobs.findIndex((j) => j.id === chosen);
    const to = (at + step + jobs.length) % jobs.length;
    choose(jobs[to]?.id ?? chosen);
    row.current?.querySelectorAll("button")[to]?.focus();
  };
  return (
    <div className={styles.tabs} role="tablist" aria-label="Today’s jobs" ref={row} onKeyDown={move}>
      {jobs.map((job) => {
        const { proven, word, gap } = tally(job.asks.map((a) => a.standing));
        return (
          <button
            key={job.id}
            type="button"
            role="tab"
            aria-selected={job.id === chosen}
            tabIndex={job.id === chosen ? 0 : -1}
            onClick={() => choose(job.id)}
          >
            <b>{job.company}</b>
            <span>{DONE[job.state ?? ""] ?? (job.first ? "First by your rule" : job.title)}</span>
            <span className={styles.marks} title={`${proven} proven, ${word} on your word, ${gap} not yet`}>
              {job.asks.map((a) => (
                <i key={a.id} className={styles[a.standing]} title={STANDING_LABEL[a.standing]} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
