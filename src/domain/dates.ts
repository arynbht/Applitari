const DAY_MS = 86_400_000;
const LONGEST_OPEN_DAYS = 3 * 365;

/**
 * A source's date as an ISO time, or nothing when it is missing or can't be true: before 2000, or
 * later than tomorrow for something that has happened.
 */
export function dateGiven(given: unknown, now: Date, ahead: "past" | "closing" = "past"): string | undefined {
  if (typeof given !== "string" && typeof given !== "number") return undefined;
  const date = new Date(given);
  const time = date.getTime();
  const latest = now.getTime() + (ahead === "closing" ? LONGEST_OPEN_DAYS : 1) * DAY_MS;
  return time >= Date.UTC(2000, 0, 1) && time <= latest ? date.toISOString() : undefined;
}

export const daysSince = (at: string, now: Date): number => Math.floor((now.getTime() - Date.parse(at)) / DAY_MS);

/** The person's own calendar day, as "2026-12-09". */
export function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

const LONG = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" });
const LONG_WITH_YEAR = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

/** "September 26", with the year when it isn't this one. */
export function longDate(at: string, now: Date): string {
  const date = new Date(at);
  return (date.getFullYear() === now.getFullYear() ? LONG : LONG_WITH_YEAR).format(date);
}

const noon = (day: string) => new Date(`${day}T12:00:00`);

/** Whole days between two calendar days. */
const daysBetween = (from: string, to: string) => Math.round((noon(to).getTime() - noon(from).getTime()) / DAY_MS);

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });

/** "today", "yesterday", "Friday" within the week, or "December 3". */
export function dayInWords(day: string, now: Date): string {
  const ago = daysBetween(day, localDay(now));
  if (ago === 0) return "today";
  if (ago === 1) return "yesterday";
  return ago < 7 ? WEEKDAY.format(noon(day)) : longDate(noon(day).toISOString(), now);
}
