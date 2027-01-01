import type { Interview, SentState } from "./applied";
import { clockTime, daysBetween, onDay } from "./days";

/** An interview with no length given is taken to last an hour. */
const USUAL_MINUTES = 60;
const WEEK = 7;
/** After this long, asking how it went is no help any more. */
const ASKED_FOR_DAYS = 14;
/** A thank-you later than this reads as an afterthought. */
const THANKS_FOR_DAYS = 3;

/** How an interview went, in the words the person picks from. */
export const WENT = [
  ["well", "Well"],
  ["unsure", "Hard to say"],
  ["badly", "Not well"],
] as const;
export type Went = (typeof WENT)[number][0];

export interface KnownInterview extends Interview {
  jobId: string;
  company: string;
  title: string;
  state: SentState;
  /** What the person wrote down about who to write to. */
  contact: string;
  withWhom: string;
  place: string;
  link: string;
  went: Went | null;
  thanked: "sent" | "no" | null;
}

export interface UpNext {
  kind: "coming" | "how" | "thank";
  interview: KnownInterview;
}

/** Whether it has ended. With no time given, once its day has. */
export function hasEnded({ day, at, minutes }: Pick<Interview, "day" | "at" | "minutes">, clock: string): boolean {
  if (!at) return day < clock.slice(0, 10);
  const end = Date.parse(`${day}T${at}:00Z`) + (minutes ?? USUAL_MINUTES) * 60_000;
  return new Date(end).toISOString().slice(0, 16) <= clock;
}

function stepFor(interview: KnownInterview, isLast: boolean, clock: string): UpNext["kind"] | null {
  const days = daysBetween(clock.slice(0, 10), interview.day);
  const settled = interview.state === "offer" || interview.state === "rejected";
  if (!hasEnded(interview, clock)) return days < WEEK && interview.state !== "rejected" ? "coming" : null;
  // With another one planned, or an answer given, how it went is known.
  if (interview.went === null) return isLast && !settled && -days <= ASKED_FOR_DAYS ? "how" : null;
  return interview.thanked === null && interview.state !== "rejected" && -days <= THANKS_FOR_DAYS ? "thank" : null;
}

const ORDER: Record<UpNext["kind"], number> = { how: 1, thank: 2, coming: 3 };

/** What interviews need the person for now: one today first, then those just over, then the week's. */
export function upNext(interviews: KnownInterview[], clock: string): UpNext[] {
  const today = clock.slice(0, 10);
  const when = ({ day, at }: Interview) => `${day}T${at ?? "99"}`;
  const rank = ({ kind, interview }: UpNext) => (kind === "coming" && interview.day === today ? 0 : ORDER[kind]);
  return interviews
    .flatMap((interview): UpNext[] => {
      const isLast = !interviews.some((i) => i.jobId === interview.jobId && when(i) > when(interview));
      const kind = stepFor(interview, isLast, clock);
      return kind ? [{ kind, interview }] : [];
    })
    .sort((a, b) => rank(a) - rank(b) || when(a.interview).localeCompare(when(b.interview)));
}

/** "Fennick Health on Monday at 10 am". */
export function whoAndWhen({ company, day, at }: KnownInterview, today: string): string {
  return `${company} ${onDay(day, today)}${at ? ` at ${clockTime(at)}` : ""}`;
}

/** A thank-you to start from. It claims nothing but that they talked. */
export function plainThanks({ title, withWhom }: Pick<KnownInterview, "title" | "withWhom">, name: string): string {
  const [first = ""] = withWhom.split(/[,(]/);
  return [
    `Hello${first.trim() ? ` ${first.trim()}` : ""},`,
    `Thank you for your time, and for talking with me about the ${title} job. I’m still interested.`,
    "If there is anything else you’d like to see from me, I’m glad to send it.",
    name,
  ]
    .filter(Boolean)
    .join("\n\n");
}
