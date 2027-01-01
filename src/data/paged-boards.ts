import type { Posting } from "@/domain/posting";
import { fitsAny, isAvoided } from "@/domain/rules";
import type { Native } from "@/native/native";
import { isFollowed, type Board } from "./boards";
import { update, type Db } from "./db";
import { everySearch, savedSearches } from "./searches";

/** A company's jobs here, those that were longest not seen on its page first. */
export function jobsOnBoard(db: Db, boardId: string): Promise<{ id: string; sourceId: string; open: number }[]> {
  return db.all(
    `select j.id, j.source_id as sourceId, j.closed_at is null and a.sent_at is null as open
    from jobs j left join applications a on a.job_id = j.id
    where j.board_id = ? order by coalesce(j.seen_at, j.found_at), j.id`,
    [boardId],
  );
}

/** Notes that a job was asked about by itself and is still on the company's page. */
export const noteStillThere = ({ db, now }: Native, jobId: string): Promise<void> =>
  db.batch([update("jobs", { seen_at: now().toISOString() }, { id: jobId })]);

/**
 * The jobs on a company's page that are new here and fit a search, for a page that leaves out their
 * words. Those an earlier look left out come last: with their pay known, they didn't fit.
 */
export async function newAndFitting(db: Db, board: Board, listed: Posting[]): Promise<Posting[]> {
  const { neverShow } = await everySearch(db);
  if (isAvoided(board.company, neverShow) || !(await isFollowed(db, board.id))) return [];
  const here = new Set((await jobsOnBoard(db, board.id)).map((job) => job.sourceId));
  const searches = await savedSearches(db);
  const before = await db.all<{ key: string }>(
    "select key from looked_at where source = 'boards' and outcome in ('no_fit', 'same') and instr(key, ?) = 1",
    [`${board.id}:`],
  );
  const leftOut = new Set(before.map((row) => row.key));
  const wasLeftOut = (posting: Posting) => Number(leftOut.has(`${board.id}:${posting.sourceId}`));
  return [...new Map(listed.map((posting) => [posting.sourceId, posting])).values()]
    .filter((posting) => !here.has(posting.sourceId) && fitsAny(posting, searches))
    .sort((a, b) => wasLeftOut(a) - wasLeftOut(b));
}
