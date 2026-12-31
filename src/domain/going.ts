import type { SentState } from "./applied";
import { capital, count, list } from "./words";

/** Fewer than this can't be compared, and up to this many can still mislead. */
const ENOUGH = 5;
const MANY = 30;

export interface Sent {
  state: SentState;
  /** Asks read from the posting. Without any, nobody knows what they asked for. */
  asks: number;
  proven: number;
  waited: number;
  interviews: unknown[];
  answeredOn: string | null;
}

export interface Finding {
  main: string;
  rest: string;
}

const days = (n: number) => `${count(n)} ${n === 1 ? "day" : "days"}`;

const allOf = (n: number, what: string) =>
  n === 1 ? `The one ${what}` : `${n === 2 ? "Both" : `All ${count(n)}`} ${what}s`;

/**
 * What sets apart the jobs that want to talk, only when every one of them has more proven than every
 * one of the others. Anything less clear is no finding.
 */
export function whatGotInterviews(jobs: Sent[]): Finding | null {
  if (jobs.length < ENOUGH) return null;
  const read = jobs.filter((job) => job.asks > 0);
  // One that said no after an interview still wanted to talk.
  const wantsToTalk = (job: Sent) => job.state === "interview" || job.state === "offer" || job.interviews.length > 0;
  const talk = read.filter(wantsToTalk).map((job) => job.proven);
  const others = read.filter((job) => !wantsToTalk(job)).map((job) => job.proven);
  if (talk.length === 0 || others.length === 0) return null;
  const [least, most] = [Math.min(...talk), Math.max(...others)];
  if (least <= most) return null;
  const orMore = Math.max(...talk) > least ? " or more" : "";
  const many = least === 1 && !orMore ? "one thing" : `${count(least)}${orMore} things`;
  const rest = others.length === 1 ? "The other one doesn’t have" : `None of the other ${count(others.length)} has`;
  const what = jobs.some((job) => job.state === "offer") ? "good answer" : "interview";
  const caution =
    read.length < MANY
      ? ` ${capital(count(read.length))} is too few to be sure, but it is a reason to pick those first.`
      : " Pick those first.";
  return {
    main: `${allOf(talk.length, what)} came from ${talk.length === 1 ? "a job" : "jobs"} where you can prove ${many} they asked for.`,
    rest: `${rest} ${most === 0 ? "any" : `more than ${count(most)}`}.${caution}`,
  };
}

/** "The four that answered took four to twelve days." */
export function howLongTheyTook(jobs: Sent[]): string | null {
  const took = jobs.filter((job) => job.answeredOn !== null).map((job) => job.waited);
  if (took.length === 0) return null;
  const [least, most] = [Math.min(...took), Math.max(...took)];
  const long = least === most ? days(most) : `${count(least)} to ${days(most)}`;
  const who = took.length === 1 ? "The one that answered" : `The ${count(took.length)} that answered`;
  return `${who} took ${long}.`;
}

const ABOUT: [RegExp, string][] = [
  [/cover letter/, "cover letter"],
  [/authori[sz]ed|right to work|eligible to work/, "right to work"],
  [/sponsor|visa/, "visa"],
  [/salary|compensation|pay\b/, "pay"],
  [/\bstart\b|notice/, "start date"],
];

/** What a set of answers was about, in a few words: "Right to work, visa, pay and start date". */
export function aboutAnswers(questions: string[]): string {
  const named = questions.map((q) => ABOUT.find(([asks]) => asks.test(q.toLowerCase()))?.[1]);
  const own = named.filter((name) => name === undefined).length;
  const known = [...new Set(named.filter((name) => name !== undefined))];
  const theirs = own === 0 ? [] : [own === 1 ? "one of their own" : `${count(own)} of their own`];
  return capital(list([...known, ...theirs]));
}

/** What the person said about pay, if they were asked. */
export const saidAboutPay = (answers: { question: string; answer: string }[]): string | null =>
  answers.find((a) => /salary|compensation|\bpay\b/i.test(a.question))?.answer ?? null;
