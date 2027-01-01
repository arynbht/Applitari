import { questionKey } from "@/domain/questions";
import type { Native } from "@/native/native";
import { update, type Db } from "./db";
import { checkAsked, forgetSaid, whyHeld } from "./held-answers";

interface SavedAnswer {
  key: string;
  question: string;
  answer: string;
}

/**
 * `fact_ids` of an answer the person changed for one job. A copy of a saved answer names nothing,
 * and only copies are remade.
 */
const CHANGED_BY_YOU = JSON.stringify(["you"]);

/** Refuses a blank question or answer. */
function checkedKey(question: string, answer: string): string {
  const key = questionKey(question);
  if (!key) throw new Error("Write the question.");
  if (!answer.trim()) throw new Error("Write an answer.");
  return key;
}

export async function companyOf(db: Db, jobId: string): Promise<string | undefined> {
  const [job] = await db.all<{ company: string }>("select company from jobs where id = ?", [jobId]);
  return job?.company;
}

/**
 * Saves an answer for every form, replacing the one to the same question. Applications waiting for a
 * yes get it too, except where theirs is a draft or was changed for that job. `sure` is the person
 * saying that the question asks nothing private, and `jobId` the job whose form asked it.
 */
export async function saveAnswer(
  { db, now }: Native,
  question: string,
  answer: string,
  { sure = false, jobId }: { sure?: boolean; jobId?: string } = {},
): Promise<void> {
  const key = checkedKey(question, answer);
  const company = jobId === undefined ? undefined : await companyOf(db, jobId);
  const said = await checkAsked(db, question, { sure, company });
  const held = await whyHeld(db);
  const waiting = await db.all<{ id: string; company: string }>(
    "select j.id, j.company from applications a join jobs j on j.id = a.job_id where a.state = 'ready'",
  );
  // A question that names one employer is an unknown word on another's form.
  const fits = waiting.filter((job) => said.length > 0 || held(question, job.company) === null);
  const words = [key, question.trim(), answer.trim()];
  await db.batch([
    ...said,
    {
      sql: `insert into saved_answers (key, question, answer, updated_at) values (?, ?, ?, ?)
        on conflict (key) do update set
          question = excluded.question, answer = excluded.answer, updated_at = excluded.updated_at`,
      params: [...words, now().toISOString()],
    },
    {
      sql: `insert into application_answers (job_id, key, question, answer)
        select a.job_id, ?, ?, ? from applications a join jobs j on j.id = a.job_id
        where a.state = 'ready' and j.skipped_at is null and j.id in (select value from json_each(?))
        on conflict (job_id, key) do update set question = excluded.question, answer = excluded.answer
          where application_answers.drafted = 0 and application_answers.fact_ids = '[]'`,
      params: [...words, JSON.stringify(fits.map((job) => job.id))],
    },
  ]);
}

export function savedAnswers(db: Db): Promise<SavedAnswer[]> {
  return db.all<SavedAnswer>("select key, question, answer from saved_answers order by rowid");
}

/**
 * Forgets a saved answer. It also leaves every application that hasn't gone out, which takes back a
 * yes that covered it. A draft, or an answer changed for one job, stays there.
 */
export function forgetAnswer(db: Db, key: string): Promise<void> {
  const copies = "key = ? and drafted = 0 and fact_ids = '[]'";
  return db.batch([
    { sql: "delete from saved_answers where key = ?", params: [key] },
    {
      sql: `update applications set state = 'ready', approved_at = null
        where state in ('approved', 'filled') and job_id in (select job_id from application_answers where ${copies})`,
      params: [key],
    },
    {
      sql: `delete from application_answers
        where ${copies} and job_id in (select job_id from applications where state = 'ready')`,
      params: [key],
    },
    forgetSaid(key),
  ]);
}

/**
 * Brings the saved answers into a job's application while it is waiting for a yes. Drafts and
 * answers changed for this job stay, and a saved answer that is held back isn't brought in.
 */
export async function prepareAnswers({ db }: Native, jobId: string): Promise<void> {
  const [held, company, saved] = [await whyHeld(db), await companyOf(db, jobId), await savedAnswers(db)];
  const free = saved.filter(({ question }) => held(question, company) === null).map(({ key }) => key);
  const waiting = "exists (select 1 from applications where job_id = ? and state = 'ready')";
  return db.batch([
    {
      sql: `delete from application_answers where job_id = ? and drafted = 0 and fact_ids = '[]' and ${waiting}`,
      params: [jobId, jobId],
    },
    {
      sql: `insert into application_answers (job_id, key, question, answer)
        select ?, key, question, answer from saved_answers
        where key in (select value from json_each(?)) and ${waiting}
        on conflict (job_id, key) do nothing`,
      params: [jobId, JSON.stringify(free), jobId],
    },
  ]);
}

/** A job's answers in the order they were added, each with the words of the facts it leans on. */
export async function answersToRead(db: Db, jobId: string) {
  const answers = await db.all<{ key: string; question: string; answer: string; drafted: number; facts: string }>(
    `select a.key, a.question, a.answer, a.drafted,
      (select json_group_array(f.text) from json_each(a.fact_ids) i join facts f on f.id = i.value) as facts
    from application_answers a where a.job_id = ? order by a.rowid`,
    [jobId],
  );
  return answers.map((a) => ({ ...a, facts: JSON.parse(a.facts) as string[] }));
}

/** Answers one more question from their form, for this job only, in the person's own words. */
export async function addAnswer(
  { db }: Native,
  jobId: string,
  question: string,
  answer: string,
  { sure = false }: { sure?: boolean } = {},
): Promise<void> {
  const key = checkedKey(question, answer);
  await db.batch([
    ...(await checkAsked(db, question, { sure, company: await companyOf(db, jobId) })),
    {
      sql: `insert into application_answers (job_id, key, question, answer, fact_ids) values (?, ?, ?, ?, ?)
        on conflict (job_id, key) do update set
          question = excluded.question, answer = excluded.answer, fact_ids = excluded.fact_ids, drafted = 0`,
      params: [jobId, key, question.trim(), answer.trim(), CHANGED_BY_YOU],
    },
  ]);
}

/** Changes one answer for one job. The words are then the person's own, not a draft. */
export async function changeAnswer(
  { db }: Native,
  jobId: string,
  key: string,
  answer: string,
  { sure = false }: { sure?: boolean } = {},
): Promise<void> {
  if (!answer.trim()) throw new Error("Write an answer.");
  const [there] = await db.all<{ question: string }>(
    "select question from application_answers where job_id = ? and key = ?",
    [jobId, key],
  );
  if (!there) throw new Error("That question isn’t on this application.");
  await db.batch([
    ...(await checkAsked(db, there.question, { sure, company: await companyOf(db, jobId) })),
    update(
      "application_answers",
      { answer: answer.trim(), drafted: 0, fact_ids: CHANGED_BY_YOU },
      { job_id: jobId, key },
    ),
  ]);
}

/** What a draft may lean on. */
export async function factsToDraftFrom(db: Db) {
  const facts = await db.all<{ id: string; at: string; fact: string; skills: string }>(`
    select f.id, p.name as at, f.text as fact,
      (select json_group_array(skill) from fact_skills where fact_id = f.id) as skills
    from facts f join places p on p.id = f.place_id
    where f.retired_at is null order by f.created_at, f.rowid`);
  return facts.map((f) => ({ ...f, skills: JSON.parse(f.skills) as string[] }));
}

/** Every skill any fact or posting names, to notice one that a draft has no fact for. */
export async function knownSkills(db: Db): Promise<string[]> {
  const known = await db.all<{ skill: string }>(
    "select skill from fact_skills union select skill from asks where skill <> ''",
  );
  return known.map((k) => k.skill);
}

/** The job's posting and how far its application has got, which is null before there is one. */
export async function draftingFor(db: Db, jobId: string): Promise<{ posting: string; state: string } | null> {
  const [job] = await db.all<{ posting: string; state: string }>(
    "select j.posting, a.state from jobs j join applications a on a.job_id = j.id where j.id = ?",
    [jobId],
  );
  return job ?? null;
}

/** Whether the person wrote this job's answer to the question themselves. */
export async function answeredByYou(db: Db, jobId: string, question: string): Promise<boolean> {
  const rows = await db.all("select 1 from application_answers where job_id = ? and key = ? and drafted = 0", [
    jobId,
    questionKey(question),
  ]);
  return rows.length > 0;
}

/** Saves a draft, over an earlier draft only: an answer that isn't one stays. */
export function saveDraft(
  db: Db,
  jobId: string,
  { question, answer, factIds }: { question: string; answer: string; factIds: string[] },
): Promise<void> {
  return db.batch([
    {
      sql: `insert into application_answers (job_id, key, question, answer, fact_ids, drafted)
        values (?, ?, ?, ?, ?, 1)
        on conflict (job_id, key) do update set
          question = excluded.question, answer = excluded.answer, fact_ids = excluded.fact_ids, drafted = 1
          where application_answers.drafted = 1`,
      params: [jobId, questionKey(question), question, answer, JSON.stringify(factIds)],
    },
  ]);
}
