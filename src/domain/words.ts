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

const thousands = (amount: number) =>
  amount % 1000 === 0 ? `$${amount / 1000}k` : `$${amount.toLocaleString("en-US")}`;

/** "$135k to $160k", or nothing when the posting gives no pay. */
export function pay(min: number | null, max: number | null): string {
  if (min !== null && max !== null && min !== max) return `${thousands(min)} to ${thousands(max)}`;
  const one = min ?? max;
  return one === null ? "" : thousands(one);
}

/** A job's pay: in dollars a year, else in the posting's own terms, else nothing. */
export const payOf = (job: { payMin: number | null; payMax: number | null; paySaid: string }): string =>
  pay(job.payMin, job.payMax) || job.paySaid;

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
