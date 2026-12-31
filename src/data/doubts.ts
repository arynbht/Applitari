import { doubtsOf, type Doubt } from "@/domain/doubts";
import type { Native } from "@/native/native";
import { insert, type Db, type Statement } from "./db";

/** Everything the reasons are worked out from, for the jobs still open and not sent. */
interface Doubted {
  id: string;
  company: string;
  posting: string;
  firstPostedAt: string | null;
}

export const doubtRows = (jobId: string, doubts: Doubt[]): Statement[] =>
  doubts.map((doubt) => insert("doubts", { job_id: jobId, ...doubt }));

/** The days each job was seen to come back, oldest first. */
export async function returnsByJob(db: Db): Promise<Map<string, string[]>> {
  const rows = await db.all<{ jobId: string; at: string }>("select job_id as jobId, at from job_returns order by at");
  const byJob = new Map<string, string[]>();
  for (const { jobId, at } of rows) byJob.set(jobId, [...(byJob.get(jobId) ?? []), at]);
  return byJob;
}

export async function doubtsByJob(db: Db): Promise<Map<string, Doubt[]>> {
  const rows = await db.all<Doubt & { jobId: string }>(
    "select job_id as jobId, kind, quote from doubts order by rowid",
  );
  const byJob = new Map<string, Doubt[]>();
  for (const { jobId, ...doubt } of rows) byJob.set(jobId, [...(byJob.get(jobId) ?? []), doubt]);
  return byJob;
}

/** Works out again why each open job doesn't add up. A posting grows old without changing. */
export async function noteDoubts({ db, now }: Pick<Native, "db" | "now">): Promise<void> {
  const open = await db.all<Doubted>(
    `select j.id, j.company, j.posting, j.first_posted_at as firstPostedAt
    from jobs j left join applications a on a.job_id = j.id where j.closed_at is null and a.sent_at is null`,
  );
  const [returns, before] = [await returnsByJob(db), await doubtsByJob(db)];
  const changed = open.flatMap((job) => {
    const doubts = doubtsOf({ ...job, returns: returns.get(job.id) ?? [] }, now());
    if (JSON.stringify(doubts) === JSON.stringify(before.get(job.id) ?? [])) return [];
    return [{ sql: "delete from doubts where job_id = ?", params: [job.id] }, ...doubtRows(job.id, doubts)];
  });
  if (changed.length > 0) await db.batch(changed);
}
