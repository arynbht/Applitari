import { useId, useState } from "react";
import type { SentJob } from "@/data/sent";
import type { GivenAnswer } from "@/data/sheet";
import { nextStep, statusOf } from "@/domain/applied";
import { COLUMNS } from "@/domain/sheet";
import { CELLS, StatusTag, type CellProps } from "./cells";
import styles from "./sheet.module.css";

/** The sheet on a phone: one row for each application, and everything about it when opened. */
export function SheetList({ jobs, clock, given }: { jobs: SentJob[]; clock: string; given: GivenAnswer[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (jobs.length === 0) return <p className={styles.noItems}>None right now.</p>;
  return (
    <ul className={styles.items}>
      {jobs.map((job) => (
        <Item
          key={job.jobId}
          job={job}
          clock={clock}
          given={given}
          open={open === job.jobId}
          onToggle={() => setOpen(open === job.jobId ? null : job.jobId)}
        />
      ))}
    </ul>
  );
}

function Item({ open, onToggle, ...cell }: CellProps & { open: boolean; onToggle: () => void }) {
  const { job, clock } = cell;
  const id = useId();
  const next = nextStep(job, clock);
  return (
    <li>
      <button type="button" className={styles.item} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span>
          <b>{job.company}</b>
          <small>{job.title}</small>
          {next && !open ? (
            <small>
              {[next.what, next.when.replace("Was", "was").replace("Today", "today")].filter(Boolean).join(", ")}
            </small>
          ) : null}
        </span>
        <StatusTag status={statusOf(job)} />
      </button>
      <dl id={id} className={styles.opened} hidden={!open}>
        {open
          ? COLUMNS.map(({ id: column, label }) => {
              const Cell = CELLS[column];
              return (
                <div key={column}>
                  <dt>{label}</dt>
                  <dd>
                    <Cell {...cell} />
                    {column === "login" ? <small>Password is in your password manager</small> : null}
                  </dd>
                </div>
              );
            })
          : null}
      </dl>
    </li>
  );
}
