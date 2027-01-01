import { locale } from "./country";

/** Days are written "2026-12-09" and times "13:30", on the person's own clock. */

const two = (n: number) => String(n).padStart(2, "0");

/** The day a moment fell on, where the person is. */
export function dayOf(moment: Date | string): string {
  const at = new Date(moment);
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** The day and time together, to compare with an interview's. */
export const clockOf = (moment: Date): string =>
  `${dayOf(moment)}T${two(moment.getHours())}:${two(moment.getMinutes())}`;

/** The middle of a day, for one that was picked without a time. */
export const middleOf = (day: string): string => new Date(`${day}T12:00:00`).toISOString();

const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);

export const daysBetween = (from: string, to: string): number => Math.round((noon(to) - noon(from)) / 86_400_000);

export const addDays = (day: string, n: number): string =>
  new Date(noon(day) + n * 86_400_000).toISOString().slice(0, 10);

const written = (day: string, how: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale(), { ...how, timeZone: "UTC" }).format(noon(day));

/** "December 14", or "14 December". */
export const longDay = (day: string): string => written(day, { month: "long", day: "numeric" });
/** "Dec 14". */
export const shortDay = (day: string): string => written(day, { month: "short", day: "numeric" });
/** "Monday". */
export const weekday = (day: string): string => written(day, { weekday: "long" });
/** "Mon, Dec 14". */
export const nearDay = (day: string): string => `${written(day, { weekday: "short" })}, ${shortDay(day)}`;

const countsTo12 = () =>
  new Intl.DateTimeFormat(locale(), { hour: "numeric" }).resolvedOptions().hourCycle?.startsWith("h1") ?? true;

/** "10 am" and "1:30 pm", or "10:00" and "13:30" where clocks count to 24. */
export function clockTime(time: string): string {
  if (!countsTo12()) return time;
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return `${hour % 12 || 12}${minute ? `:${two(minute)}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

/** When something is, seen from today: "today", "on Monday", "on December 17". */
export function onDay(day: string, today: string): string {
  const days = daysBetween(today, day);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 1 && days < 7 ? `on ${weekday(day)}` : `on ${longDay(day)}`;
}
