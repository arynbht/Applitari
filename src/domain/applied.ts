/** Where an application that went out has got to, and what comes next. */

import { addDays, clockTime, nearDay, shortDay } from "./days";

/** Without an answer for this long, it is time to follow up. */
export const QUIET_DAYS = 10;

export type SentState = "sent" | "heard" | "interview" | "offer" | "rejected";

export const STATUSES = ["Sent", "Heard back", "Interview", "Offer", "No", "No answer"] as const;
export type Status = (typeof STATUSES)[number];

const STATUS: Record<SentState, Status> = {
  sent: "Sent",
  heard: "Heard back",
  interview: "Interview",
  offer: "Offer",
  rejected: "No",
};

/** "No answer" is worked out from the days waited, and never stored. */
export function statusOf({ state, days }: { state: SentState; days: number }): Status {
  return state === "sent" && days >= QUIET_DAYS ? "No answer" : STATUS[state];
}

/** What the person can say an application's status is. */
export const SAYABLE: [SentState, Status][] = (Object.keys(STATUS) as SentState[]).map((s) => [s, STATUS[s]]);

export const HOW = ["video", "phone", "in person"] as const;

export interface InterviewTime {
  day: string;
  /** Null when only the day is known. */
  at: string | null;
  minutes: number | null;
  how: "" | (typeof HOW)[number];
  withWhom?: string;
  /** A place, or a number to call. */
  place?: string;
  /** Where to join it, as an https address. */
  link?: string;
}

export interface Interview extends InterviewTime {
  id: string;
}

const NTH = ["Interview", "Second interview", "Third interview", "Fourth interview", "Fifth interview"];
export const nthInterview = (i: number): string => NTH[i] ?? `Interview ${i + 1}`;

/** One is over once its start has passed. With no time given, once its day has. */
export const isOver = ({ day, at }: InterviewTime, clock: string): boolean => `${day}T${at ?? "23:59"}` < clock;

/** "Monday, December 14 at 10 am" or "Mon, Dec 14 at 10 am", as `day` writes the day. */
export const timeOf = ({ day, at }: InterviewTime, write: (day: string) => string): string =>
  at ? `${write(day)} at ${clockTime(at)}` : write(day);

/** "45 minutes by video", with only what is known. */
export function lengthOf({ minutes, how }: InterviewTime): string {
  const way = how === "video" ? "by video" : how === "phone" ? "by phone" : how;
  return [minutes ? `${minutes} minutes` : "", way].filter(Boolean).join(" ");
}

interface Waiting {
  state: SentState;
  sentOn: string;
  followedUpOn: string | null;
  letGoOn: string | null;
  /** The person's own words for what's next. Empty leaves it to the app. */
  nextWritten: string;
  /** In the order they happen. */
  interviews: InterviewTime[];
}

export interface NextStep {
  what: string;
  /** When, beside it. Empty when `what` says so already or nothing is due. */
  when: string;
  /** The day to sort it by. */
  day: string | null;
}

/** `past` says a day that has gone by: "Was due Dec 8". */
function due(what: string, day: string, today: string): NextStep {
  return { what, when: day < today ? `Was due ${shortDay(day)}` : day === today ? "Today" : nearDay(day), day };
}

function afterSending({ sentOn, followedUpOn }: Waiting, today: string): NextStep {
  if (!followedUpOn) return due("Follow up", addDays(sentOn, QUIET_DAYS), today);
  const day = addDays(followedUpOn, QUIET_DAYS);
  return day > today ? { what: `Let it go on ${shortDay(day)}`, when: "", day } : due("Let it go", day, today);
}

export function nextStep(job: Waiting, clock: string): NextStep | null {
  const today = clock.slice(0, 10);
  if (job.nextWritten) return { what: job.nextWritten, when: "", day: null };
  const next = job.interviews.findIndex((i) => !isOver(i, clock));
  if (next >= 0 && job.state !== "rejected") {
    const time = job.interviews[next]!;
    return { what: nthInterview(next), when: timeOf(time, nearDay), day: time.day };
  }
  if (job.state === "sent") return job.letGoOn ? null : afterSending(job, today);
  if (job.state === "interview" && job.interviews.length === 0) return { what: "Add the day", when: "", day: today };
  if (job.state === "offer") return { what: "Answer their offer", when: "", day: today };
  return null;
}
