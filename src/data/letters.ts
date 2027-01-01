import { tidyLetter, type Letter } from "@/domain/letter";
import type { Native } from "@/native/native";
import type { factsToDraftFrom } from "./answers";
import { insert, update, type Db } from "./db";
import { resumeFor } from "./resumes";
import { checkCanGo } from "./settings";

const LONGEST = 6000;

export interface SavedLetter {
  text: string;
  drafted: number;
  /** Why it doesn't go along, or nothing when it does. */
  leftOut: "you" | "fact" | null;
  /** The words of the facts it leans on, or started from. */
  facts: string[];
}

export async function letterFor(db: Db, jobId: string): Promise<SavedLetter | null> {
  const [row] = await db.all<Omit<SavedLetter, "facts"> & { facts: string }>(
    `select l.text, l.drafted, l.left_out as leftOut,
      (select json_group_array(f.text) from json_each(l.fact_ids) i join facts f on f.id = i.value) as facts
    from letters l where l.job_id = ?`,
    [jobId],
  );
  return row ? { ...row, facts: JSON.parse(row.facts) as string[] } : null;
}

/** The letter that goes along with a job's application, or went, if one does. */
export async function letterToSend(db: Db, jobId: string): Promise<string | null> {
  const letter = await letterFor(db, jobId);
  return letter?.leftOut === null ? letter.text : null;
}

/** That letter ready for a file, under the same name and details as the job's résumé. */
export async function letterAsItGoes(db: Db, jobId: string): Promise<{ company: string; letter: Letter } | null> {
  const [text, resume] = [await letterToSend(db, jobId), await resumeFor(db, jobId)];
  const [job] = await db.all<{ company: string }>("select company from jobs where id = ?", [jobId]);
  return text && resume && job ? { company: job.company, letter: { person: resume.person, text } } : null;
}

/** What a letter is drafted from and put around. Nothing before there is an application. */
export async function letterJob(db: Db, jobId: string) {
  const [job] = await db.all<{ title: string; company: string; posting: string; state: string; name: string }>(
    `select j.title, j.company, j.posting, a.state, p.name
    from jobs j join applications a on a.job_id = j.id, person p where j.id = ?`,
    [jobId],
  );
  return job ?? null;
}

/**
 * Saves the person's own words, which then go along. A letter they changed keeps the facts it
 * started from, so they hear when one of those changes. One written `afresh` started from none.
 */
export async function writeLetter(
  { db }: Native,
  jobId: string,
  typed: string,
  { afresh = false }: { afresh?: boolean } = {},
): Promise<void> {
  const text = tidyLetter(typed);
  if (!text) throw new Error("Write the letter first, or go without one.");
  if (text.length > LONGEST) throw new Error("That is too long for a letter. Keep it to one page.");
  await checkCanGo(db, text);
  const before = await letterFor(db, jobId);
  if (!before) return db.batch([insert("letters", { job_id: jobId, text })]);
  if (before.text === text) return putLetterBack(db, jobId);
  await db.batch([
    update("letters", { text, drafted: 0, left_out: null, ...(afresh && { fact_ids: "[]" }) }, { job_id: jobId }),
  ]);
}

/** Goes without a letter. Its words are kept. */
export const goWithoutLetter = (db: Db, jobId: string): Promise<void> =>
  db.batch([update("letters", { left_out: "you" }, { job_id: jobId })]);

export const putLetterBack = (db: Db, jobId: string): Promise<void> =>
  db.batch([update("letters", { left_out: null }, { job_id: jobId })]);

interface Draft {
  text: string;
  factIds: string[];
  /** The facts Claude was given, as they were then. */
  from: Awaited<ReturnType<typeof factsToDraftFrom>>;
  /** The letter as it was when the draft was asked for. */
  before: SavedLetter | null;
}

/** Saves a draft only when neither the letter nor the facts under it changed while it was written. */
export async function saveLetterDraft(db: Db, jobId: string, { text, factIds, from, before }: Draft): Promise<void> {
  const leanedOn = from.filter((f) => factIds.includes(f.id)).map(({ id, at, fact }) => ({ id, at, fact }));
  await db.batch([
    {
      sql: `insert into letters (job_id, text, fact_ids, drafted)
        select ?, ?, ?, 1 where not exists (
          select 1 from json_each(?) given where not exists (
            select 1 from facts f join places p on p.id = f.place_id
            where f.id = given.value ->> 'id' and f.text = given.value ->> 'fact' and p.name = given.value ->> 'at'
              and f.retired_at is null
          )
        )
        on conflict (job_id) do update set
          text = excluded.text, fact_ids = excluded.fact_ids, drafted = 1, left_out = null
          where letters.text = ? and letters.left_out is ?`,
      params: [
        jobId,
        text,
        JSON.stringify(factIds),
        JSON.stringify(leanedOn),
        before?.text ?? null,
        before?.leftOut ?? null,
      ],
    },
  ]);
  if ((await letterToSend(db, jobId)) !== text)
    throw new Error("Your letter or your facts changed while this was being drafted, so nothing was replaced.");
}
