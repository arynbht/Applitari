import type { BoardKind, Native } from "@/native/native";
import { update, type Db, type Statement } from "./db";
import { letterToSend } from "./letters";
import { resumeFor } from "./resumes";

export interface Answer {
  key: string;
  question: string;
  answer: string;
  drafted: number;
  /** Written or changed by the person for this job. Neither this nor drafted is a saved answer. */
  byYou: number;
}

export function answersFor({ db }: Native, jobId: string): Promise<Answer[]> {
  return db.all<Answer>(
    `select key, question, answer, drafted, drafted = 0 and fact_ids = '["you"]' as byYou
    from application_answers where job_id = ? order by drafted, key`,
    [jobId],
  );
}

export interface FormJob {
  jobId: string;
  /** Only an approved or filled one can go into a form. An unprepared one has no résumé yet. */
  state: "approved" | "filled" | "waiting" | "sent" | "unprepared" | "skipped";
  company: string;
  title: string;
  url: string;
  /** The job's id on the followed board it was found on. The board's fields are null without one. */
  sourceId: string | null;
  boardKind: BoardKind | null;
  boardToken: string | null;
  /** Whether its posting has closed. */
  closed: number;
}

/**
 * Every job a form could be for. Those with a yes come first, then those waiting for one. A closed
 * job without a yes comes after every other.
 */
export function formJobs(db: Db): Promise<FormJob[]> {
  return db.all<FormJob>(
    `select j.id as jobId, j.company, j.title, j.url, j.source_id as sourceId,
      b.kind as boardKind, b.token as boardToken, j.closed_at is not null as closed,
      case
        when a.sent_at is not null then 'sent'
        when j.skipped_at is not null then 'skipped'
        when a.job_id is null then 'unprepared'
        when a.state = 'ready' then 'waiting'
        else a.state
      end as state
    from jobs j
    left join applications a on a.job_id = j.id
    left join boards b on b.id = j.board_id
    order by
      j.closed_at is not null
        and (a.sent_at is not null or j.skipped_at is not null or coalesce(a.state, 'ready') = 'ready'),
      case
        when a.sent_at is not null then 2
        when j.skipped_at is not null then 4
        when a.job_id is null then 3
        when a.state = 'ready' then 1
        else 0
      end,
      a.approved_at desc, j.id`,
  );
}

/**
 * The person's yes to exactly what is there now. Only a button they press calls this. `seen.letter` is
 * the cover letter they were shown, or null for none: a yes never covers another one.
 */
export async function approve({ db, now }: Native, jobId: string, seen?: { letter: string | null }): Promise<void> {
  const [empty] = await db.all(
    `select 1 from applications a where a.job_id = ? and a.state = 'ready'
      and not exists (select 1 from resume_lines l where l.resume_id = a.resume_id)`,
    [jobId],
  );
  if (empty) throw new Error("Every line is left out of this résumé. Put a line back, or start again from your facts.");
  if (seen && (await letterToSend(db, jobId)) !== seen.letter)
    throw new Error("The cover letter changed since this page showed it. Read it, then approve.");
  await db.batch([
    update("applications", { state: "approved", approved_at: now().toISOString() }, { job_id: jobId, state: "ready" }),
  ]);
}

export function takeBack({ db }: Native, jobId: string): Promise<void> {
  return db.batch([update("applications", { state: "ready", approved_at: null }, { job_id: jobId })]);
}

/** The extension put the approved words into the form. Does nothing without a yes. */
export function markFilled({ db }: Native, jobId: string): Promise<void> {
  return db.batch([
    {
      sql: "update applications set state = 'filled' where job_id = ? and state in ('approved', 'filled')",
      params: [jobId],
    },
  ]);
}

/** The person says it went out, or the extension saw them press the form's own button. */
export async function markSent({ db, now }: Native, jobId: string): Promise<void> {
  const resume = await resumeFor(db, jobId);
  await db.batch([
    update("applications", { state: "sent", sent_at: now().toISOString() }, { job_id: jobId }),
    ...(resume ? [update("resumes", { sent: JSON.stringify(resume) }, { job_id: jobId })] : []),
  ]);
}

/** Who skipped a job. Nothing stands for the person themselves. */
interface SkippedBy {
  by: "never_show" | "rule" | null;
  why: string;
}

const YOU: SkippedBy = { by: null, why: "" };

/** Skipping takes back a yes that hasn't gone out, so nothing fills in the form of a skipped job. */
export const skipped = (jobId: string, at: Date, { by, why }: SkippedBy = YOU): Statement[] => [
  update("jobs", { skipped_at: at.toISOString(), skipped_by: by, skipped_why: why }, { id: jobId }),
  {
    sql: `update applications set state = 'ready', approved_at = null
      where job_id = ? and state in ('approved', 'filled')`,
    params: [jobId],
  },
];

export const skip = ({ db, now }: Native, jobId: string): Promise<void> => db.batch(skipped(jobId, now()));
