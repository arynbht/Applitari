import { useState, type SyntheticEvent } from "react";
import { followedBoards, stopFollowing, type FollowedBoard } from "@/data/boards";
import { capital, count } from "@/domain/words";
import type { Native } from "@/native/native";
import { useAct, useLoad } from "@/ui/app-context";
import { Button } from "@/ui/button";
import { TextField } from "@/ui/field";
import { formText } from "@/ui/form";
import { Problem } from "@/ui/notice";
import { checkBoard, followBoard } from "@/work/boards";
import styles from "./jobs.module.css";
import { ReadAll } from "./read-all";

const load = ({ db }: Native) => followedBoards(db);

const WHEN = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const FIRST_SHOWN = 4;

export function Companies() {
  const { data: boards, problem } = useLoad(load);
  const [all, setAll] = useState(false);
  return (
    <section className={styles.part} aria-labelledby="companies">
      <h2 id="companies">Companies you follow</h2>
      <Follow />
      {boards?.length === 0 ? (
        <p>Paste the link of a careers page on Greenhouse, Lever or Ashby. Most companies use one of them.</p>
      ) : null}
      <ul>
        {(all ? boards : boards?.slice(0, FIRST_SHOWN))?.map((board) => (
          <Company key={board.id} board={board} />
        ))}
      </ul>
      {boards && !all && boards.length > FIRST_SHOWN ? (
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

function found({ added, closed }: { added: number; closed: number }): string {
  const jobs = added === 0 ? "No new jobs." : `${capital(count(added))} new ${added === 1 ? "job" : "jobs"}.`;
  return closed === 0 ? jobs : `${jobs} ${capital(count(closed))} closed.`;
}

function Company({ board }: { board: FollowedBoard }) {
  const { run, busy, problem } = useAct();
  const [note, setNote] = useState<string | null>(null);

  async function check() {
    setNote("Checking.");
    let said: string | null = null;
    await run(async (n) => (said = found(await checkBoard(n, board))));
    setNote(said);
  }

  return (
    <li className={styles.company}>
      <b>{board.company}</b>
      <span className={styles.sub}>
        {board.checkedAt ? `Last checked ${WHEN.format(new Date(board.checkedAt))}.` : "Not checked yet."}
      </span>
      <span className={styles.choices}>
        <ReadAll board={board} onSaid={setNote} />
        <Button look="text" aria-label={`Check now: ${board.company}`} onClick={() => void check()} disabled={busy}>
          Check now
        </Button>
        <Button
          look="text"
          aria-label={`Stop following ${board.company}`}
          onClick={() => void run((n) => stopFollowing(n, board.id))}
          disabled={busy}
        >
          Stop following
        </Button>
      </span>
      <p role="status" className={styles.outcome}>
        {note}
      </p>
      <Problem>{problem ?? board.problem}</Problem>
    </li>
  );
}
