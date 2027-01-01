import { countryIn, currencyOf, isCurrency, personCountry } from "./country";
import { currencySign, pay, type JobPay } from "./words";

export interface Pay {
  /** A whole year's, in `currency`. */
  min: number | null;
  max: number | null;
  currency: string;
  /** The words themselves, when they aren't a year's pay in one currency this knows. */
  said: string;
}

const NOT_A_YEAR =
  /\b(?:hour(?:ly|s)?|hrs?|ph|da(?:y|ys|ily)|week(?:ly|s)?|fortnight(?:ly|s)?|month(?:ly|s)?|p\.?c\.?m|p\.?m|p\.?w|p\.?d)\b|\/ ?(?:h|d|w|wk|mo|m)\b/i;

/** With points, commas, apostrophes or narrow spaces between the thousands, the lakhs or the cents. */
const AMOUNT = /(\d+(?:[.,'’]\d+|[ \u00a0\u2009\u202f]\d{3}(?!\d))*)(?:\s*(k|lpa|lakhs?|lacs?|crores?|cr)\b)?/gi;

const TIMES: Partial<Record<string, number>> = { k: 1e3, crore: 1e7, crores: 1e7, cr: 1e7 };
const LAKH = 1e5;

function numberOf(written: string): number {
  const groups = written.split(/[^\d]/);
  const last = groups.at(-1)!;
  // "1.5" and "45,50" end in a part of one. Three digits after a point or a comma are thousands.
  const isPart = groups.length > 1 && last.length < 3;
  return Number(isPart ? `${groups.slice(0, -1).join("")}.${last}` : groups.join(""));
}

const DOLLARS: Partial<Record<string, string>> = {
  us: "USD",
  c: "CAD",
  ca: "CAD",
  a: "AUD",
  au: "AUD",
  nz: "NZD",
  s: "SGD",
  sg: "SGD",
  hk: "HKD",
  nt: "TWD",
  r: "BRL",
  mx: "MXN",
};
const DOLLAR_COUNTRIES = new Set("US CA AU NZ SG HK TW MX AR CL CO".split(" "));
const CROWN_COUNTRIES = new Set("SE NO DK IS".split(" "));
const RUPEE_COUNTRIES = new Set("IN PK LK NP".split(" "));

const SIGNS: [RegExp, (country: string) => string | undefined][] = [
  [/£|\b(?:pounds?|quid)\b/i, () => "GBP"],
  [/€|\beuros?\b/i, () => "EUR"],
  [/₹|\blpa\b|\blakhs?\b|\blacs?\b|\bcrores?\b/i, () => "INR"],
  [/\brs\b|\brupees?\b/i, (country) => (RUPEE_COUNTRIES.has(country) ? currencyOf(country) : "INR")],
  [/¥|\byen\b/i, (country) => (country === "CN" ? "CNY" : "JPY")],
  [/₩/, () => "KRW"],
  [/₪/, () => "ILS"],
  [/₺/, () => "TRY"],
  [/₱/, () => "PHP"],
  [/₦/, () => "NGN"],
  [/₫/, () => "VND"],
  [/zł|\bzloty\b/i, () => "PLN"],
  [/kč/i, () => "CZK"],
  [/\bfrancs?\b|\bsfr\b/i, () => "CHF"],
  [/\b(?:kr|kronor|kroner)\b/i, (country) => (CROWN_COUNTRIES.has(country) ? currencyOf(country) : undefined)],
  [/(?<![a-z])\$|\bdollars?\b/i, (country) => (DOLLAR_COUNTRIES.has(country) ? (currencyOf(country) ?? "USD") : "USD")],
];

/** The one currency some pay is in. Nothing when it names two, or one this can't tell apart. */
function currencyIn(typed: string, country: string): string | undefined {
  const codes = (typed.match(/(?<![a-jl-z])[a-z]{3}(?![a-z])/gi) ?? [])
    .map((code) => code.toUpperCase())
    .filter(isCurrency);
  if (codes.length > 0) return new Set(codes).size === 1 ? codes[0] : undefined;
  const dollars = [...typed.matchAll(/(?<![a-z])([a-z]{1,2})\$/gi)].map(([, of = ""]) => DOLLARS[of.toLowerCase()]);
  const signs = SIGNS.filter(([sign]) => sign.test(typed)).map(([, of]) => of(country));
  const all = new Set([...dollars, ...signs]);
  if (all.size > 1) return undefined;
  return all.size === 1 ? [...all][0] : currencyOf(country);
}

/**
 * Reads pay a person typed, such as "$110k to $130k", "£35,000 a year", "₹12 LPA" or "€20 an hour".
 * A bare "$" or no currency at all is the one of the country its place names, or the person's own.
 */
export function readPay(typed: string, place = ""): Pay {
  const country = countryIn(place) ?? personCountry();
  const none = { min: null, max: null, currency: currencyOf(country) ?? "USD" };
  if (!typed.trim()) return { ...none, said: "" };
  const found = [...typed.matchAll(AMOUNT)];
  if (found.length === 0 || found.length > 2) {
    throw new Error(
      `Write the pay like ${pay(110_000, 130_000, none.currency)}, or ${currencySign(none.currency)}60 an hour.`,
    );
  }
  const currency = currencyIn(typed, country);
  if (!currency || NOT_A_YEAR.test(typed)) return { ...none, said: typed.trim().slice(0, 100) };
  const last = found.at(-1)![2]?.toLowerCase();
  const amounts = found.map(([, digits = "", unit]) => {
    const amount = numberOf(digits);
    // "110 to 130k" means thousands both times.
    const own = unit?.toLowerCase() ?? (amount < 1000 ? last : undefined);
    return Math.round(own ? amount * (TIMES[own] ?? LAKH) : amount);
  });
  return { min: Math.min(...amounts), max: Math.max(...amounts), currency, said: "" };
}

/** Why a job's pay wasn't held against the least the person named, if it gives one that couldn't be. */
export function notCompared(job: JobPay, searches: { minPay: number | null; payCurrency: string }[]): string | null {
  const least = searches.filter((search) => search.minPay !== null);
  if (least.length === 0) return null;
  if ((job.payMax ?? job.payMin) === null) {
    return job.paySaid ? "That isn’t by the year, so it wasn’t compared with your least pay." : null;
  }
  if (least.some((search) => search.payCurrency === job.payCurrency)) return null;
  const theirs = new Set(least.map((search) => search.payCurrency));
  return `Your least pay is in ${[...theirs].join(" and ")} and theirs is in ${job.payCurrency}, so they weren’t compared.`;
}
