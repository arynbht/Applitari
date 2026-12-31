import { useState } from "react";
import { sentJobs, type SentJob } from "@/data/sent";
import { givenAnswers, hiddenColumns, hideColumns, type GivenAnswer } from "@/data/sheet";
import { isOver, STATUSES, statusOf, type Status } from "@/domain/applied";
import { csv } from "@/domain/csv";
import { clockOf, onDay } from "@/domain/days";
import { COLUMNS, HIDDEN_AT_FIRST, sheetRows, type ColumnId } from "@/domain/sheet";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useApp, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { useNarrow } from "@/ui/narrow";
import { Problem } from "@/ui/notice";
import { PageTop } from "@/ui/page-top";
import { AddSent } from "./add-sent";
import styles from "./sheet.module.css";
import { SheetList } from "./sheet-list";
import { SheetTable } from "./sheet-table";
import { Filters, Views } from "./top";

async function load({ db, now }: Native) {
  const [jobs, given, hidden] = await Promise.all([sentJobs(db, now()), givenAnswers(db), hiddenColumns(db)]);
  return { jobs, given, hidden: COLUMNS.map((c) => c.id).filter((id) => (hidden ?? HIDDEN_AT_FIRST).includes(id)) };
}

/** Every application that went out, in rows and columns that can be changed in place. */
export function SheetScreen() {
  const { data, problem } = useLoad(load);
  if (!data) return <PageTop here="applied" title={problem ? "Your applications didn’t load." : ""} more={problem} />;
  return (
    <>
      <Sheet {...data} />
      <Problem>{problem}</Problem>
    </>
  );
}

type Show = "All" | Status;

interface Data {
  jobs: SentJob[];
  given: GivenAnswer[];
  hidden: ColumnId[];
}

function Sheet({ jobs, given, hidden }: Data) {
  const { native } = useApp();
  const { run, busy, problem } = useAct();
  const narrow = useNarrow();
  const clock = clockOf(native.now());
  const [show, setShow] = useState<Show>("All");
  const [adding, setAdding] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const shown = show === "All" ? jobs : jobs.filter((job) => statusOf(job) === show);
  const options: [Show, number][] = [
    ["All", jobs.length],
    ...STATUSES.map((s): [Show, number] => [s, jobs.filter((job) => statusOf(job) === s).length]),
  ];
  const hide = (columns: ColumnId[]) => void run((n) => hideColumns(n, columns));

  async function download() {
    setSaved(null);
    await run(async (n) => {
      const bytes = new TextEncoder().encode(csv(sheetRows(jobs, clock, given)));
      setSaved(`Saved as ${await n.saveFile(`applications-${clock.slice(0, 10)}.csv`, bytes)}.`);
    });
  }
  const none = jobs.length === 0;

  return (
    <>
      <PageTop
        here="applied"
        {...headline(jobs, clock)}
        more="Each one adds itself when you send it. Everything can be changed in place."
        beside={<Views on="sheet" />}
      >
        <div className={styles.tools}>
          <Filters options={options} chosen={show} choose={setShow} />
          <div className={styles.buttons}>
            {narrow ? (
              <Button look="main" onClick={() => setAdding(true)}>
                Add one
              </Button>
            ) : (
              <Button onClick={() => setChoosing(true)}>
                Columns, {COLUMNS.length - hidden.length} of {COLUMNS.length}
              </Button>
            )}
            <Button onClick={() => void download()} disabled={busy || none}>
              {narrow ? "Download" : "Download as a spreadsheet"}
            </Button>
          </div>
        </div>
        <p role="status" className={styles.saved}>
          {saved}
        </p>
        <Problem>{problem}</Problem>
        {narrow ? (
          <SheetList jobs={shown} clock={clock} given={given} />
        ) : (
          <SheetTable jobs={shown} clock={clock} given={given} hidden={hidden} onAdd={() => setAdding(true)} />
        )}
      </PageTop>
      <div className={`band ${styles.low}`}>
        {narrow ? null : <NotShown hidden={hidden} show={(id) => hide(hidden.filter((h) => h !== id))} />}
        <section className={styles.prose}>
          <h2>What fills itself in</h2>
          <p>
            The company, dates, pay, résumé and posting come from the application. A copy of each posting is kept, so
            you can read it after they take it down.
          </p>
          <p>You add the login and the status page once. Passwords are never asked for or kept.</p>
        </section>
      </div>
      {adding ? <AddSent onClose={() => setAdding(false)} /> : null}
      {choosing ? <Columns hidden={hidden} hide={hide} onClose={() => setChoosing(false)} /> : null}
    </>
  );
}

function NotShown({ hidden, show }: { hidden: ColumnId[]; show: (id: ColumnId) => void }) {
  if (hidden.length === 0) return null;
  return (
    <section>
      <h2>Columns not shown</h2>
      <p className={styles.sub}>They still go in the download.</p>
      <div className={styles.notShown}>
        {COLUMNS.filter((c) => hidden.includes(c.id)).map((c) => (
          <Button key={c.id} look="text" onClick={() => show(c.id)}>
            Show {c.label.toLowerCase()}
          </Button>
        ))}
      </div>
    </section>
  );
}

interface ColumnsProps {
  hidden: ColumnId[];
  hide: (columns: ColumnId[]) => void;
  onClose: () => void;
}

/** The first column says which job a row is, so it always shows. */
function Columns({ hidden, hide, onClose }: ColumnsProps) {
  const [name, ...rest] = COLUMNS;
  return (
    <Dialog title="Columns" onClose={onClose}>
      <p>{name.label} always shows. The others are remembered, and all of them go in the download.</p>
      <div className={styles.columns}>
        {rest.map(({ id, label }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={!hidden.includes(id)}
              onChange={(e) => hide(e.target.checked ? hidden.filter((h) => h !== id) : [...hidden, id])}
            />
            {label}
          </label>
        ))}
      </div>
    </Dialog>
  );
}

function headline(jobs: SentJob[], clock: string) {
  if (jobs.length === 0) return { title: "Nothing has been sent yet." };
  const title = `${capital(count(jobs.length))} ${jobs.length === 1 ? "application" : "applications"} sent.`;
  const coming = jobs
    .filter((job) => job.state !== "rejected")
    .flatMap((job) => job.interviews.filter((i) => !isOver(i, clock)).map((i) => ({ ...i, company: job.company })))
    .sort((a, b) => `${a.day}${a.at ?? ""}`.localeCompare(`${b.day}${b.at ?? ""}`))[0];
  return { title, good: coming ? `${coming.company} is next, ${onDay(coming.day, clock.slice(0, 10))}.` : null };
}
