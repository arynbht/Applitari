import { z } from "zod";
import { locale } from "@/domain/country";
import { dateGiven } from "@/domain/dates";
import { LISTS } from "@/domain/lists";
import type { ListedPosting } from "@/domain/posting";
import { currencySign, list } from "@/domain/words";
import { htmlText } from "./html-text";

/** Its rule: this link is used as it is for applying. It can only lead to Himalayas itself. */
const ITS_OWN_PAGES = `${LISTS.himalayas.home}/`;
const LONGEST_NAME = 200;
const MOST_COUNTRIES = 3;
/** A yearly wage under this is an hourly or daily one with its period left out. */
const LEAST_A_YEAR = 1000;

const words = z.string().catch("");
const name = z
  .string()
  .trim()
  .min(1)
  .transform((text) => text.slice(0, LONGEST_NAME));
const amount = z.number().positive().max(1e9).nullable().catch(null);
const seconds = z
  .number()
  .transform((at) => at * 1000)
  .optional()
  .catch(undefined);

const listedJob = z.object({
  guid: z.string().min(1).max(500),
  title: name,
  companyName: name,
  applicationLink: z.url().startsWith(ITS_OWN_PAGES).max(2000),
  description: words,
  excerpt: words,
  // Its own documents disagree on what is in here. Anything but names says nothing about where.
  locationRestrictions: z.array(z.string()).nullable().catch(null),
  minSalary: amount,
  maxSalary: amount,
  salaryPeriod: words,
  currency: words,
  // Despite its name, this is when the job was last updated.
  pubDate: seconds,
  expiryDate: seconds,
});
type ListedJob = z.infer<typeof listedJob>;

const answer = z.object({ jobs: z.array(z.unknown()) });

const EACH: Partial<Record<string, string>> = {
  hourly: "an hour",
  weekly: "a week",
  fortnightly: "every two weeks",
  monthly: "a month",
  annual: "a year",
};

/** A year's pay as numbers to compare. Any other pay only in words, with its currency and period. */
function payIn(job: ListedJob): Pick<ListedPosting, "payMin" | "payMax" | "payCurrency" | "paySaid"> {
  const none = { payMin: null, payMax: null };
  const { minSalary: min, maxSalary: max, currency } = job;
  const period = job.salaryPeriod || "annual";
  const amounts = [...new Set([min, max])].filter((n) => n !== null);
  const each = EACH[period];
  if (amounts.length === 0 || !each || !/^[A-Z]{3}$/.test(currency)) return none;
  if (period === "annual" && Math.max(...amounts) < LEAST_A_YEAR) return none;
  if (period === "annual") {
    return { payMin: min && Math.round(min), payMax: max && Math.round(max), payCurrency: currency };
  }
  const money = (n: number) => currencySign(currency) + n.toLocaleString(locale(), { maximumFractionDigits: 2 });
  return { ...none, paySaid: `${amounts.map(money).join(" to ")} ${each}` };
}

const THE = /^(?:united |netherlands$|philippines$|bahamas$|gambia$|maldives$)/i;

function placeOf(countries: string[] | null): string {
  if (countries === null) return "Remote";
  const named = countries
    .map((country) => country.trim().slice(0, LONGEST_NAME))
    .filter(Boolean)
    .map((country) => (THE.test(country) ? `the ${country}` : country));
  if (named.length === 0) return "Remote, from any country";
  const more = named.length - MOST_COUNTRIES;
  return `Remote in ${list(more > 1 ? [...named.slice(0, MOST_COUNTRIES), `${more} more countries`] : named)}`;
}

function toPosting(job: ListedJob, now: Date): ListedPosting {
  return {
    sourceId: job.guid,
    url: job.applicationLink,
    company: job.companyName,
    title: job.title,
    place: placeOf(job.locationRestrictions),
    remote: true,
    ...payIn(job),
    updatedAt: dateGiven(job.pubDate, now),
    closesAt: dateGiven(job.expiryDate, now, "closing"),
    text: htmlText(job.description || job.excerpt),
  };
}

const isPast = ({ expiryDate }: ListedJob, now: Date) => expiryDate !== undefined && expiryDate <= now.getTime();

/** One answer as postings. An entry without its link, company or title is left out, and so is an expired one. */
export function readHimalayas(body: string, now: Date): ListedPosting[] {
  const unreadable = "Himalayas sent a list Applitari can’t read.";
  let listed: unknown[];
  try {
    listed = answer.parse(JSON.parse(body)).jobs;
  } catch (cause) {
    throw new Error(unreadable, { cause });
  }
  const read = listed.flatMap((entry) => listedJob.safeParse(entry).data ?? []);
  if (listed.length > 0 && read.length === 0) throw new Error(unreadable);
  return read.filter((job) => !isPast(job, now)).map((job) => toPosting(job, now));
}

/** The company's and the job's names in a link to its page, to ask whether it is still open. */
export function namesInLink(link: string): { company: string; job: string } | null {
  const [, company, job] = /^\/companies\/([^/]+)\/jobs\/([^/]+)\/?$/.exec(new URL(link).pathname) ?? [];
  if (!company || !job) return null;
  try {
    return { company: decodeURIComponent(company), job: decodeURIComponent(job) };
  } catch {
    return null;
  }
}
