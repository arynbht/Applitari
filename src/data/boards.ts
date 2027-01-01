import type { BoardKind, Native } from "@/native/native";
import { insert, newId, type Db } from "./db";

export interface Board {
  id: string;
  kind: BoardKind;
  token: string;
  company: string;
}

/** Starts following a board, or follows it again. One already followed stays as it is. */
export async function addBoard({ db, now }: Native, board: Omit<Board, "id">): Promise<Board> {
  const row = insert("boards", { ...board, id: newId(), created_at: now().toISOString() });
  await db.batch([{ ...row, sql: `${row.sql} on conflict (kind, token) do update set unfollowed_at = null` }]);
  const [followed] = await db.all<Board>("select id, kind, token, company from boards where kind = ? and token = ?", [
    board.kind,
    board.token,
  ]);
  return followed!;
}

export interface FollowedBoard extends Board {
  checkedAt: string | null;
  problem: string | null;
  /** How many of its open jobs haven't been read. */
  unread: number;
}

/** What could be read at a board: open, not skipped, and with nothing odd about it. */
const UNREAD_AT = `j.read_at is null and j.closed_at is null and j.skipped_at is null
  and not exists (select 1 from doubts d where d.job_id = j.id)`;

/** The unread jobs of one board, the latest first. */
export async function unreadAt(db: Db, boardId: string): Promise<string[]> {
  const rows = await db.all<{ id: string }>(
    `select j.id from jobs j where j.board_id = ? and ${UNREAD_AT} order by j.found_at desc, j.id`,
    [boardId],
  );
  return rows.map((row) => row.id);
}

export function followedBoards(db: Db): Promise<FollowedBoard[]> {
  return db.all<FollowedBoard>(
    `select id, kind, token, company, checked_at as checkedAt, problem,
      (select count(*) from jobs j where j.board_id = boards.id and ${UNREAD_AT}) as unread from boards
    where unfollowed_at is null order by company, id`,
  );
}

export async function isFollowed(db: Db, boardId: string): Promise<boolean> {
  const rows = await db.all("select 1 from boards where id = ? and unfollowed_at is null", [boardId]);
  return rows.length > 0;
}

/** A job missing from its page for a few days may be back. After that it has closed. */
const MAY_COME_BACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Companies no longer followed that still have an open job, neither sent nor skipped, or one that
 * left their page within the week.
 */
export function unfollowedBoardsWithOpenJobs({ db, now }: Native): Promise<Board[]> {
  return db.all<Board>(
    `select id, kind, token, company from boards b
    where unfollowed_at is not null and exists (
      select 1 from jobs j left join applications a on a.job_id = j.id
      where j.board_id = b.id and (j.closed_at is null or j.left_at > ?) and j.skipped_at is null and a.sent_at is null
    )
    order by company, id`,
    [new Date(now().getTime() - MAY_COME_BACK_MS).toISOString()],
  );
}

/** The company as one that was looked at, while it is followed. A look at another only closes its jobs. */
export const lookedAt = async (db: Db, board: Board): Promise<string[]> =>
  (await isFollowed(db, board.id)) ? [board.company] : [];

/** The jobs already found stay, and while there are any the company is kept with them. */
export function stopFollowing({ db, now }: Native, boardId: string): Promise<void> {
  return db.batch([
    { sql: "update boards set unfollowed_at = ? where id = ?", params: [now().toISOString(), boardId] },
    {
      sql: "delete from boards where id = ? and not exists (select 1 from jobs where board_id = boards.id)",
      params: [boardId],
    },
  ]);
}
