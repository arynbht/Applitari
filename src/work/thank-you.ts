import type { Native } from "@/native/native";
import { draftFromOneFact, type FromOneFact } from "./follow-up";

const MOST_WORDS = 80;

const SYSTEM =
  "You draft a short thank-you to an employer after a job interview, in one person's voice, for them to read " +
  `and send themselves. Use at most ${MOST_WORDS} words. Thank them for their time, and lean on exactly one of ` +
  "the facts listed. You weren't there: say nothing about what was talked about, who was there or how it went. " +
  "Leave out a greeting and a closing: they are put around it. " +
  "Add no number, date, name, skill, tool, achievement or personal detail. Answer with the text and the id of that fact.";

/** Has Claude draft a thank-you from one fact. It is neither saved nor sent. */
export const draftThankYou = (native: Native, jobId: string): Promise<FromOneFact> =>
  draftFromOneFact(native, jobId, { purpose: "Draft a thank-you", system: SYSTEM, mostWords: MOST_WORDS });
