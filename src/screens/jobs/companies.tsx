import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { addBoard, followedBoards, stopFollowing, type FollowedBoard } from "@/data/boards";
import { shortMoment } from "@/domain/dates";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { checkBoard, followBoard, type Checked } from "@/work/boards";
import styles from "./jobs.module.css";
import { ReadAll } from "./read-all";

const load = ({ db }: Native) => followedBoards(db);

const FIRST_SHOWN = 4;

const isSame = (a: FollowedBoard, b: FollowedBoard) => a.kind === b.kind && a.token === b.token;
const byCompany = (a: FollowedBoard, b: FollowedBoard) => (a.company < b.company ? -1 : a.company > b.company ? 1 : 0);

export function Companies() {
  const { data: boards, problem } = useLoad(load);
  const [all, setAll] = useState(false);
  // Each keeps its place in the list, so the next one doesn't move under a second click.
  const [stopped, setStopped] = useState<FollowedBoard[]>([]);
  const rows =
    boards && [...boards, ...stopped.filter((gone) => !boards.some((board) => isSame(board, gone)))].sort(byCompany);
  return (
    <section className={styles.part} aria-labelledby="companies">
      <h2 id="companies">Companies you follow</h2>
      <Follow />
      {rows?.length === 0 ? (
        <p>Paste the link of a careers page on Greenhouse, Lever, Ashby or SmartRecruiters. Many companies use one.</p>
      ) : null}
      <ul>
        {(all ? rows : rows?.slice(0, FIRST_SHOWN))?.map((board) => (
          <li key={`${board.kind} ${board.token}`} className={styles.company}>
            {boards?.includes(board) ? (
              <Company
                board={board}
                onStopped={() => setStopped((before) => [...before.filter((gone) => !isSame(board, gone)), board])}
              />
            ) : (
              <Stopped board={board} />
            )}
          </li>
        ))}
      </ul>
      {boards && rows && !all && rows.length > FIRST_SHOWN ? (
        <Button look="text" className={styles.more} onClick={() => setAll(true)}>
          Show all {boards.length} companies
        </Button>
      ) : null}
      <Problem>{problem}</Problem>
    </section>
  );
}

function Follow() {
  const { run, busy, problem } = useAct();

  async function follow(event: SyntheticEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const link = formText(event)("link");
    if (await run((n) => followBoard(n, link))) form.reset();
  }

  return (
    <form className={styles.form} onSubmit={(event) => void follow(event)}>
      <div className={styles.follow}>
        <TextField label="Careers link" name="link" inputMode="url" placeholder="https://jobs.lever.co/company" />
        <Button type="submit" disabled={busy}>
          Follow
        </Button>
      </div>
      <Problem>{problem}</Problem>
    </form>
  );
}

function found({ added, closed, waiting }: Checked): string {
  return [
    added === 0 ? "No new jobs." : `${capital(count(added))} new ${added === 1 ? "job" : "jobs"}.`,
    closed === 0 ? "" : `${capital(count(closed))} closed.`,
    waiting === 0 ? "" : `${capital(count(waiting))} more ${waiting === 1 ? "fits" : "fit"}. Check again for them.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** One that was just stopped. Its line takes the focus, which was on a button that is gone. */
function Stopped({ board: { kind, token, company } }: { board: FollowedBoard }) {
  const { run, busy, problem } = useAct();
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => line.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <p role="status" ref={line} tabIndex={-1}>
        You stopped following {company}.
      </p>
      <Button
        look="text"
        className={styles.again}
        aria-label={`Follow it again: ${company}`}
        onClick={() => void run((n) => addBoard(n, { kind, token, company }))}
        disabled={busy}
      >
        Follow it again
      </Button>
      <Problem>{problem}</Problem>
    </>
  );
}

function Company({ board, onStopped }: { board: FollowedBoard; onStopped: () => void }) {
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);

  async function check() {
    setNote("Checking.");
    let said: string | null = null;
    await run(async (n) => (said = found(await checkBoard(n, board))));
    setNote(said);
  }

  async function stop(n: Native) {
    await stopFollowing(n, board.id);
    onStopped();
  }

  return (
    <>
      <b>{board.company}</b>
      <span className={styles.sub}>
        {board.checkedAt ? `Last checked ${shortMoment(board.checkedAt)}.` : "Not checked yet."}
      </span>
      <span className={styles.choices}>
        <ReadAll board={board} onSaid={setNote} />
        <Button look="text" aria-label={`Check now: ${board.company}`} onClick={() => void check()} disabled={busy}>
          Check now
        </Button>
        <Button
          look="text"
          aria-label={`Stop following ${board.company}`}
          onClick={() => void run(stop)}
          disabled={busy}
        >
          Stop following
        </Button>
      </span>
      <p role="status" className={styles.outcome}>
        {note}
      </p>
      <Problem>{problem ?? board.problem}</Problem>
    </>
  );
}
