import { z } from "zod";
import { factsToDraftFrom, knownSkills } from "@/data/answers";
import { letterFor, letterJob, saveLetterDraft } from "@/data/letters";
import { letterAround, letterOpening, wornOutPhrase } from "@/domain/letter";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";
import { whatIsWrong } from "./draft-answer";

const MOST_WORDS = 170;

const SYSTEM =
  "You draft the middle of one person's cover letter for one job posting, in their voice, for them to read and " +
  `change. Write two or three short paragraphs, at most ${MOST_WORDS} words together. Write the way a person talks: ` +
  "plain words, short sentences, no praise for the company, no stock phrases and no exclamation marks. Pick the one " +
  "or two things they did that bear most on what the posting asks for, and say what they did and why it matters " +
  "here. Lean only on the facts listed: add no number, skill, tool, achievement, feeling or personal detail. " +
  "The greeting, the first sentence and the sign-off are already written, so leave them out and don't name the job " +
  "or the company again. Answer with each paragraph's text and the ids of the facts it leans on.";

const answer = z.object({
  paragraphs: z
    .array(z.object({ text: z.string().trim().min(1), facts: z.array(z.string()) }))
    .min(1)
    .max(4),
});

type Paragraphs = z.infer<typeof answer>["paragraphs"];
type Facts = Awaited<ReturnType<typeof factsToDraftFrom>>;

interface Asked {
  /** The person agreed that words they wrote are replaced. */
  mineToo?: boolean;
  /** False once the person has started typing, and then the draft is dropped. */
  stillWanted?: () => boolean;
}

/** Has Claude draft a job's cover letter from the person's facts, and saves it as a draft. */
export async function draftLetter(
  native: Native,
  jobId: string,
  { mineToo = false, stillWanted = () => true }: Asked = {},
): Promise<void> {
  const { db } = native;
  const job = await letterJob(db, jobId);
  if (!job) throw new Error("Make the résumé first.");
  if (job.state !== "ready") throw new Error("You already approved this application.");
  const before = await letterFor(db, jobId);
  if (before && !before.drafted && !mineToo) throw new Error("You wrote this letter yourself, so your words stay.");
  const facts = await factsToDraftFrom(db);
  if (facts.length === 0) throw new Error("Add a fact in My proof first.");

  const prompt = [
    "The posting:",
    fromAStranger(job.posting),
    "The letter's first sentence, which your first paragraph goes on from:",
    fromAStranger(letterOpening(job)),
    "The facts:",
    JSON.stringify(facts),
  ].join("\n");
  const paragraphs = await paragraphsFromFacts(native, prompt, facts, await knownSkills(db));
  if (!stillWanted()) throw new Error("You started writing while it was being drafted, so your words stay.");
  await saveLetterDraft(db, jobId, {
    text: letterAround(
      job,
      job.name,
      paragraphs.map((p) => oneLine(p.text)),
    ),
    factIds: [...new Set(paragraphs.flatMap((p) => p.facts))],
    from: facts,
    before,
  });
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Asks, and asks once more when a paragraph says more than the facts it names. */
async function paragraphsFromFacts(native: Native, prompt: string, facts: Facts, known: string[]): Promise<Paragraphs> {
  const draftWith = (words: string) =>
    ask(native, { purpose: "Draft a cover letter", model: "sonnet", system: SYSTEM, prompt: words, answer });

  const first = await draftWith(prompt);
  const wrong = whatIsWrongWithLetter(first.paragraphs, facts, known);
  if (!wrong) return first.paragraphs;
  const second = await draftWith(`${prompt}\nYour last answer was refused because it ${wrong}. Write it again.`);
  if (whatIsWrongWithLetter(second.paragraphs, facts, known))
    throw new Error("Claude couldn’t draft this from your facts, so write the letter yourself.");
  return second.paragraphs;
}

/** Each paragraph answers for its own facts, so a number can't borrow from another one's. */
export function whatIsWrongWithLetter(paragraphs: Paragraphs, facts: Facts, known: string[]): string | null {
  for (const { text, facts: named } of paragraphs) {
    const wrong = whatIsWrong({ answer: text, facts: named }, facts, known);
    if (wrong) return `has a paragraph that ${wrong}`;
  }
  const all = paragraphs.map((p) => p.text).join("\n");
  const worn = wornOutPhrase(all);
  if (worn) return `uses the worn-out phrase "${worn}"`;
  if (all.includes("!")) return "has an exclamation mark";
  if (/^(?:dear|hello|hi)\b|\b(?:regards|sincerely),?$/im.test(all)) return "has its own greeting or sign-off";
  return all.split(/\s+/).length > MOST_WORDS ? `ran over ${MOST_WORDS} words` : null;
}
