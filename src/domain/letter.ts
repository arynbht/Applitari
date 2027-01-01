/** A cover letter: what the app writes around the facts, and how it is laid out. */

import { nameInFont } from "./font";
import { numbersIn } from "./numbers";
import type { Resume } from "./resume";

/** A letter for one job, ready to read or print. */
export interface Letter {
  person: Resume["person"];
  text: string;
}

/** What can be made into a file and sent. */
export type Paper = Resume | Letter;

export const isLetter = (paper: Paper): paper is Letter => "text" in paper;

/**
 * The name a posting gives, as the letter can have it. The database knows a number for the posting's own
 * only in the name's exact words, so a name that lost a sign and has a number isn't used.
 */
function named(name: string): string {
  const kept = nameInFont(name);
  return kept !== name.trim() && numbersIn(kept).length > 0 ? "" : kept;
}

/** The first sentence, so a draft never has to name the job or the company itself. */
export function letterOpening(job: { title: string; company: string }): string {
  const [title, company] = [named(job.title), named(job.company)];
  const which = title ? `the ${title} job` : company ? "a job" : "this job";
  return `I’m applying for ${which}${company ? ` at ${company}` : ""}.`;
}

/** A whole letter around the paragraphs drafted from the person's facts. */
export function letterAround(job: { title: string; company: string }, name: string, paragraphs: string[]): string {
  const [first = "", ...rest] = paragraphs;
  return [
    "Hello,",
    `${letterOpening(job)} ${first}`.trim(),
    ...rest,
    "I’d be glad to talk it through.",
    `Best regards,\n${name.trim()}`.trim(),
  ].join("\n\n");
}

/** One kind of line end, and never more than one blank line. */
export const tidyLetter = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** A letter's paragraphs, each as its lines. */
export const letterParagraphs = (text: string): string[][] =>
  tidyLetter(text)
    .split("\n\n")
    .map((paragraph) => paragraph.split("\n"));

const WORN_OUT = [
  "passionate",
  "passion for",
  "excited to apply",
  "excited by the opportunity",
  "thrilled",
  "team player",
  "self[- ]starter",
  "go[- ]getter",
  "hit the ground running",
  "proven track record",
  "track record of",
  "(?:perfect|ideal|great|excellent|strong) (?:fit|match|candidate)",
  "results[- ]driven",
  "detail[- ]oriented",
  "fast[- ]paced",
  "think(?:ing)? outside the box",
  "wealth of experience",
  "look no further",
  "cutting[- ]edge",
  "synerg(?:y|ies)",
  "esteemed",
  "to whom it may concern",
  "aligns? (?:perfectly|closely|well)",
  "resonates?",
];

/** The first phrase that every other cover letter has too, if there is one. */
export const wornOutPhrase = (text: string): string | null =>
  new RegExp(String.raw`\b(?:${WORN_OUT.join("|")})\b`, "i").exec(text)?.[0] ?? null;
