import type { Native } from "@/native/native";
import { update, type Db } from "./db";

const QUIET_DAYS = 10;
/** Fewer than this is too few to compare. */
const ENOUGH_SENT = 5;
const STRONG_ASKS = 3;
const FOLLOWED_UP = "followed_up";
const WENT_OUT = "a.state in ('sent', 'interview', 'offer', 'rejected')";

export type Reply = "interview" | "offer" | "rejected";

export interface SentJob {
  jobId: string;
  company: string;
  title: string;
  state: "sent" | Reply;
  days: number;
  followedUp: boolean;
  /** Still no reply after ten days, and no follow-up noted. */
  quiet: boolean;
}

/** Applications that went out, the latest first. */
export async function sentJobs(db: Db, now: Date): Promise<SentJob[]> {
  const rows = await db.all<Pick<SentJob, "jobId" | "company" | "title" | "state"> & { at: string; noted: number }>(
    `select j.id as jobId, j.company, j.title, a.state, a.sent_at as at,
      exists (select 1 from application_events e where e.job_id = j.id and e.what = ?) as noted
    from applications a join jobs j on j.id = a.job_id
    where ${WENT_OUT} order by a.sent_at desc, j.id`,
    [FOLLOWED_UP],
  );
  return rows.map(({ at, noted, ...job }) => {
    const days = Math.floor((now.getTime() - Date.parse(at)) / 86_400_000);
    const followedUp = noted === 1;
    return { ...job, days, followedUp, quiet: job.state === "sent" && days >= QUIET_DAYS && !followedUp };
  });
}

export function recordReply({ db }: Native, jobId: string, reply: Reply): Promise<void> {
  return db.batch([update("applications", { state: reply }, { job_id: jobId })]);
}

export function noteFollowUp({ db, now }: Native, jobId: string): Promise<void> {
  return db.batch([
    {
      sql: `insert into application_events (job_id, at, what)
        select job_id, ?, ? from applications where job_id = ? and state = 'sent'`,
      params: [now().toISOString(), FOLLOWED_UP, jobId],
    },
  ]);
}

interface Replies {
  sent: number;
  replied: number;
}

export interface WhatWorks {
  all: Replies;
  /** Jobs with at least three asks proven. */
  strong: Replies;
  rest: Replies;
}

/** How many got a reply, or nothing while too few were sent. A rejection is a reply. */
export async function whatWorks(db: Db): Promise<WhatWorks | null> {
  const jobs = await db.all<{ replied: number; strong: number }>(
    `select a.state <> 'sent' as replied,
      (select count(*) from ask_standing s where s.job_id = a.job_id and s.standing = 'proven') >= ? as strong
    from applications a where ${WENT_OUT}`,
    [STRONG_ASKS],
  );
  if (jobs.length < ENOUGH_SENT) return null;
  const tallied = (some: typeof jobs): Replies => ({
    sent: some.length,
    replied: some.filter((job) => job.replied).length,
  });
  return {
    all: tallied(jobs),
    strong: tallied(jobs.filter((job) => job.strong)),
    rest: tallied(jobs.filter((job) => !job.strong)),
  };
}
