import type { ListedJob } from "@/data/jobs";
import { dayInWords } from "@/domain/dates";
import { capital, count, list } from "@/domain/words";

interface Headline {
  title: string;
  good?: string | null;
  more?: string | null;
}

const MOST_NAMED = 3;

function readyOf(ready: number, open: number): string {
  if (ready === 1) return open === 1 ? "It is" : "One is";
  return ready === open ? "All are" : `${capital(count(ready))} are`;
}

/** "Nine are ready for you.", or nothing. */
export function readyLine(jobs: ListedJob[]): string | null {
  const ready = jobs.filter((job) => job.state === "ready" && !job.skipped).length;
  return ready === 0 ? null : `${readyOf(ready, jobs.length)} ready for you.`;
}

/** Everything open, for when no look has been made or it brought nothing. */
export function openHeadline(jobs: ListedJob[]): Headline {
  if (jobs.length === 0) return { title: "No open jobs yet." };
  return { title: `${capital(count(jobs.length))} open ${jobs.length === 1 ? "job" : "jobs"}.`, good: readyLine(jobs) };
}

/** Only for a job that was read: what an unread one asks for isn't known. */
const asksNothingMissing = (job: ListedJob) => job.asks.length > 0 && job.counts.gap === 0 && job.doubts.length === 0;

function restOf(jobs: ListedJob[], others: boolean): string | null {
  const doubtful = jobs.filter((job) => job.doubts.length > 0).length;
  const unread = jobs.filter((job) => !job.read && job.doubts.length === 0).length;
  const said = [
    unread > 0 ? `${capital(count(unread))} ${unread === 1 ? "hasn’t" : "haven’t"} been read yet.` : "",
    doubtful === 1 ? `One ${others ? "other " : ""}doesn’t add up, and it says why.` : "",
    doubtful > 1 ? `${capital(count(doubtful))} ${others ? "others " : ""}don’t add up, and each one says why.` : "",
  ];
  return said.filter(Boolean).join(" ") || null;
}

/** What is new since the day looked at before. */
export function newHeadline(jobs: ListedJob[], before: string | null, now: Date): Headline {
  const since = before ? ` since ${dayInWords(before, now)}` : "";
  if (jobs.length === 0) return { title: `No new jobs${since}.` };
  const title = `${capital(count(jobs.length))} new ${jobs.length === 1 ? "job" : "jobs"}${since}.`;
  const whole = jobs.filter(asksNothingMissing);
  if (whole.length === 0) return { title, more: restOf(jobs, false) };
  const names = [...new Set(whole.map((job) => job.company))];
  const named =
    names.length > MOST_NAMED ? null : names.length === 1 ? `That is ${names[0]}.` : `Those are ${list(names)}.`;
  return {
    title,
    good: `${capital(count(whole.length))} ${whole.length === 1 ? "asks" : "ask"} for nothing you’re missing.`,
    more: [named, restOf(jobs, true)].filter(Boolean).join(" ") || null,
  };
}
