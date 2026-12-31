import type { Posting, Rules } from "@/domain/posting";
import type { BoardKind, Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";

/** The schema takes no longer posting. */
const LONGEST_POSTING = 60_000;

export interface Board {
  id: string;
  kind: BoardKind;
  token: string;
  company: string;
}

/** Starts following a board. One already followed stays as it is. */
export async function addBoard({ db, now }: Native, board: Omit<Board, "id">): Promise<Board> {
  const row = insert("boards", { ...board, id: newId(), created_at: now().toISOString() });
  await db.batch([{ ...row, sql: `${row.sql} on conflict (kind, token) do nothing` }]);
  const [followed] = await db.all<Board>("select id, kind, token, company from boards where kind = ? and token = ?", [
    board.kind,
    board.token,
  ]);
  return followed!;
}

export interface FollowedBoard extends Board {
  checkedAt: string | null;
  problem: string | null;
}

export function followedBoards(db: Db): Promise<FollowedBoard[]> {
  return db.all<FollowedBoard>(
    "select id, kind, token, company, checked_at as checkedAt, problem from boards order by company, id",
  );
}

/** The jobs already found stay. */
export function stopFollowing({ db }: Native, boardId: string): Promise<void> {
  return db.batch([{ sql: "delete from boards where id = ?", params: [boardId] }]);
}

export function saveRules({ db }: Native, rules: Rules): Promise<void> {
  return db.batch([update("settings", { value: JSON.stringify(rules) }, { key: "rules" })]);
}

export async function savedRules(db: Db): Promise<Rules> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = 'rules'");
  return JSON.parse(row!.value) as Rules;
}

interface SavedJob {
  id: string;
  sourceId: string;
  closedAt: string | null;
  applied: number;
}

export function savedJobs(db: Db, boardId: string): Promise<SavedJob[]> {
  return db.all<SavedJob>(
    `select j.id, j.source_id as sourceId, j.closed_at as closedAt, a.sent_at is not null as applied
      from jobs j left join applications a on a.job_id = j.id
      where j.board_id = ?`,
    [boardId],
  );
}

function newJob(board: Board, posting: Posting, foundAt: string) {
  return insert("jobs", {
    id: newId(),
    board_id: board.id,
    source_id: posting.sourceId,
    url: posting.url,
    company: board.company,
    title: posting.title,
    place: posting.place,
    pay_min: posting.payMin,
    pay_max: posting.payMax,
    posting: Array.from(posting.text).slice(0, LONGEST_POSTING).join(""),
    found_at: foundAt,
  });
}

/**
 * Brings the board's jobs up to date with what it lists now: adds the new ones, closes those that
 * left and reopens those that came back. A job that was applied to is never touched.
 */
export async function saveFound(
  { db, now }: Native,
  board: Board,
  postings: Posting[],
): Promise<{ added: number; closed: number }> {
  const at = now().toISOString();
  const saved = await savedJobs(db, board.id);
  const listed = new Map(postings.map((p) => [p.sourceId, p]));
  const known = new Set(saved.map((job) => job.sourceId));
  const untouched = saved.filter((job) => !job.applied);
  const left = untouched.filter((job) => !job.closedAt && !listed.has(job.sourceId));
  const back = untouched.filter((job) => job.closedAt && listed.has(job.sourceId));
  const fresh = [...listed.values()].filter((p) => !known.has(p.sourceId));
  await db.batch([
    ...fresh.map((posting) => newJob(board, posting, at)),
    ...left.map((job) => update("jobs", { closed_at: at }, { id: job.id })),
    ...back.map((job) => update("jobs", { closed_at: null }, { id: job.id })),
  ]);
  return { added: fresh.length, closed: left.length };
}
