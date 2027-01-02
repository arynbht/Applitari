import { z } from "zod";
import { lookedAt, addBoard, type Board } from "@/data/boards";
import { update } from "@/data/db";
import { saveFound, type Found } from "@/data/found";
import { newAndFitting } from "@/data/paged-boards";
import { noted } from "@/data/looks";
import { dateGiven } from "@/domain/dates";
import { saysRemote, type Posting } from "@/domain/posting";
import { either } from "@/domain/searches";
import { capital, pay } from "@/domain/words";
import type { BoardKind, Native } from "@/native/native";
import { BOARD_HOSTS, EUROPE, FOLLOWED_HOSTS } from "./board-hosts";
import { decodeEntities, htmlText, tidyLines } from "./html-text";
import { said } from "./limit";
import { readSmartrecruiters, type BoardList } from "./smartrecruiters";

const UNREADABLE = "The job board sent a list Applitari can’t read.";
const WHICH_LINKS = `Paste a careers link from ${either(FOLLOWED_HOSTS)}.`;

const sourceId = z.union([z.string().min(1), z.number()]).transform(String);
const title = z.string().trim().min(1);
const address = z.url({ protocol: /^https$/ }).startsWith("https://");
const words = z.string().catch("");
const money = z.number().positive().nullable().catch(null);
const amount = money.transform((n) => n && Math.round(n));
/** Not every board gives a date, and none of them promises one. */
const given = z.unknown().optional();
/** A posting whose dates are still as the board wrote them. */
type Read = Posting & { firstPosted: unknown; updated?: unknown };
/** Three letters, such as GBP. */
const currency = z.string().regex(/^[A-Z]{3}$/);

const greenhouseJob = z
  .object({
    id: sourceId,
    title,
    absolute_url: address,
    location: z.object({ name: words }).catch({ name: "" }),
    content: words,
    first_published: given,
    updated_at: given,
  })
  .transform((job): Read => ({
    sourceId: job.id,
    url: job.absolute_url,
    title: job.title,
    place: job.location.name.trim(),
    remote: saysRemote(job.location.name),
    payMin: null,
    payMax: null,
    text: htmlText(decodeEntities(job.content)),
    firstPosted: job.first_published,
    updated: job.updated_at,
  }));

const leverPay = z
  .object({ min: amount, max: amount, currency, interval: z.literal("per-year-salary") })
  .nullable()
  .catch(null);

const leverJob = z
  .object({
    id: sourceId,
    text: title,
    hostedUrl: address,
    categories: z.object({ location: words }).catch({ location: "" }),
    workplaceType: words,
    descriptionPlain: words,
    lists: z.array(z.object({ text: words, content: words })).catch([]),
    additionalPlain: words,
    salaryRange: leverPay,
    createdAt: given,
  })
  .transform((job): Read => {
    const lists = job.lists.map((list) => `${list.text}\n${htmlText(list.content)}`);
    return {
      sourceId: job.id,
      url: job.hostedUrl,
      title: job.text,
      place: job.categories.location.trim(),
      remote: job.workplaceType === "remote" || saysRemote(job.categories.location),
      payMin: job.salaryRange?.min ?? null,
      payMax: job.salaryRange?.max ?? null,
      payCurrency: job.salaryRange?.currency,
      text: tidyLines([job.descriptionPlain, ...lists, job.additionalPlain].join("\n\n")),
      firstPosted: job.createdAt,
    };
  });

const EACH = { "1 YEAR": "a year", "1 HOUR": "an hour", "1 DAY": "a day", "1 WEEK": "a week", "1 MONTH": "a month" };
type Interval = keyof typeof EACH;

const ashbySalary = z.object({
  compensationType: z.literal("Salary"),
  interval: z.enum(Object.keys(EACH) as [Interval, ...Interval[]]),
  currencyCode: currency,
  minValue: money,
  maxValue: money,
});

function ashbyPay(salary: z.infer<typeof ashbySalary> | undefined) {
  const none = { payMin: null, payMax: null };
  if (!salary) return none;
  const { minValue: payMin, maxValue: payMax, currencyCode: payCurrency, interval } = salary;
  if (interval === "1 YEAR")
    return { payMin: payMin && Math.round(payMin), payMax: payMax && Math.round(payMax), payCurrency };
  const said = pay(payMin, payMax, payCurrency);
  return said ? { ...none, paySaid: `${said} ${EACH[interval]}` } : none;
}

const ashbyJob = z
  .object({
    id: sourceId,
    title,
    jobUrl: address,
    location: words,
    isRemote: z.boolean().catch(false),
    descriptionPlain: words,
    compensation: z.object({ summaryComponents: z.array(z.unknown()) }).catch({ summaryComponents: [] }),
    publishedAt: given,
  })
  .transform((job): Read => {
    const salary = job.compensation.summaryComponents.map((c) => ashbySalary.safeParse(c)).find((c) => c.success)?.data;
    return {
      sourceId: job.id,
      url: job.jobUrl,
      title: job.title,
      place: job.location.trim(),
      remote: job.isRemote || saysRemote(job.location),
      ...ashbyPay(salary),
      text: tidyLines(job.descriptionPlain),
      firstPosted: job.publishedAt,
    };
  });

const jobList = z.object({ jobs: z.array(z.unknown()) }).transform((list) => list.jobs);
const unlisted = z.object({ isListed: z.literal(false) });

/** Those whose list has everything in one answer. */
type WholeList = Exclude<BoardKind, "smartrecruiters">;

const BOARDS = {
  greenhouse: { list: jobList, job: greenhouseJob },
  lever: { list: z.array(z.unknown()), job: leverJob },
  ashby: { list: jobList, job: ashbyJob },
};

function entries(kind: WholeList, json: string): unknown[] {
  try {
    return BOARDS[kind].list.parse(JSON.parse(json));
  } catch (cause) {
    throw new Error(UNREADABLE, { cause });
  }
}

/**
 * A board's public list as postings. An entry without an id, a title or an https address is left
 * out. When none can be read the list is in another shape, and saying so keeps jobs from closing.
 * A date that is missing or can't be true is left out.
 */
export function readPostings(kind: WholeList, json: string, now: Date): Posting[] {
  const listed = entries(kind, json).filter((entry) => !unlisted.safeParse(entry).success);
  const read = listed.flatMap((entry) => BOARDS[kind].job.safeParse(entry).data ?? []);
  if (listed.length > 0 && read.length === 0) throw new Error(UNREADABLE);
  return read.map(({ firstPosted, updated, ...posting }) => ({
    ...posting,
    firstPostedAt: dateGiven(firstPosted, now),
    updatedAt: dateGiven(updated, now),
  }));
}

async function readList(native: Native, board: Board): Promise<BoardList> {
  const { kind, token } = board;
  if (kind === "smartrecruiters")
    return readSmartrecruiters(native, board, (postings) => newAndFitting(native.db, board, postings));
  return { postings: readPostings(kind, await native.readBoard(kind, token), native.now()) };
}

/** A company is named after its link until its board says how it writes itself. */
async function named({ db }: Native, board: Board, company = board.company): Promise<Board> {
  const [unchecked] = await db.all("select 1 from boards where id = ? and checked_at is null", [board.id]);
  return unchecked ? { ...board, company } : board;
}

export interface Checked extends Found {
  /** How many more jobs fit and come at the next look. */
  waiting: number;
}

/** The board was read, and its jobs couldn't be saved. */
export class NotSaved extends Error {}

/**
 * Reads one board and saves what fits a search. What goes wrong is noted on the board and thrown,
 * and still counts as a company that was looked at.
 */
export async function checkBoard(native: Native, board: Board): Promise<Checked> {
  const note = (row: { checked_at?: string; problem: string | null; company?: string }) =>
    update("boards", row, { id: board.id });
  try {
    const { postings, stillOpen, waiting = 0, company, problem = null } = await readList(native, board);
    const own = await named(native, board, company);
    const found = await saveFound(native, own, postings, stillOpen).catch((cause: unknown) => {
      throw new NotSaved(said(cause), { cause });
    });
    await native.db.batch([note({ checked_at: native.now().toISOString(), problem, company: own.company })]);
    return { ...found, waiting };
  } catch (error) {
    await native.db.batch([
      note({ problem: said(error) }),
      ...(await noted(native, { source: "boards", asked: await lookedAt(native.db, board) })),
    ]);
    throw error;
  }
}

function boardAt(link: string): { kind: BoardKind; token: string } {
  const full = /^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`;
  const url = URL.canParse(full) ? new URL(full) : null;
  const kind = BOARD_HOSTS[url?.hostname ?? ""];
  // SmartRecruiters names the company later in the address of a form.
  const token = url?.pathname.replace(/^\/oneclick-ui\/company\//, "/").split("/")[1] ?? "";
  // "embed" is Greenhouse's frame for other sites, not an employer's name.
  if (!kind || kind === EUROPE || !/^[A-Za-z0-9._-]{1,80}$/.test(token) || token === "embed")
    throw new Error(WHICH_LINKS);
  return { kind, token };
}

/** Follows the board a careers link leads to, naming the company after the link. */
export async function followBoard(native: Native, link: string): Promise<Board> {
  const { kind, token } = boardAt(link);
  const company = token.split(/[-_]+/).filter(Boolean).map(capital).join(" ") || token;
  return addBoard(native, { kind, token, company });
}
