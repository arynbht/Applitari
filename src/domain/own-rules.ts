import { daysSince, localDay } from "./dates";
import type { Posting, Search } from "./posting";
import { fits, fitsAny, says } from "./rules";
import { count } from "./words";

/** The person's own rules: when something is so, do one thing. Both come from these short lists. */

export const WHENS = [
  ["new_in_search", "A new job matches a search"],
  ["nothing_missing", "A job asks only for things I can show"],
  ["names_word", "A posting names a word"],
  ["at_company", "A job is at a company I choose"],
  ["waiting", "A job has been waiting for some days"],
  ["no_answer", "An application had no answer for some days"],
] as const;
export type When = (typeof WHENS)[number][0];

/** Nothing here approves, fills in or sends, and the database refuses anything that isn't here. */
export const DEEDS = [
  ["read", "Read it"],
  ["resume", "Make the résumé"],
  ["answers", "Draft the answers"],
  ["first", "Put it first on Today"],
  ["skip", "Skip it"],
  ["follow_up", "Remind me to follow up"],
] as const;
export type Deed = (typeof DEEDS)[number][0];

export const DAYS = [3, 5, 7, 10, 14, 21, 30];

export interface RuleDraft {
  when: When;
  /** A search's id, or empty for any of them. Or the word, or the company. */
  about: string;
  days: number | null;
  deed: Deed;
  /** Why it skips. */
  reason: string;
}

/** What can be done then. What can show every ask was already read, and one that went out is out. */
export function deedsFor(when: When): Deed[] {
  if (when === "no_answer") return ["follow_up"];
  const forJobs: Deed[] = ["read", "resume", "answers", "first", "skip"];
  return when === "nothing_missing" ? forJobs.filter((deed) => deed !== "read") : forJobs;
}

export const needsDays = (when: When): boolean => when === "no_answer" || when === "waiting";
export const needsWord = (when: When): boolean => when === "names_word" || when === "at_company";

/** What is missing, or too long, in the person's words. */
function missing({ when, about, days, deed, reason }: RuleDraft): string | null {
  if (!deedsFor(when).includes(deed)) return "Choose what to do from the list.";
  if (needsWord(when) && !about) return when === "names_word" ? "Write the word to look for." : "Say which company.";
  if (about.length > 120) return "Keep that to 120 letters.";
  if (needsDays(when) && !DAYS.includes(days ?? 0)) return "Choose how many days.";
  if (deed === "skip" && !reason) return "Say why it skips them, so you know later.";
  return reason.length > 200 ? "Keep the reason to 200 letters." : null;
}

/** Keeps what the rule needs and lets go of the rest, or says what is missing. */
export function checkedRule({ when, about, days, deed, reason }: RuleDraft): RuleDraft {
  const rule = {
    when,
    about: needsWord(when) || when === "new_in_search" ? about.trim() : "",
    days: needsDays(when) ? days : null,
    deed,
    reason: deed === "skip" ? reason.trim() : "",
  };
  const problem = missing(rule);
  if (problem) throw new Error(problem);
  return rule;
}

function whenSaid({ when, about, days }: RuleDraft, search: string | null): string {
  switch (when) {
    case "new_in_search":
      return about === ""
        ? "a new job matches any of your searches"
        : `a new job matches “${search ?? "a search that is gone"}”`;
    case "nothing_missing":
      return "a job asks only for things you can show";
    case "names_word":
      return `a posting names “${about}”`;
    case "at_company":
      return `a job is at ${about}`;
    case "waiting":
      return `a job has been waiting for ${count(days ?? 0)} days`;
    case "no_answer":
      return `an application had no answer for ${count(days ?? 0)} days`;
  }
}

const DEED_SAID: Record<Deed, string> = {
  read: "read it",
  resume: "make the résumé",
  answers: "draft the answers",
  first: "put it first on Today",
  skip: "skip it",
  follow_up: "remind you to follow up",
};

/** The whole rule as a sentence. `search` is the name of the one it is about, if that is still there. */
export function ruleSaid(rule: RuleDraft, search: string | null): string {
  const why = rule.reason ? `, because: ${rule.reason.replace(/\.$/, "")}` : "";
  return `When ${whenSaid(rule, search)}, ${DEED_SAID[rule.deed]}${why}.`;
}

export interface RuledJob extends Pick<Posting, "title" | "place" | "remote" | "payMin" | "payMax"> {
  company: string;
  posting: string;
  foundAt: string;
  /** How many things it asks for, and how many of them the person can't show. */
  asks: number;
  gaps: number;
}

interface Around {
  searches: Search[];
  now: Date;
  /** When the rule was made. Jobs found on earlier days aren't new to it. */
  since: string;
}

/** Whether what the rule waits for is so, for a job that hasn't been applied to. */
export function isSo({ when, about, days }: RuleDraft, job: RuledJob, { searches, now, since }: Around): boolean {
  switch (when) {
    case "new_in_search": {
      if (localDay(new Date(job.foundAt)) < localDay(new Date(since))) return false;
      const search = searches.find((one) => one.id === about);
      return about === "" ? fitsAny(job, searches) : search !== undefined && fits(job, search);
    }
    case "nothing_missing":
      return job.asks > 0 && job.gaps === 0;
    case "names_word":
      return says(`${job.title}\n${job.posting}`, about);
    case "at_company":
      return says(job.company, about);
    case "waiting":
      return days !== null && daysSince(job.foundAt, now) >= days;
    case "no_answer":
      return false;
  }
}
