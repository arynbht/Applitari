import type { BoardKind, Native } from "@/native/native";
import { update, type Db, type Statement } from "./db";
import { resumeFor } from "./resumes";

export interface Answer {
  key: string;
  question: string;
  answer: string;
  drafted: number;
}

export function answersFor({ db }: Native, jobId: string): Promise<Answer[]> {
  return db.all<Answer>(
    "select key, question, answer, drafted from application_answers where job_id = ? order by drafted, key",
    [jobId],
  );
}

export interface OpenApplication {
  jobId: string;
  state: "ready" | "approved" | "filled";
  company: string;
  title: string;
  url: string;
  /** The job's id on the followed board it was found on. The board's fields are null without one. */
  sourceId: string | null;
  boardKind: BoardKind | null;
  boardToken: string | null;
}

/** Applications that haven't gone out, for jobs that aren't skipped. Those with a yes come first. */
export function openApplications(db: Db): Promise<OpenApplication[]> {
  return db.all<OpenApplication>(
    `select j.id as jobId, a.state, j.company, j.title, j.url, j.source_id as sourceId,
      b.kind as boardKind, b.token as boardToken
    from applications a
    join jobs j on j.id = a.job_id
    left join boards b on b.id = j.board_id
    where a.state in ('ready', 'approved', 'filled') and j.skipped_at is null
    order by a.state = 'ready', a.approved_at desc, j.id`,
  );
}

/** The person's yes to exactly what is there now. Only a button they press calls this. */
export async function approve({ db, now }: Native, jobId: string): Promise<void> {
  const [empty] = await db.all(
    `select 1 from applications a where a.job_id = ? and a.state = 'ready'
      and not exists (select 1 from resume_lines l where l.resume_id = a.resume_id)`,
    [jobId],
  );
  if (empty) throw new Error("Every line is left out of this résumé. Put a line back, or start again from your facts.");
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

/** Skipping takes back a yes that hasn't gone out, so nothing fills in the form of a skipped job. */
export const skipped = (jobId: string, at: Date): Statement[] => [
  update("jobs", { skipped_at: at.toISOString() }, { id: jobId }),
  {
    sql: `update applications set state = 'ready', approved_at = null
      where job_id = ? and state in ('approved', 'filled')`,
    params: [jobId],
  },
];

export const skip = ({ db, now }: Native, jobId: string): Promise<void> => db.batch(skipped(jobId, now()));
