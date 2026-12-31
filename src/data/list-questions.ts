import type { ListKind } from "@/domain/lists";
import type { Native } from "@/native/native";
import { update, type Db, type Statement } from "./db";

export const asked = (list: ListKind, question: string, at: Date): Statement => ({
  sql: `insert into list_questions (list, question, asked_at) values (?, ?, ?)
    on conflict (list, question) do update set asked_at = excluded.asked_at`,
  params: [list, question.toLowerCase(), at.toISOString()],
});

/** Notes when a list was asked something, before there is an answer. */
export const noteAsked = (db: Db, list: ListKind, question: string, at: Date): Promise<void> =>
  db.batch([asked(list, question, at)]);

/** The questions put to a list before, and when. */
export async function askedBefore(db: Db, list: ListKind): Promise<Map<string, string>> {
  const rows = await db.all<{ question: string; at: string }>(
    "select question, asked_at as at from list_questions where list = ?",
    [list],
  );
  return new Map(rows.map(({ question, at }) => [question, at]));
}

/** Open jobs from a list that it hasn't named since `since`, the longest unseen first. */
export const notSeenSince = (db: Db, list: ListKind, since: Date, most: number) =>
  db.all<{ id: string; url: string }>(
    `select j.id, j.url from jobs j left join applications a on a.job_id = j.id
    where j.public_list = ? and j.closed_at is null and j.skipped_at is null and a.sent_at is null
      and coalesce(j.seen_at, '') < ?
    order by j.seen_at, j.id limit ?`,
    [list, since.toISOString(), most],
  );

/** Notes that a list still has a job, or that it has closed there. */
export function saveStillOpen({ db, now }: Native, jobId: string, open: boolean): Promise<void> {
  const at = now().toISOString();
  return db.batch([update("jobs", open ? { seen_at: at } : { closed_at: at, left_at: at }, { id: jobId })]);
}
