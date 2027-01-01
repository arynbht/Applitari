import { z } from "zod";
import { dateGiven } from "@/domain/dates";
import type { ListedPosting } from "@/domain/posting";
import { saysOneOf } from "@/domain/rules";
import { pay } from "@/domain/words";
import { htmlText } from "./html-text";

const LONGEST_NAME = 200;
const MOST_PLACES = 5;
const UNREADABLE = "USAJOBS sent a list Applitari can’t read.";

const words = z.string().catch("");
const name = z
  .string()
  .trim()
  .min(1)
  .transform((text) => text.slice(0, LONGEST_NAME));
/** It writes amounts as text. */
const amount = z.coerce.number().positive().max(1e9).nullable().catch(null);
/** Some parts come as one text and some as a list of them. */
const part = z.union([z.string(), z.array(z.string()).transform((texts) => texts.join("<br>"))]).catch("");

const isTheirs = (address: string) => {
  const { protocol, hostname, username } = new URL(address);
  return protocol === "https:" && username === "" && (hostname === "usajobs.gov" || hostname.endsWith(".usajobs.gov"));
};

const PARTS = [
  ["JobSummary", ""],
  ["MajorDuties", "Duties"],
  ["Requirements", "Requirements"],
  ["Education", "Education"],
  ["Evaluations", "How you will be evaluated"],
] as const;

const details = z.object({
  JobSummary: part,
  MajorDuties: part,
  Requirements: part,
  Education: part,
  Evaluations: part,
});

const item = z.object({
  MatchedObjectId: z.union([z.string().min(1), z.number()]).transform(String),
  MatchedObjectDescriptor: z.object({
    PositionTitle: name,
    PositionURI: z
      .url()
      .max(2000)
      .refine(isTheirs)
      .transform((address) => new URL(address).href),
    OrganizationName: name,
    PositionLocationDisplay: words,
    PositionLocation: z.array(z.object({ LocationName: words })).catch([]),
    PositionRemuneration: z
      .array(z.object({ MinimumRange: amount, MaximumRange: amount, RateIntervalCode: words, Description: words }))
      .catch([]),
    QualificationSummary: part,
    PublicationStartDate: z.unknown(),
    ApplicationCloseDate: z.unknown(),
    UserArea: z.object({ Details: details.partial() }).catch({ Details: {} }),
  }),
});
type Item = z.infer<typeof item>["MatchedObjectDescriptor"];

const answer = z.object({ SearchResult: z.object({ SearchResultItems: z.array(z.unknown()) }) });

const YEARLY = "PA";

/** A year's pay as numbers, and any other in its own words, such as "$25 to $31 per hour". */
function payIn({ PositionRemuneration: [first] }: Item): Pick<ListedPosting, "payMin" | "payMax" | "paySaid"> {
  const none = { payMin: null, payMax: null };
  if (!first) return none;
  const { MinimumRange: min, MaximumRange: max, RateIntervalCode: code, Description: each } = first;
  if (code === YEARLY) return { payMin: min && Math.round(min), payMax: max && Math.round(max) };
  const said = pay(min, max, "USD");
  return said && each ? { ...none, paySaid: `${said} ${each.toLowerCase()}` } : none;
}

/** Where the job is, the person's own places first when it is in more than a line can say. */
function placeOf({ PositionLocation, PositionLocationDisplay }: Item, near: string[]): string {
  const named = [...new Set(PositionLocation.map((at) => at.LocationName.trim()).filter(Boolean))];
  if (named.length < 2) return named[0] ?? PositionLocationDisplay.trim();
  const own = named.filter((place) => saysOneOf(place, near));
  const shown = [...own, ...named.filter((place) => !own.includes(place))].slice(0, MOST_PLACES);
  const more = named.length - shown.length;
  return shown.join("; ") + (more > 0 ? ` and ${more} more` : "");
}

/** It gives the day an announcement closes, which is open until the end of it. */
function closesAt(given: unknown, now: Date): string | undefined {
  const day = typeof given === "string" ? /^\d{4}-\d{2}-\d{2}/.exec(given)?.[0] : undefined;
  return day && dateGiven(`${day}T23:59:59`, now, "closing");
}

function textOf({ UserArea: { Details }, QualificationSummary }: Item): string {
  const parts = [
    ...PARTS.map(([key, title]) => [title, Details[key] ?? ""] as const),
    ["Qualifications", QualificationSummary] as const,
  ];
  return parts
    .map(([title, text]) => [title, htmlText(text)] as const)
    .filter(([, text]) => text)
    .map(([title, text]) => (title ? `${title}\n${text}` : text))
    .join("\n\n");
}

interface Asked {
  /** The question was for remote jobs alone, or for all the others. */
  remote: boolean;
  /** The places the person named for it. */
  near: string[];
}

/** One answer as postings. An entry without its link, agency or title is left out, and so is a closed one. */
export function readUsajobs(body: string, now: Date, { remote, near }: Asked): ListedPosting[] {
  let listed: unknown[];
  try {
    listed = answer.parse(JSON.parse(body)).SearchResult.SearchResultItems;
  } catch (cause) {
    throw new Error(UNREADABLE, { cause });
  }
  const read = listed.flatMap((entry) => item.safeParse(entry).data ?? []);
  if (listed.length > 0 && read.length === 0) throw new Error(UNREADABLE);
  return read
    .map(({ MatchedObjectId, MatchedObjectDescriptor: job }) => ({
      sourceId: MatchedObjectId,
      url: job.PositionURI,
      company: job.OrganizationName,
      title: job.PositionTitle,
      place: placeOf(job, near),
      remote,
      ...payIn(job),
      payCurrency: "USD",
      firstPostedAt: dateGiven(job.PublicationStartDate, now),
      closesAt: closesAt(job.ApplicationCloseDate, now),
      text: textOf(job),
    }))
    .filter((job) => job.closesAt === undefined || job.closesAt > now.toISOString());
}
