import { locale } from "./country";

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

const written = (date: Date, how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), how).format(date);

/** "September 26" or "26 September", with the year when it isn't this one. */
export function longDate(at: string, now: Date): string {
  const date = new Date(at);
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return written(date, { month: "long", day: "numeric", year });
}

/** "Dec 9, 3:04 PM" or "9 Dec, 15:04". */
export const shortMoment = (at: string): string =>
  written(new Date(at), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const noon = (day: string) => new Date(`${day}T12:00:00`);

/** Whole days between two calendar days. */
const daysBetween = (from: string, to: string) => Math.round((noon(to).getTime() - noon(from).getTime()) / DAY_MS);

/** "today", "yesterday", "Friday" within the week, or "December 3". */
export function dayInWords(day: string, now: Date): string {
  const ago = daysBetween(day, localDay(now));
  if (ago === 0) return "today";
  if (ago === 1) return "yesterday";
  return ago < 7 ? written(noon(day), { weekday: "long" }) : longDate(noon(day).toISOString(), now);
}

export interface NumberDate {
  /** As the text has it, such as "03/04/2019". */
  said: string;
  /** "2019-04" */
  month: string;
  /** The month it would be with the day and the month the other way round. */
  swapped: string;
}

/**
 * The full dates a text writes in numbers, read in the order the text itself shows, as 31/12 does,
 * or else in the order of the country. Left out when neither says which number is the month.
 */
export function numberDates(text: string, startsWith: "day" | "month" | undefined): NumberDate[] {
  const found = [...text.matchAll(/(?<![\d./-])(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?![\d/-]|\.\d)/g)].map(
    ([said, one, , other, year]) => ({ said, one: Number(one), other: Number(other), year: year! }),
  );
  const shown = new Set(found.flatMap(({ one, other }) => (one > 12 ? ["day"] : other > 12 ? ["month"] : [])));
  const first = shown.size === 1 ? [...shown][0] : startsWith;
  const named = (year: string, month: number) => `${year}-${String(month).padStart(2, "0")}`;
  return found.flatMap(({ said, one, other, year }) => {
    const [month, day] = one > 12 || (other <= 12 && first === "day") ? [other, one] : [one, other];
    const unsaid = one <= 12 && other <= 12 && one !== other && !first;
    if (unsaid || month < 1 || month > 12 || day < 1 || day > 31) return [];
    return [{ said, month: named(year, month), swapped: named(year, day) }];
  });
}
