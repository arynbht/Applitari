import { locale } from "./country";

const SMALL = [
  "none",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

/** Counts read as words up to twelve, the way a person writes them. */
export const count = (n: number): string => SMALL[n] ?? String(n);

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "a", "a and b", "a, b and c". */
export function list(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** "$", "CA$" or "CHF ", as the person's country writes it, so no two dollars look the same. */
export function currencySign(currency: string): string {
  const written = new Intl.NumberFormat(locale(), { style: "currency", currency })
    .formatToParts(1)
    .find((part) => part.type === "currency")!.value;
  return /\p{L}$/u.test(written) ? `${written} ` : written;
}

function amountIn(amount: number, currency: string): string {
  if (currency === "INR" && amount >= 100_000 && amount % 1000 === 0)
    return `${currencySign(currency)}${amount / 100_000} lakh`;
  const short = amount % 1000 === 0 && amount < 1e6;
  return (
    currencySign(currency) +
    (short
      ? `${amount / 1000}k`
      : amount.toLocaleString(locale(), { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }))
  );
}

/** "$135k to $160k", "£42,500", or nothing when the posting gives no pay. */
export function pay(min: number | null, max: number | null, currency: string): string {
  if (min !== null && max !== null && min !== max) return `${amountIn(min, currency)} to ${amountIn(max, currency)}`;
  const one = min ?? max;
  return one === null ? "" : amountIn(one, currency);
}

/** A job's pay. `payCurrency` is that of a whole year's, and `paySaid` any other pay in its own words. */
export interface JobPay {
  payMin: number | null;
  payMax: number | null;
  payCurrency: string;
  paySaid: string;
}

/** A job's pay for a year, else in the posting's own terms, else nothing. */
export const payOf = (job: JobPay): string => pay(job.payMin, job.payMax, job.payCurrency) || job.paySaid;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2023-06" becomes "Jun 2023". */
export function month(value: string): string {
  const [year = "", number = ""] = value.split("-");
  return `${MONTHS[Number(number) - 1] ?? ""} ${year}`.trim();
}

/** "Jun 2023 to now", "2017 to 2021". A year alone is written as January of that year. */
export function span(started: string | null, ended: string | null): string {
  const from = started ? month(started) : "";
  const to = ended ? month(ended) : "now";
  return from ? `${from} to ${to}` : ended ? to : "";
}
