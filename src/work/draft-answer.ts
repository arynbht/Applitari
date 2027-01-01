import { z } from "zod";
import { answeredByYou, companyOf, draftingFor, factsToDraftFrom, knownSkills, saveDraft } from "@/data/answers";
import type { Statement } from "@/data/db";
import { checkAsked } from "@/data/held-answers";
import { addsClaims } from "@/domain/compose";
import { numbersIn } from "@/domain/numbers";
import { questionKey } from "@/domain/questions";
import type { Native } from "@/native/native";
import { ask, BadAnswer, fromAStranger } from "./ask";

const MOST_WORDS = 120;
const LONGEST_QUESTION = 1000;

const SYSTEM =
  "You draft one person's answer to a question on a job application form, in their voice, for them " +
  `to read and change. Use at most ${MOST_WORDS} words. Lean only on the facts listed: add no number, ` +
  "skill, tool, achievement or personal detail. Answer with the text and the ids of the facts it leans on.";

const answer = z.object({ answer: z.string().trim().min(1), facts: z.array(z.string()) });

type Draft = z.infer<typeof answer>;
type Facts = Awaited<ReturnType<typeof factsToDraftFrom>>;

/** Has Claude draft an answer for one job from the person's facts, and saves it as a draft. */
export async function draftAnswer(
  native: Native,
  jobId: string,
  question: string,
  { sure = false }: { sure?: boolean } = {},
): Promise<void> {
  const { asked, said } = await checkedQuestion(native, jobId, question, sure);
  const job = await draftingFor(native.db, jobId);
  if (!job) throw new Error("Make the résumé first.");
  if (job.state !== "ready") throw new Error("You already approved this application.");
  if (await answeredByYou(native.db, jobId, asked))
    throw new Error("You already answered that one in your own words. Change your answer instead.");
  const facts = await factsToDraftFrom(native.db);
  if (facts.length === 0) throw new Error("Add a fact in My proof first.");
  if (said.length > 0) await native.db.batch(said);

  const prompt = [
    "The posting:",
    fromAStranger(job.posting),
    "The question:",
    fromAStranger(asked),
    "The facts:",
    JSON.stringify(facts),
  ].join("\n");
  const draft = await draftFromFacts(native, prompt, facts, await knownSkills(native.db));
  await saveDraft(native.db, jobId, { question: asked, answer: draft.answer, factIds: draft.facts });
  if (await answeredByYou(native.db, jobId, asked))
    throw new Error("You answered that one while it was being drafted, so your words stay.");
}

/** Refused here, a question that is private, or may be, never reaches Claude. */
async function checkedQuestion(
  { db }: Native,
  jobId: string,
  question: string,
  sure: boolean,
): Promise<{ asked: string; said: Statement[] }> {
  if (!questionKey(question)) throw new Error("Write the question.");
  if (question.length > LONGEST_QUESTION) throw new Error("That is too long for one question.");
  const said = await checkAsked(db, question, { sure, company: await companyOf(db, jobId) });
  return { asked: question.trim(), said };
}

/** Asks, and asks once more when the draft says more than the facts it names. */
async function draftFromFacts(native: Native, prompt: string, facts: Facts, known: string[]): Promise<Draft> {
  const draftWith = (words: string) =>
    ask(native, { purpose: "Draft an answer", model: "sonnet", system: SYSTEM, prompt: words, answer });

  const first = await draftWith(prompt);
  const wrong = whatIsWrong(first, facts, known);
  if (!wrong) return first;
  const second = await draftWith(`${prompt}\nYour last answer was refused because it ${wrong}. Write it again.`);
  if (whatIsWrong(second, facts, known))
    throw new BadAnswer("Claude couldn’t draft this from your facts, so write the answer yourself.");
  return second;
}

export function whatIsWrong(draft: Draft, facts: Facts, known: string[]): string | null {
  const named = facts.filter((f) => draft.facts.includes(f.id));
  if (draft.facts.length === 0) return "named no fact";
  if (draft.facts.some((id) => !named.some((f) => f.id === id))) return "named a fact id that isn't in the list";
  const stated = new Set(named.flatMap((f) => numbersIn(f.fact)));
  const extra = numbersIn(draft.answer).filter((n) => !stated.has(n));
  if (extra.length > 0) return `states numbers the facts it names don't have: ${extra.join(", ")}`;
  const [words, skills] = [named.map((f) => f.fact).join("\n"), named.flatMap((f) => f.skills)];
  if (addsClaims(draft.answer, words, skills, known)) return "claims a skill the facts it names don't have";
  if (draft.answer.split(/\s+/).length > MOST_WORDS) return `ran over ${MOST_WORDS} words`;
  return null;
}
