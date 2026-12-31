import { useState } from "react";
import type { SentJob } from "@/data/sent";
import type { GivenAnswer } from "@/data/sheet";
import { COLUMNS, firstWay, sorted, wayOf, type ColumnId, type Sort } from "@/domain/sheet";
import { Button } from "@/ui/button";
import { CELLS } from "./cells";
import styles from "./sheet.module.css";

interface Props {
  jobs: SentJob[];
  clock: string;
  given: GivenAnswer[];
  hidden: ColumnId[];
  onAdd: () => void;
}

export function SheetTable({ jobs, clock, given, hidden, onAdd }: Props) {
  const [sort, setSort] = useState<Sort>({ by: "sent", down: true });
  const columns = COLUMNS.filter((c) => !hidden.includes(c.id));
  const choose = (by: ColumnId) => setSort((now) => ({ by, down: now.by === by ? !now.down : firstWay(by) }));
  const wide = columns.reduce((sum, c) => sum + c.width, 0);

  return (
    <div className={styles.around}>
      <table className={styles.sheet} style={{ minWidth: wide }}>
        <caption className="visually-hidden">Applications you sent</caption>
        <colgroup>
          {columns.map((c) => (
            <col key={c.id} style={{ width: c.width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map(({ id, label }) => {
              const by = sort.by === id;
              return (
                <th key={id} scope="col" aria-sort={by ? (sort.down ? "descending" : "ascending") : undefined}>
                  <button type="button" onClick={() => choose(id)}>
                    {label}
                    <svg viewBox="0 0 9 6" aria-hidden="true" data-up={by && !sort.down ? "" : undefined}>
                      <path d="M1 1l3.5 3.5L8 1" />
                    </svg>
                  </button>
                  {by ? <small>{wayOf(sort)}</small> : null}
                  {id === "login" && !by ? <small>Password is in your password manager</small> : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted(jobs, sort, clock, given).map((job) => (
            <tr key={job.jobId}>
              {columns.map(({ id }) => {
                const Cell = CELLS[id];
                const cell = <Cell job={job} clock={clock} given={given} />;
                return id === "job" ? (
                  <th key={id} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={id}>{cell}</td>
                );
              })}
            </tr>
          ))}
          {jobs.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className={styles.noRows}>
                None right now.
              </td>
            </tr>
          ) : null}
          <tr className={styles.add}>
            <td colSpan={columns.length}>
              <Button look="text" onClick={onAdd}>
                Add one you sent yourself
              </Button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
