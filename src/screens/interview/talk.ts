import type { AskedQuestion, ExpectedQuestion, Preparation, QuestionRef } from "@/data/interviews";
import { plainQuestion, points, type Point } from "@/domain/interview";

/** One question to be ready for, and what there is to say to it. */
export interface Talk {
  key: string;
  ref: QuestionRef;
  question: string;
  plan: string;
  saidOn: string | null;
  points: Point[];
}

export interface ExpectedTalk extends Talk {
  about: ExpectedQuestion;
  fact: { id: string; text: string; openNumber: string | null } | null;
}

export function expectedTalk(about: ExpectedQuestion, facts: Preparation["facts"]): ExpectedTalk {
  const question = about.question ?? plainQuestion(about.ask, about.standing);
  const fact = (about.factId && facts.get(about.factId)) || null;
  // Another fact with the same skill, one with proof before one on their word.
  const others = [...facts.values()].filter((f) => about.skill && f.skills.includes(about.skill) && f.id !== fact?.id);
  const second = others.find((f) => f.standing === "proven") ?? others[0] ?? null;
  return {
    key: about.askId,
    ref: { askId: about.askId, question },
    question,
    plan: about.plan,
    saidOn: about.saidOn,
    points: points(about, fact, fact ? second : null),
    about,
    fact,
  };
}

/** One they really asked. There is no fact to go with it, only the person's own plan. */
export const askedTalk = ({ id, question, plan, saidOn }: AskedQuestion): Talk => ({
  key: id,
  ref: { id },
  question,
  plan,
  saidOn,
  points: plan ? [{ label: "Your plan", text: plan }] : [],
});
