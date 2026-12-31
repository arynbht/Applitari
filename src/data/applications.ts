import type { Native } from "@/native/native";
import { update } from "./db";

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

/** The person's yes to exactly what is there now. Only a button they press calls this. */
export function approve({ db, now }: Native, jobId: string): Promise<void> {
  return db.batch([
    update("applications", { state: "approved", approved_at: now().toISOString() }, { job_id: jobId, state: "ready" }),
  ]);
}

export function takeBack({ db }: Native, jobId: string): Promise<void> {
  return db.batch([update("applications", { state: "ready", approved_at: null }, { job_id: jobId })]);
}

/** The person says it went out, or the extension saw them press the form's own button. */
export function markSent({ db, now }: Native, jobId: string): Promise<void> {
  return db.batch([update("applications", { state: "sent", sent_at: now().toISOString() }, { job_id: jobId })]);
}

/** Skipping takes back a yes that hasn't gone out, so nothing fills in the form of a skipped job. */
export function skip({ db, now }: Native, jobId: string): Promise<void> {
  return db.batch([
    update("jobs", { skipped_at: now().toISOString() }, { id: jobId }),
    {
      sql: `update applications set state = 'ready', approved_at = null
        where job_id = ? and state in ('approved', 'filled')`,
      params: [jobId],
    },
  ]);
}
