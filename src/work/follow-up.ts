import { z } from "zod";
import { factsToDraftFrom, knownSkills } from "@/data/answers";
import { jobById } from "@/data/jobs";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";
import { whatIsWrong } from "./draft-answer";

const MOST_WORDS = 80;

const SYSTEM =
  "You draft a short follow-up about a job application that has had no reply, in one person's voice, " +
  `for them to read and send themselves. Use at most ${MOST_WORDS} words. Lean on exactly one of the facts ` +
  "listed: add no number, date, name, skill, tool, achievement or personal detail. " +
  "Answer with the text and the id of that fact.";

const answer = z.object({ answer: z.string().trim().min(1), facts: z.array(z.string()) });

export interface FromOneFact {
  text: string;
  /** The words of the fact it leans on. */
  fact: string;
}

interface Letter {
  purpose: string;
  system: string;
  mostWords: number;
}

/** Has Claude draft a follow-up from one fact. It is neither saved nor sent. */
export async function draftFollowUp(native: Native, jobId: string): Promise<FromOneFact> {
  const job = await jobById(native.db, jobId);
  if (job?.state !== "sent") throw new Error("This application isn’t waiting for a reply.");
  return draftFromOneFact(native, jobId, { purpose: "Draft a follow-up", system: SYSTEM, mostWords: MOST_WORDS });
}

/** Asks for a few words to an employer that lean on one fact, and once more when they say more than it. */
export async function draftFromOneFact(
  native: Native,
  jobId: string,
  { purpose, system, mostWords }: Letter,
): Promise<FromOneFact> {
  const job = await jobById(native.db, jobId);
  if (!job) throw new Error("That job isn’t here any more.");
  const facts = await factsToDraftFrom(native.db);
  if (facts.length === 0) throw new Error("Add a fact in My proof first.");
  const known = await knownSkills(native.db);

  const prompt = [
    "The job:",
    fromAStranger(`${job.title} at ${job.company}\n\n${job.posting}`),
    "The facts:",
    JSON.stringify(facts),
  ].join("\n");
  const draftWith = (words: string) => ask(native, { purpose, model: "sonnet", system, prompt: words, answer });
  const wrongWith = (draft: z.infer<typeof answer>) => {
    const wrong = whatIsWrong(draft, facts, known);
    if (wrong) return wrong;
    if (draft.facts.length !== 1) return "didn't lean on exactly one fact";
    return draft.answer.split(/\s+/).length > mostWords ? `ran over ${mostWords} words` : null;
  };

  let draft = await draftWith(prompt);
  const wrong = wrongWith(draft);
  if (wrong) {
    draft = await draftWith(`${prompt}\nYour last answer was refused because it ${wrong}. Write it again.`);
    if (wrongWith(draft)) throw new Error("Claude couldn’t draft this from your facts, so write it yourself.");
  }
  return { text: draft.answer, fact: facts.find((f) => f.id === draft.facts[0])!.fact };
}
