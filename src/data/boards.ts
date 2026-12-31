import type { BoardKind, Native } from "@/native/native";
import { insert, newId, type Db } from "./db";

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
