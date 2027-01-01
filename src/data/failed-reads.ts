import { localDay } from "@/domain/dates";
import type { Native } from "@/native/native";
import type { Db } from "./db";

const KEY = "failed_reads";
const GIVE_UP_AFTER_DAYS = 2;

/** The days each job's posting couldn't be read on, by job id. */
type FailedReads = Record<string, string[]>;

async function failedReads(db: Db): Promise<FailedReads> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [KEY]);
  return row ? (JSON.parse(row.value) as FailedReads) : {};
}

/** The jobs whose postings failed on so many days that the morning stops trying them. */
export async function givenUpOn(db: Db): Promise<Set<string>> {
  const failed = Object.entries(await failedReads(db));
  return new Set(failed.filter(([, days]) => days.length >= GIVE_UP_AFTER_DAYS).map(([id]) => id));
}

/** Whether the morning stopped trying to read this job's posting. */
export const isGivenUp = async (db: Db, jobId: string): Promise<boolean> => (await givenUpOn(db)).has(jobId);

/** The jobs whose postings have failed at all, which the morning tries last. */
export async function failedOn(db: Db): Promise<Set<string>> {
  return new Set(Object.keys(await failedReads(db)));
}

/** Counts today against these jobs, and forgets the jobs that closed, were read or are gone. */
export async function noteFailedReads({ db, now }: Native, jobIds: string[]): Promise<void> {
  const failed = await failedReads(db);
  const today = localDay(now());
  for (const id of jobIds) failed[id] = [...new Set([...(failed[id] ?? []), today])];
  const unread = await db.all<{ id: string }>("select id from jobs where read_at is null and closed_at is null");
  const still = new Set(unread.map((job) => job.id));
  const kept = Object.fromEntries(Object.entries(failed).filter(([id]) => still.has(id)));
  await db.batch([
    {
      sql: `insert into settings (key, value) values (?, ?)
        on conflict (key) do update set value = excluded.value`,
      params: [KEY, JSON.stringify(kept)],
    },
  ]);
}
