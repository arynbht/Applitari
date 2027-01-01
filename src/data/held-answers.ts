import { isPrivate, isUnsure, PRIVATE_QUESTION, questionKey, UNSURE_QUESTION } from "@/domain/questions";
import type { Db, Statement } from "./db";

/** With a question's key after it, a setting kept once the person says that question asks nothing private. */
const SAID = "asks_nothing_private:";

/** Why an answer that is kept goes nowhere: it is private, or nobody has said that it isn't. */
export type HeldWhy = "private" | "unsure";

type WhyHeld = (question: string, company?: string) => HeldWhy | null;

/**
 * Tells which kept answers are held back. An older version saved some without asking, and nothing
 * marks those, so only what was said since counts.
 */
export async function whyHeld(db: Db): Promise<WhyHeld> {
  const rows = await db.all<{ key: string }>(
    "select substr(key, length(?) + 1) as key from settings where instr(key, ?) = 1",
    [SAID, SAID],
  );
  const said = new Set(rows.map((row) => row.key));
  return (question, company) => {
    if (isPrivate(question)) return "private";
    return isUnsure(question, company) && !said.has(questionKey(question)) ? "unsure" : null;
  };
}

/** The same for a saved answer, which one employer's form can use when the question names that employer. */
export async function whyHeldEverywhere(db: Db): Promise<WhyHeld> {
  const held = await whyHeld(db);
  const jobs = await db.all<{ company: string }>("select distinct company from jobs");
  return (question) => {
    const why = held(question);
    return why === "unsure" && jobs.some(({ company }) => held(question, company) === null) ? null : why;
  };
}

/** Refuses a private question, and one that may be until the person is `sure`. Gives what to keep of that. */
export async function checkAsked(
  db: Db,
  question: string,
  { sure, company }: { sure: boolean; company?: string },
): Promise<Statement[]> {
  const why = (await whyHeld(db))(question, company);
  if (why === "private") throw new Error(PRIVATE_QUESTION);
  if (why === null) return [];
  if (!sure) throw new Error(UNSURE_QUESTION);
  return [
    {
      sql: "insert into settings (key, value) values (?, 'true') on conflict (key) do nothing",
      params: [SAID + questionKey(question)],
    },
  ];
}

/** Forgets what was said of a question once no answer to it is left. */
export const forgetSaid = (key: string): Statement => ({
  sql: `delete from settings where key = ?
    and not exists (select 1 from saved_answers where key = ?)
    and not exists (select 1 from application_answers where key = ?)`,
  params: [SAID + key, key, key],
});
