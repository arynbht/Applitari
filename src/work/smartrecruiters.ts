import { z } from "zod";
import type { Board } from "@/data/boards";
import { jobsOnBoard, noteStillThere } from "@/data/paged-boards";
import { dateGiven } from "@/domain/dates";
import { saysRemote, type Posting } from "@/domain/posting";
import { pay } from "@/domain/words";
import type { Native } from "@/native/native";
import { htmlText } from "./html-text";

/** It lists a hundred jobs at a time, without their words. Each job's words are a question of their own. */
const MOST_PAGES = 20;
const MOST_WORDS = 20;
const MOST_LOOKED_UP = 6;
const ENOUGH = 429;

const UNREADABLE = "SmartRecruiters sent something Applitari can’t read.";
const NOBODY =
  "SmartRecruiters lists no jobs under that name now. If the company has some, check the link you followed it with.";

const words = z.string().catch("");
const money = z.number().positive().max(1e9).nullable().catch(null);

const listedJob = z.object({
  id: z.string().regex(/^[\w-]{1,80}$/),
  name: z.string().trim().min(1),
  company: z.object({ name: words }).catch({ name: "" }),
  releasedDate: z.unknown().optional(),
  location: z
    .object({ city: words, region: words, country: words, fullLocation: words, remote: z.boolean().catch(false) })
    .catch({ city: "", region: "", country: "", fullLocation: "", remote: false }),
});
type ListedJob = z.infer<typeof listedJob>;

const page = z.object({ totalFound: z.number(), content: z.array(z.unknown()) });

const section = z.object({ title: words, text: words }).catch({ title: "", text: "" });
/** One taken down can still be at its own address, and then says so. */
const takenDown = z.object({ active: z.literal(false) });
const wholeJob = z.object({
  postingUrl: words,
  jobAd: z.object({
    sections: z.object({
      companyDescription: section,
      jobDescription: section,
      qualifications: section,
      additionalInformation: section,
    }),
  }),
  compensation: z
    .object({ min: money, max: money, currency: z.string().regex(/^[A-Z]{3}$/), period: words })
    .nullable()
    .catch(null),
});
type WholeJob = z.infer<typeof wholeJob>;

const EACH: Partial<Record<string, string>> = {
  HOURLY: "an hour",
  DAILY: "a day",
  WEEKLY: "a week",
  MONTHLY: "a month",
};

/** A year's pay as numbers, and any other in words. Without a period, nobody can say what it is for. */
function payIn({ compensation }: WholeJob): Partial<Posting> {
  if (!compensation) return {};
  const { min, max, currency, period } = compensation;
  if (period === "YEARLY")
    return { payMin: min && Math.round(min), payMax: max && Math.round(max), payCurrency: currency };
  const said = pay(min, max, currency);
  return said && EACH[period] ? { paySaid: `${said} ${EACH[period]}` } : {};
}

function placeOf({ location: { city, region, country, fullLocation } }: ListedJob): string {
  const parts = [city, region, country.length === 2 ? country.toUpperCase() : country];
  return fullLocation.trim() || parts.filter((part) => part.trim()).join(", ");
}

const ITS_OWN_PAGES = "https://jobs.smartrecruiters.com/";

const toPosting = (job: ListedJob, token: string, now: Date): Posting => ({
  sourceId: job.id,
  url: `${ITS_OWN_PAGES}${token}/${job.id}`,
  title: job.name,
  place: placeOf(job),
  remote: job.location.remote || saysRemote(placeOf(job)),
  payMin: null,
  payMax: null,
  firstPostedAt: dateGiven(job.releasedDate, now),
  text: "",
  wordless: true,
});

function parsed<T>(shape: z.ZodType<T>, body: string): T {
  try {
    return shape.parse(JSON.parse(body));
  } catch (cause) {
    throw new Error(UNREADABLE, { cause });
  }
}

/** One page of the list, its jobs still without their words. A job without an id or a title is left out. */
function readPage(body: string, token: string, now: Date) {
  const { totalFound, content } = parsed(page, body);
  const jobs = content.flatMap((entry) => listedJob.safeParse(entry).data ?? []);
  if (content.length > 0 && jobs.length === 0) throw new Error(UNREADABLE);
  return {
    total: totalFound,
    /** How many it sent, with those that couldn't be read. */
    sent: content.length,
    company: jobs.find((job) => job.company.name.trim())?.company.name.trim(),
    postings: jobs.map((job) => toPosting(job, token, now)),
  };
}

/** The same posting with its words, its pay and its own address. */
function withWords(posting: Posting, job: WholeJob): Posting {
  const { companyDescription, jobDescription, qualifications, additionalInformation } = job.jobAd.sections;
  const parts = [companyDescription, jobDescription, qualifications, additionalInformation]
    .map(({ title, text }) => ({ title: title.trim(), text: htmlText(text) }))
    .filter(({ text }) => text)
    .map(({ title, text }) => (title ? `${title}\n${text}` : text));
  const own = URL.canParse(job.postingUrl) ? new URL(job.postingUrl).href : "";
  return {
    ...posting,
    ...payIn(job),
    url: own.startsWith(ITS_OWN_PAGES) ? own : posting.url,
    text: parts.join("\n\n"),
    wordless: undefined,
  };
}

async function readList({ readBoard, now }: Native, { token }: Board) {
  const postings: Posting[] = [];
  let company: string | undefined;
  let sent = 0;
  let most = 0;
  for (let pages = 0; pages < MOST_PAGES; pages += 1) {
    const read = readPage(await readBoard("smartrecruiters", token, sent), token, now());
    postings.push(...read.postings);
    company ??= read.company;
    sent += read.sent;
    most = Math.max(most, read.total);
    if (read.sent === 0 || sent >= read.total) break;
  }
  // One that leaves while the pages are read moves the others up, and one of them falls between two pages.
  const named = new Set(postings.map((posting) => posting.sourceId)).size;
  return { postings, company, whole: named > 0 && named >= most };
}

type Answer = "open" | "gone" | "unknown";

/** Asks about one job by itself. Nothing comes back when no more can be asked now. */
async function askAbout(native: Native, { token }: Board, sourceId: string) {
  const said = await native.readBoardJob("smartrecruiters", token, sourceId).catch(() => null);
  if (!said || said.status === ENOUGH) return null;
  const { status, body } = said;
  let answer: Answer = status === 200 ? "open" : status === 404 || status === 410 ? "gone" : "unknown";
  if (answer === "open" && isTakenDown(body)) answer = "gone";
  return { answer, body };
}

function isTakenDown(body: string): boolean {
  try {
    return takenDown.safeParse(JSON.parse(body)).success;
  } catch {
    return false;
  }
}

/** Asks for the words of each job that is wanted, until there are enough or it has had enough. */
async function readWords(native: Native, board: Board, wanted: Posting[]) {
  const read: Posting[] = [];
  let gone = 0;
  let unreadable = false;
  let stopped = false;
  for (const posting of wanted.slice(0, MOST_WORDS)) {
    const said = await askAbout(native, board, posting.sourceId);
    if (!said) {
      stopped = true;
      break;
    }
    if (said.answer === "gone") gone += 1;
    if (said.answer !== "open") continue;
    try {
      read.push(withWords(posting, parsed(wholeJob, said.body)));
    } catch {
      unreadable = true;
    }
  }
  return {
    read,
    waiting: wanted.length - read.length - gone,
    stopped,
    // One odd job is no reason to say anything. When none can be read, they are in another shape.
    problem: unreadable && read.length === 0 ? UNREADABLE : undefined,
  };
}

/**
 * The jobs already here that a list didn't name though it wasn't read whole, without those that are
 * gone. A few are asked about at each look, the longest ago first.
 */
async function stillOpen(native: Native, board: Board, postings: Posting[], mayAsk: boolean): Promise<string[]> {
  const named = new Set(postings.map((posting) => posting.sourceId));
  const unnamed = (await jobsOnBoard(native.db, board.id)).filter((job) => job.open && !named.has(job.sourceId));
  const gone = new Set<string>();
  for (const { id, sourceId } of mayAsk ? unnamed.slice(0, MOST_LOOKED_UP) : []) {
    const said = await askAbout(native, board, sourceId);
    if (!said) break;
    if (said.answer === "gone") gone.add(sourceId);
    else await noteStillThere(native, id);
  }
  return unnamed.map((job) => job.sourceId).filter((id) => !gone.has(id));
}

/** What a look at a company's page brought. */
export interface BoardList {
  postings: Posting[];
  /** Jobs the list didn't name that may still be open. */
  stillOpen?: string[];
  /** Jobs that fit and weren't read for want of a question. The next look goes on with them. */
  waiting?: number;
  /** The company's own way to write its name. */
  company?: string;
  problem?: string;
}

/**
 * A company's jobs on SmartRecruiters. Only a job that is new and that `wanted` picks is asked for its
 * words, so a company with hundreds of jobs takes a few questions.
 */
export async function readSmartrecruiters(
  native: Native,
  board: Board,
  wanted: (postings: Posting[]) => Promise<Posting[]>,
): Promise<BoardList> {
  const { postings, company, whole } = await readList(native, board);
  const fresh = await wanted(postings);
  const { read, waiting, stopped, problem } = await readWords(native, board, fresh);
  const without = new Set(fresh);
  return {
    postings: [...postings.filter((posting) => !without.has(posting)), ...read],
    stillOpen: whole ? [] : await stillOpen(native, board, postings, !stopped),
    waiting,
    company,
    problem: postings.length === 0 ? NOBODY : problem,
  };
}
