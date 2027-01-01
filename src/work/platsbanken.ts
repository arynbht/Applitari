import { z } from "zod";
import { dateGiven } from "@/domain/dates";
import type { ListedPosting } from "@/domain/posting";
import { htmlText, tidyLines } from "./html-text";

const LONGEST_NAME = 200;
const LONGEST_PAY = 80;
/** As many letters as one question may have. */
const LONGEST_QUESTION = 100;
const UNREADABLE = "Platsbanken sent a list Applitari can’t read.";
const ITS_OWN_PAGES = "https://arbetsformedlingen.se/";

const words = z.string().catch("");
const name = z
  .string()
  .trim()
  .min(1)
  .transform((text) => text.slice(0, LONGEST_NAME));

const ad = z.object({
  id: z.union([z.string().min(1), z.number()]).transform(String),
  webpage_url: z.url().startsWith(ITS_OWN_PAGES).max(2000),
  headline: name,
  employer: z.object({ name: name.nullish().catch(null), workplace: name.nullish().catch(null) }),
  description: z.object({ text: words, text_formatted: words }).catch({ text: "", text_formatted: "" }),
  workplace_address: z
    .object({ municipality: words, region: words, country: words, city: words })
    .catch({ municipality: "", region: "", country: "", city: "" }),
  salary_description: words,
  application_deadline: z.unknown().optional(),
  publication_date: z.unknown().optional(),
  removed: z.boolean().catch(false),
});
type Ad = z.infer<typeof ad>;

const answer = z.object({ hits: z.array(z.unknown()) });

/** The phrases it goes by itself when it is asked for remote jobs. They say some of the work is, or all of it. */
const FROM_HOME =
  /(?:arbeta|arbete|jobba|delvis) på distans|(?:arbetar?|jobba?|jobba tryggt) hemifrån|remote work|(?:work|jobba|arbeta) remote/i;

/** In the ad's own words, such as "Umeå, Västerbottens län", with Sweden's name as the rest of the app has it. */
function placeOf({ workplace_address: { municipality, region, country, city } }: Ad): string {
  const parts = [municipality.trim() || city.trim(), region.trim(), /^sverige$/i.test(country) ? "Sweden" : country];
  return [...new Set(parts.map((part) => part.trim()).filter(Boolean))].join(", ");
}

/** Pay comes only in the employer's own words, and most of them give no amount. */
function payIn({ salary_description }: Ad): Pick<ListedPosting, "payMin" | "payMax" | "paySaid"> {
  const said = salary_description.trim().replace(/\s+/g, " ").replace(/\.$/, "");
  const none = { payMin: null, payMax: null };
  return /\d/.test(said) && said.length <= LONGEST_PAY ? { ...none, paySaid: said } : none;
}

function toPosting(job: Ad, company: string, now: Date): ListedPosting {
  const text = tidyLines(job.description.text) || htmlText(job.description.text_formatted);
  const remote = FROM_HOME.test(text);
  return {
    sourceId: job.id,
    url: job.webpage_url,
    company,
    title: job.headline,
    place: [placeOf(job), remote ? "with some work from home" : ""].filter(Boolean).join(", "),
    remote,
    ...payIn(job),
    payCurrency: "SEK",
    // The day this version of the ad came out, which needn't be the first.
    updatedAt: dateGiven(job.publication_date, now),
    closesAt: dateGiven(job.application_deadline, now, "closing"),
    text,
  };
}

/** One answer as postings. An ad without its link, employer or title is left out, and so is one that is over. */
export function readPlatsbanken(body: string, now: Date): ListedPosting[] {
  let listed: unknown[];
  try {
    listed = answer.parse(JSON.parse(body)).hits;
  } catch (cause) {
    throw new Error(UNREADABLE, { cause });
  }
  const read = listed.flatMap((entry) => ad.safeParse(entry).data ?? []);
  const named = read.flatMap((job) => {
    const company = job.employer.name ?? job.employer.workplace;
    return company && !job.removed ? [toPosting(job, company, now)] : [];
  });
  if (listed.length > 0 && read.length === 0) throw new Error(UNREADABLE);
  return named.filter((job) => job.closesAt === undefined || job.closesAt > now.toISOString());
}

/** A title and the places it is wanted in, which it understands side by side. Those that don't fit are left out. */
export const titleAndPlaces = (title: string, places: string[]): string =>
  places.reduce((said, place) => {
    const longer = `${said} ${place.trim()}`.trim();
    return longer.length <= LONGEST_QUESTION ? longer : said;
  }, title);

/** The ad's number in a link to its page, to ask whether it is still open. */
export function numberInLink(link: string): { company: string; job: string } | null {
  const [, company, job] = /^\/platsbanken\/(annonser)\/(\d+)\/?$/.exec(new URL(link).pathname) ?? [];
  return company && job ? { company, job } : null;
}
