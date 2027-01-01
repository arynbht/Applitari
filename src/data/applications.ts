import { wordsOn, type Resume } from "@/domain/resume";
import type { BoardKind, Native } from "@/native/native";
import { update, type Db, type Param, type Statement } from "./db";
import { letterToSend } from "./letters";
import { resumeFor } from "./resumes";
import { checkCanGo } from "./settings";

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

/** What a page shows of an application before the yes. */
export interface Seen {
  /** The cover letter that goes along, or null for none. */
  letter: string | null;
  answers: Answer[];
  resume: Resume | null;
}

/** The first part of a job's application that isn't as it was seen, or null. */
function notAsSeen(jobId: string, { letter, answers, resume }: Seen): { sql: string; params: Param[] } {
  const lines = resume?.places.flatMap((place) => place.lines) ?? [];
  const differ = (kept: string, seen: string) => {
    const shown = `select value ->> 0, value ->> 1 from json_each(seen.${seen})`;
    return `exists (${kept} except ${shown}) or exists (${shown} except ${kept})`;
  };
  return {
    sql: `(with seen (job_id, letter, answers, lines) as (select ?, ?, ?, ?)
      select case
        when (select l.text from letters l where l.job_id = seen.job_id and l.left_out is null) is not seen.letter
          then 'letter'
        when ${differ("select key, answer from application_answers n where n.job_id = seen.job_id", "answers")}
          then 'answers'
        when ${differ(
          `select l.fact_id, l.text from resume_lines l
          join applications a on a.resume_id = l.resume_id where a.job_id = seen.job_id`,
          "lines",
        )}
          then 'resume'
      end from seen)`,
    params: [
      jobId,
      letter,
      JSON.stringify(answers.map((a) => [a.key, a.answer])),
      JSON.stringify(lines.map((line) => [line.factId, line.text])),
    ],
  };
}

const CHANGED: Record<keyof Seen, string> = {
  letter: "The cover letter changed since this page showed it. Read it, then approve.",
  answers: "The answers changed since this page showed them. Read them, then approve.",
  resume: "The résumé changed since this page showed it. Read it, then approve.",
};

/** A form can't be filled in with a file that can't be made, so that comes out before the yes. */
async function checkFilesCanBeMade(db: Db, jobId: string): Promise<void> {
  const resume = await resumeFor(db, jobId);
  if (resume) await checkCanGo(db, wordsOn(resume), "résumé");
  await checkCanGo(db, (await letterToSend(db, jobId)) ?? "", "cover letter");
}

/**
 * The person's yes to exactly what is there now. Only a button they press calls this. It is refused when
 * anything is other than they have `seen`, in the same step that saves it: a rule may be drafting meanwhile.
 */
export async function approve({ db, now }: Native, jobId: string, seen?: Seen): Promise<void> {
  const [empty] = await db.all(
    `select 1 from applications a where a.job_id = ? and a.state = 'ready'
      and not exists (select 1 from resume_lines l where l.resume_id = a.resume_id)`,
    [jobId],
  );
  if (empty) throw new Error("Every line is left out of this résumé. Put a line back, or start again from your facts.");
  await checkFilesCanBeMade(db, jobId);
  const changed = seen ? notAsSeen(jobId, seen) : { sql: "null", params: [] };
  await db.batch([
    {
      sql: `update applications set state = 'approved', approved_at = ?
        where job_id = ? and state = 'ready' and ${changed.sql} is null`,
      params: [now().toISOString(), jobId, ...changed.params],
    },
  ]);
  const [waiting] = await db.all<{ part: keyof Seen | null }>(
    `select ${changed.sql} as part from applications where job_id = ? and state = 'ready'`,
    [...changed.params, jobId],
  );
  if (waiting?.part) throw new Error(CHANGED[waiting.part]);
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
