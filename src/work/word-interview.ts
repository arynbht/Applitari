import { z } from "zod";
import { factsToDraftFrom, knownSkills } from "@/data/answers";
import { expectedQuestions, isPrivateToAsk, saveWording, type ExpectedQuestion, type Worded } from "@/data/interviews";
import { addsClaims } from "@/domain/compose";
import type { Notes } from "@/domain/interview";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";

const MOST_WORDS = 45;
const MOST_TO_ASK = 4;

const SYSTEM =
  "You help one person get ready for a job interview. For each thing the posting asks for, word one question " +
  "an interviewer could ask about it, and short notes for the person to talk from, addressed to them as “you”. " +
  "When the ask names a fact, lean on that fact only: `start` says what they did, `then` what it had to do, and " +
  "`missing` one thing an interviewer may ask that the fact doesn't say. When it names none, they can't do it " +
  "yet: choose the one listed fact that is nearest, let `start` say only what they did there, and never say or " +
  "suggest they have done what is asked. Add no number, skill, tool, achievement or personal detail. Leave " +
  `\`then\` or \`missing\` empty when there is nothing true to put there. At most ${MOST_WORDS} words in each. ` +
  "In `toAsk`, give three questions for the person to ask the employer about this work.";

const words = z.string().trim();
const answer = z.object({
  questions: z.array(
    z.object({ ask: z.string(), question: words, fact: z.string(), start: words, then: words, missing: words }),
  ),
  toAsk: z.array(words),
});

type Wording = z.infer<typeof answer>["questions"][number];
type Facts = Awaited<ReturnType<typeof factsToDraftFrom>>;

/** A link or an address could only have come from the posting, and nobody should follow it from here. */
const LEADS_AWAY = /https?:|www\.|\S@\S|\b[a-z\d-]+\.(?:com|net|org|io|example)\b/i;

const fitsIn = (text: string, most: number) => text.length > 0 && text.length <= most && !LEADS_AWAY.test(text);

/** A question to or from them states nothing the posting doesn't. */
function isFairQuestion(text: string, posting: string, skills: string[], known: string[]): boolean {
  return fitsIn(text, 200) && text.length > 10 && !isPrivateToAsk(text) && !addsClaims(text, posting, skills, known);
}

/** Null when any part says more than the one fact it leans on, or claims what the person can't do yet. */
function checked(said: Wording, expected: ExpectedQuestion, facts: Facts, known: string[]): Worded | null {
  const fact = facts.find((f) => f.id === said.fact);
  if (!fact || (expected.factId !== null && fact.id !== expected.factId)) return null;
  const isGap = expected.factId === null;
  if (!isFairQuestion(said.question, `${expected.ask}\n${expected.quote}`, [expected.skill], known)) return null;
  // For a gap, naming what is asked for is already a claim, so it counts as a skill the fact lacks.
  const all = isGap ? [...known, expected.ask, expected.skill].filter(Boolean) : known;
  const notes: Notes = { start: said.start, ...(isGap ? {} : { then: said.then, missing: said.missing }) };
  const parts = Object.entries(notes as Record<string, string>).filter(([, text]) => text);
  const fair = parts.every(
    ([, text]) =>
      fitsIn(text, 400) && text.split(/\s+/).length <= MOST_WORDS && !addsClaims(text, fact.fact, fact.skills, all),
  );
  if (!said.start || !fair) return null;
  return { askId: expected.askId, question: said.question, notes: Object.fromEntries(parts), factIds: [fact.id] };
}

/**
 * Has Claude word a job's interview questions and notes. What fails a check is left out, so that
 * question keeps its plain wording. Says how many were worded, out of how many.
 */
export async function wordInterview(native: Native, jobId: string): Promise<{ worded: number; all: number }> {
  const { db } = native;
  const [expected, facts, known] = await Promise.all([
    expectedQuestions(db, jobId),
    factsToDraftFrom(db),
    knownSkills(db),
  ]);
  if (expected.length === 0) throw new Error("Their posting hasn’t been read yet.");
  if (facts.length === 0) throw new Error("Add a fact in My proof first.");
  const asks = expected.map((e) => ({ ask: e.askId, asksFor: e.ask, quote: e.quote, fact: e.factId ?? "none" }));
  const said = await ask(native, {
    purpose: "Word interview questions",
    model: "sonnet",
    system: SYSTEM,
    prompt: [
      "What the posting asks for, each with the id of the fact that answers it:",
      fromAStranger(JSON.stringify(asks)),
      "The facts:",
      JSON.stringify(facts),
    ].join("\n"),
    answer,
  });
  const worded = expected.flatMap((e) => {
    const own = said.questions.find((q) => q.ask === e.askId);
    return (own && checked(own, e, facts, known)) ?? [];
  });
  const posting = expected.map((e) => `${e.ask}\n${e.quote}`).join("\n");
  const skills = expected.map((e) => e.skill);
  const toAsk = [...new Set(said.toAsk)]
    .filter((q) => q.endsWith("?") && isFairQuestion(q, posting, skills, known))
    .slice(0, MOST_TO_ASK);
  await saveWording(native, jobId, worded, toAsk);
  return { worded: worded.length, all: expected.length };
}
