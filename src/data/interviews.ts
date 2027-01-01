import type { Interview, InterviewTime } from "@/domain/applied";
import { dayOf } from "@/domain/days";
import { plainToAsk, type Backing, type Notes } from "@/domain/interview";
import { isPrivate } from "@/domain/questions";
import type { Standing } from "@/domain/standing";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db, type Statement } from "./db";
import { allPlaces } from "./facts";
import { webAddress } from "./jobs";
import { recordReply } from "./sent";

const NEVER_KEPT = "One of those is about you, not the work, such as age, health or family. Those are never kept.";

export interface ExpectedQuestion {
  askId: string;
  ask: string;
  quote: string;
  skill: string;
  standing: Standing;
  factId: string | null;
  /** Claude's wording, or null for the plain one. */
  question: string | null;
  notes: Notes;
  /** The facts the notes lean on. */
  noteFacts: string[];
  plan: string;
  /** The day they last said it aloud. */
  saidOn: string | null;
}

type Raw = Omit<ExpectedQuestion, "notes" | "noteFacts" | "saidOn"> & {
  notes: string;
  factIds: string;
  saidAt: string | null;
};

/** One question for each ask of the posting, in its order, with what was prepared for it. */
export async function expectedQuestions(db: Db, jobId: string): Promise<ExpectedQuestion[]> {
  const rows = await db.all<Raw>(
    `select k.id as askId, k.text as ask, k.quote, k.skill, s.standing, s.fact_id as factId,
      iif(q.written_by = 'app', null, q.question) as question,
      coalesce(q.notes, '{}') as notes, coalesce(q.fact_ids, '[]') as factIds, coalesce(q.plan, '') as plan,
      q.said_at as saidAt
    from asks k join ask_standing s on s.ask_id = k.id left join interview_questions q on q.ask_id = k.id
    where k.job_id = ? order by k.position`,
    [jobId],
  );
  // A posting can ask for something private, such as a veteran's status. That is never prepared for.
  const about = rows.filter((row) => !isPrivateToAsk(row.ask));
  return about.map(({ notes, factIds, saidAt, ...row }) => {
    const noteFacts = JSON.parse(factIds) as string[];
    // Notes about one fact say nothing about another that answers the ask now.
    const fits = row.factId === null || noteFacts[0] === row.factId;
    return {
      ...row,
      notes: fits ? (JSON.parse(notes) as Notes) : {},
      noteFacts: fits ? noteFacts : [],
      saidOn: saidAt && dayOf(saidAt),
    };
  });
}

interface KeptQuestion {
  id: string;
  question: string;
}

export interface AskedQuestion extends KeptQuestion {
  jobId: string;
  company: string;
  plan: string;
  saidOn: string | null;
  /** The day of the interview it was asked in. */
  on: string | null;
}

/**
 * What was really asked in any interview, the latest first. A plan made for an ask that a new reading
 * of the posting left out is kept here too.
 */
async function reallyAsked(db: Db): Promise<AskedQuestion[]> {
  const rows = await db.all<Omit<AskedQuestion, "saidOn"> & { saidAt: string | null }>(
    `select q.id, q.question, q.job_id as jobId, j.company, q.plan, q.said_at as saidAt, i.day as "on"
    from interview_questions q join jobs j on j.id = q.job_id left join interviews i on i.id = q.interview_id
    where q.kind = 'asked' or (q.kind = 'expected' and q.ask_id is null and q.plan <> '')
    order by coalesce(i.day, substr(q.created_at, 1, 10)) desc, q.rowid`,
  );
  return rows.map(({ saidAt, ...row }) => ({ ...row, saidOn: saidAt && dayOf(saidAt) }));
}

/** Every fact the person can lean on, with the place it is from. */
export async function backings(db: Db): Promise<Map<string, Backing & { id: string; skills: string[] }>> {
  const places = await allPlaces(db);
  return new Map(
    places.flatMap((p) => p.facts.map((f) => [f.id, { ...f, place: p.role ? `At ${p.name}` : p.name }] as const)),
  );
}

export async function preparation(db: Db, jobId: string) {
  const [job] = await db.all<{
    company: string;
    title: string;
    url: string;
    closed: number;
    posting: number;
    outside: number;
    sentAt: string;
    contact: string;
  }>(
    `select j.company, j.title, j.url, j.closed_at is not null as closed, j.posting <> '' as posting, a.outside,
      a.contact, a.sent_at as sentAt
    from applications a join jobs j on j.id = a.job_id where j.id = ? and a.sent_at is not null`,
    [jobId],
  );
  if (!job) return null;
  const [questions, toAsk, asked, facts, interviews] = await Promise.all([
    expectedQuestions(db, jobId),
    db.all<KeptQuestion>(
      "select id, question from interview_questions where job_id = ? and kind = 'to_ask' order by rowid",
      [jobId],
    ),
    reallyAsked(db),
    backings(db),
    db.all<Required<Interview> & { thanked: string | null }>(
      `select id, day, at, minutes, how, with_whom as withWhom, place, link, thanked from interviews
      where job_id = ? order by day, coalesce(at, '99'), rowid`,
      [jobId],
    ),
  ]);
  return { ...job, jobId, sentOn: dayOf(job.sentAt), questions, toAsk, asked, facts, interviews };
}

export type Preparation = NonNullable<Awaited<ReturnType<typeof preparation>>>;

/** An interview's row. What wasn't given is left as it is. */
function checkedTime({ day, at, minutes, how, withWhom, place, link }: InterviewTime) {
  if (!day) throw new Error("Choose the day.");
  if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 5 && minutes <= 600))
    throw new Error("Say how many minutes it is, from 5 to 600.");
  if ((withWhom ?? "").trim().length > 200) throw new Error("Keep who it is with to 200 letters.");
  if ((place ?? "").trim().length > 300) throw new Error("Keep the place to 300 letters.");
  return {
    day,
    at: at || null,
    minutes,
    how,
    with_whom: withWhom?.trim(),
    place: place?.trim(),
    link: link === undefined ? undefined : webAddress(link),
  };
}

/** Questions to ask them, for a job that has none yet. */
async function firstToAsk({ db, now }: Native, jobId: string): Promise<Statement[]> {
  const [there] = await db.all("select 1 from interview_questions where job_id = ? and kind = 'to_ask'", [jobId]);
  if (there) return [];
  const asks = await expectedQuestions(db, jobId);
  return plainToAsk(asks.map((a) => ({ text: a.ask, standing: a.standing }))).map((question) =>
    insert("interview_questions", {
      id: newId(),
      job_id: jobId,
      kind: "to_ask",
      question,
      written_by: "app",
      created_at: now().toISOString(),
    }),
  );
}

/** Adds an interview. They want to talk, so unless there was an offer or a no, that is where it stands. */
export async function addInterview(
  native: Native,
  jobId: string,
  time: InterviewTime,
  heardOn?: string,
): Promise<void> {
  const { db, now } = native;
  const checked = checkedTime(time);
  const [job] = await db.all<{ state: string }>("select state from applications where job_id = ?", [jobId]);
  const rows = [
    insert("interviews", { id: newId(), job_id: jobId, ...checked, created_at: now().toISOString() }),
    ...(await firstToAsk(native, jobId)),
  ];
  const news = job?.state === "sent" || job?.state === "heard";
  await (news ? recordReply(native, jobId, "interview", heardOn, rows) : db.batch(rows));
}

export function changeInterview({ db }: Native, id: string, time: InterviewTime): Promise<void> {
  const row = checkedTime(time);
  return db.batch([
    // One moved to another day hasn't happened yet, so how it went is open again.
    {
      sql: "update interviews set went = null, thanked = null where id = ? and (day <> ? or at is not ?)",
      params: [id, row.day, row.at],
    },
    update("interviews", row, { id }),
  ]);
}

/** For one that was called off. What was written down for the job stays. */
export function removeInterview({ db }: Native, id: string): Promise<void> {
  return db.batch([{ sql: "delete from interviews where id = ?", params: [id] }]);
}

/** Which question something is kept for: one of a posting's asks, or one they really asked. */
export type QuestionRef = { askId: string; question: string } | { id: string };

/** Keeps something for a question. One from a posting has no row until there is something to keep. */
async function keepFor(native: Native, ref: QuestionRef, kept: { plan?: string; said_at?: string }): Promise<void> {
  if ("id" in ref) return native.db.batch([update("interview_questions", kept, { id: ref.id })]);
  if (isPrivateToAsk(ref.question)) throw new Error(NEVER_KEPT);
  const row = {
    sql: `insert into interview_questions (id, job_id, kind, ask_id, question, written_by, created_at)
      select ?, job_id, 'expected', id, ?, 'app', ? from asks where id = ?
      on conflict (ask_id) where ask_id is not null do nothing`,
    params: [newId(), ref.question, native.now().toISOString(), ref.askId],
  };
  await native.db.batch([row, update("interview_questions", kept, { ask_id: ref.askId })]);
}

export const savePlan = (native: Native, ref: QuestionRef, plan: string): Promise<void> =>
  keepFor(native, ref, { plan: plan.trim() });

export const saidIt = (native: Native, ref: QuestionRef): Promise<void> =>
  keepFor(native, ref, { said_at: native.now().toISOString() });

/** Work with blind users is a skill, and asking about it is not asking whether someone is blind. */
const ABOUT_USERS =
  /\b(?:blind|deaf|disabled|impaired|elderly)(?: (?:and|or) \w+)? (?:users?|people|customers?|riders?|readers?|patients?)\b/gi;

/** Whether a question is one that is never kept, such as age or family. */
export const isPrivateToAsk = (question: string): boolean => isPrivate(question.replace(ABOUT_USERS, "users"));

function checkedQuestions(typed: string): string[] {
  const questions = typed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (questions.length === 0) throw new Error("Write at least one question.");
  if (questions.some((q) => q.length > 300)) throw new Error("Keep each question to 300 characters, one on each line.");
  return questions;
}

function keepQuestions({ db, now }: Native, rows: Record<string, string>[]): Promise<void> {
  const at = now().toISOString();
  return db.batch(
    rows.map((row) => insert("interview_questions", { ...row, id: newId(), written_by: "you", created_at: at })),
  );
}

export async function addToAsk(native: Native, jobId: string, typed: string): Promise<void> {
  await keepQuestions(
    native,
    checkedQuestions(typed).map((question) => ({ job_id: jobId, kind: "to_ask", question })),
  );
}

/** Writes down what an interview really asked, one question on each line. */
export async function addAsked(native: Native, jobId: string, interviewId: string, typed: string): Promise<void> {
  const questions = checkedQuestions(typed);
  if (questions.some(isPrivateToAsk)) throw new Error(NEVER_KEPT);
  await keepQuestions(
    native,
    questions.map((question) => ({ job_id: jobId, interview_id: interviewId, kind: "asked", question })),
  );
}

export function removeQuestion({ db }: Native, id: string): Promise<void> {
  return db.batch([{ sql: "delete from interview_questions where id = ?", params: [id] }]);
}

/** Claude's wording, once it was checked. */
export interface Worded {
  askId: string;
  question: string;
  notes: Notes;
  factIds: string[];
}

/** Saves checked wording. Questions the app made to ask them give way to Claude's; the person's stay. */
export async function saveWording({ db, now }: Native, jobId: string, worded: Worded[], toAsk: string[]) {
  const at = now().toISOString();
  await db.batch([
    ...worded.map(({ askId, question, notes, factIds }) => ({
      sql: `insert into interview_questions
          (id, job_id, kind, ask_id, question, written_by, notes, fact_ids, created_at)
        values (?, ?, 'expected', ?, ?, 'claude', ?, ?, ?)
        on conflict (ask_id) where ask_id is not null do update set question = excluded.question,
          written_by = 'claude', notes = excluded.notes, fact_ids = excluded.fact_ids`,
      params: [newId(), jobId, askId, question, JSON.stringify(notes), JSON.stringify(factIds), at],
    })),
    ...(toAsk.length > 0
      ? [
          {
            sql: "delete from interview_questions where job_id = ? and kind = 'to_ask' and written_by <> 'you'",
            params: [jobId],
          },
        ]
      : []),
    ...toAsk.map((question) =>
      insert("interview_questions", {
        id: newId(),
        job_id: jobId,
        kind: "to_ask",
        question,
        written_by: "claude",
        created_at: at,
      }),
    ),
  ]);
}
