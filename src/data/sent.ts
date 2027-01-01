import { QUIET_DAYS, type Interview, type SentState } from "@/domain/applied";
import { dayOf, daysBetween, longDay, middleOf } from "@/domain/days";
import type { Native } from "@/native/native";
import { update, type Db, type Statement } from "./db";

/** Fewer than this is too few to compare. */
const ENOUGH_SENT = 5;
const STRONG_ASKS = 3;
const FOLLOWED_UP = "followed_up";
const WENT_OUT = "a.state in ('sent', 'heard', 'interview', 'offer', 'rejected')";

export type Reply = Exclude<SentState, "sent">;

interface SentRow {
  jobId: string;
  company: string;
  title: string;
  place: string;
  payMin: number | null;
  payMax: number | null;
  payCurrency: string;
  /** Pay in the posting's own terms, when it isn't for a year. */
  paySaid: string;
  url: string;
  state: SentState;
  /** 1 when the person sent it themselves, outside the app. */
  outside: number;
  /** 1 when the posting was taken down. */
  closed: number;
  /** The person's own words for what's next, or empty. */
  nextWritten: string;
  signInUrl: string;
  signInAs: string;
  statusUrl: string;
  contact: string;
  notes: string;
  /** How many asks were read from the posting, and how many of them are proven now. */
  asks: number;
  proven: number;
}

export interface SentJob extends SentRow {
  sentOn: string;
  /** The day of their first answer, and of the latest. */
  answeredOn: string | null;
  heardOn: string | null;
  letGoOn: string | null;
  followedUpOn: string | null;
  days: number;
  /** Days until their first answer, or until today without one. */
  waited: number;
  followedUp: boolean;
  /** Still no reply after ten days, and neither followed up nor let go. */
  quiet: boolean;
  /** In the order they happen. */
  interviews: Interview[];
}

interface Moments {
  sentAt: string;
  answeredAt: string | null;
  heardAt: string | null;
  letGoAt: string | null;
  followedUpAt: string | null;
}

const onDay = (moment: string | null) => (moment === null ? null : dayOf(moment));

function withDays({ sentAt, answeredAt, heardAt, letGoAt, followedUpAt, ...job }: SentRow & Moments, today: string) {
  const [sentOn, answeredOn, letGoOn, followedUpOn] = [
    dayOf(sentAt),
    onDay(answeredAt),
    onDay(letGoAt),
    onDay(followedUpAt),
  ];
  const days = daysBetween(sentOn, today);
  const followedUp = followedUpOn !== null;
  return {
    ...job,
    sentOn,
    answeredOn,
    heardOn: onDay(heardAt),
    letGoOn,
    followedUpOn,
    days,
    waited: daysBetween(sentOn, answeredOn ?? today),
    followedUp,
    quiet: job.state === "sent" && days >= QUIET_DAYS && !followedUp && letGoOn === null,
  };
}

/** Applications that went out, the latest first. */
export async function sentJobs(db: Db, now: Date): Promise<SentJob[]> {
  const rows = await db.all<SentRow & Moments>(
    `select j.id as jobId, j.company, j.title, j.place, j.pay_min as payMin, j.pay_max as payMax,
      j.pay_currency as payCurrency, j.pay_said as paySaid, j.url,
      j.closed_at is not null as closed, a.state, a.outside, a.sent_at as sentAt, a.answered_at as answeredAt,
      a.heard_at as heardAt, a.let_go_at as letGoAt, a.next_step as nextWritten, a.sign_in_url as signInUrl,
      a.sign_in_as as signInAs, a.status_url as statusUrl, a.contact, a.notes,
      (select max(e.at) from application_events e where e.job_id = j.id and e.what = ?) as followedUpAt,
      (select count(*) from asks k where k.job_id = j.id) as asks,
      (select count(*) from ask_standing s where s.job_id = j.id and s.standing = 'proven') as proven
    from applications a join jobs j on j.id = a.job_id
    where ${WENT_OUT} order by a.sent_at desc, j.id`,
    [FOLLOWED_UP],
  );
  const interviews = await db.all<Interview & { jobId: string }>(
    "select id, job_id as jobId, day, at, minutes, how from interviews order by day, coalesce(at, '99'), rowid",
  );
  return rows.map((row) => ({
    ...withDays(row, dayOf(now)),
    interviews: interviews.filter((i) => i.jobId === row.jobId).map(({ jobId: _, ...interview }) => interview),
  }));
}

export interface UnsentJob {
  jobId: string;
  company: string;
  title: string;
  url: string;
  state: "approved" | "filled";
  /** When it got that far. */
  on: string;
}

/** Approved, and maybe filled in, but not known to have gone out. */
export async function unsentJobs(db: Db): Promise<UnsentJob[]> {
  const rows = await db.all<Omit<UnsentJob, "on"> & { at: string }>(
    `select j.id as jobId, j.company, j.title, j.url, a.state, coalesce(
        (select max(e.at) from application_events e where e.job_id = j.id and e.what = a.state), a.approved_at
      ) as at
    from applications a join jobs j on j.id = a.job_id
    where a.state in ('approved', 'filled') order by at desc, j.id`,
  );
  return rows.map(({ at, ...job }) => ({ ...job, on: dayOf(at) }));
}

/** A day the person picked, as a moment. Today is now, so what they do next comes after it. */
export const momentOn = (day: string, now: Date): string => (day === dayOf(now) ? now.toISOString() : middleOf(day));

async function checkHeardOn({ db, now }: Native, jobId: string, day: string): Promise<void> {
  if (day > dayOf(now())) throw new Error("That day hasn’t come yet.");
  const [sent] = await db.all<{ at: string | null }>("select sent_at as at from applications where job_id = ?", [
    jobId,
  ]);
  if (sent?.at && day < dayOf(sent.at)) throw new Error(`You sent it on ${longDay(dayOf(sent.at))}, after that day.`);
}

/** What they said, and the day they said it. `also` is saved with it, or not at all. */
export async function recordReply(
  native: Native,
  jobId: string,
  reply: Reply,
  on?: string,
  also: Statement[] = [],
): Promise<void> {
  const day = on ?? dayOf(native.now());
  await checkHeardOn(native, jobId, day);
  const at = momentOn(day, native.now());
  await native.db.batch([
    {
      sql: `update applications set state = ?, let_go_at = null,
        answered_at = min(coalesce(answered_at, ?), ?), heard_at = max(coalesce(heard_at, ?), ?)
        where job_id = ?`,
      params: [reply, at, at, at, at, jobId],
    },
    ...also,
  ]);
}

/**
 * Puts right the day they were last heard from. When they answered only once, that is the day they
 * answered too. An application with no answer yet becomes heard back.
 */
export async function heardOn(native: Native, jobId: string, day: string): Promise<void> {
  await checkHeardOn(native, jobId, day);
  const at = momentOn(day, native.now());
  await native.db.batch([
    {
      sql: `update applications set state = iif(state = 'sent', 'heard', state), let_go_at = null,
        answered_at = iif(answered_at is heard_at, ?, min(answered_at, ?)), heard_at = ? where job_id = ?`,
      params: [at, at, at, jobId],
    },
  ]);
}

/** Takes back an answer that was written down by mistake. */
export function nothingHeard({ db }: Native, jobId: string): Promise<void> {
  return db.batch([
    {
      sql: "update applications set state = 'sent', answered_at = null, heard_at = null where job_id = ? and sent_at is not null",
      params: [jobId],
    },
  ]);
}

/** Stops waiting for an answer, or starts again. */
export function letGo({ db, now }: Native, jobId: string, go: boolean): Promise<void> {
  return db.batch([update("applications", { let_go_at: go ? now().toISOString() : null }, { job_id: jobId })]);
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
  /** The others whose posting was read. Without that, nobody knows what they asked for. */
  rest: Replies;
}

/** How many got a reply, or nothing while too few were sent. A rejection is a reply. */
export async function whatWorks(db: Db): Promise<WhatWorks | null> {
  const jobs = await db.all<{ replied: number; strong: number; read: number }>(
    `select a.state <> 'sent' as replied,
      (select count(*) from ask_standing s where s.job_id = a.job_id and s.standing = 'proven') >= ? as strong,
      exists (select 1 from asks k where k.job_id = a.job_id) as read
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
    rest: tallied(jobs.filter((job) => job.read && !job.strong)),
  };
}

export interface OnYourWord {
  ask: string;
  factId: string;
  openNumber: string | null;
  /** How many of the jobs sent asked for it. */
  jobs: number;
}

/** What the jobs sent asked for most that only the person's word stands behind, when several did. */
export async function mostOnYourWord(db: Db): Promise<OnYourWord | null> {
  const [most] = await db.all<OnYourWord>(
    `select k.text as ask, s.fact_id as factId, s.open_number as openNumber, count(distinct k.job_id) as jobs
    from ask_standing s join asks k on k.id = s.ask_id join applications a on a.job_id = k.job_id
    where s.standing = 'word' and ${WENT_OUT}
    group by k.text, s.fact_id having jobs > 1 order by jobs desc, k.text limit 1`,
  );
  return most ?? null;
}
