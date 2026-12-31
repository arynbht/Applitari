import { z } from "zod";
import { addBoard, savedJobs, savedRules, saveFound, type Board } from "@/data/boards";
import { update } from "@/data/db";
import type { Posting } from "@/domain/posting";
import { fits, isAvoided } from "@/domain/rules";
import { capital } from "@/domain/words";
import type { BoardKind, Native } from "@/native/native";
import { decodeEntities, htmlText, tidyLines } from "./html-text";

const UNREADABLE = "The job board sent a list Vocatari can’t read.";
const WHICH_LINKS =
  "Paste a careers link from boards.greenhouse.io, job-boards.greenhouse.io, jobs.lever.co or jobs.ashbyhq.com.";

const sourceId = z.union([z.string().min(1), z.number()]).transform(String);
const title = z.string().trim().min(1);
const address = z.url({ protocol: /^https$/ }).startsWith("https://");
const words = z.string().catch("");
const amount = z
  .number()
  .positive()
  .transform((n) => Math.round(n))
  .nullable()
  .catch(null);
const saysRemote = (place: string) => /\bremote\b/i.test(place);

const greenhouseJob = z
  .object({
    id: sourceId,
    title,
    absolute_url: address,
    location: z.object({ name: words }).catch({ name: "" }),
    content: words,
  })
  .transform((job): Posting => ({
    sourceId: job.id,
    url: job.absolute_url,
    title: job.title,
    place: job.location.name.trim(),
    remote: saysRemote(job.location.name),
    payMin: null,
    payMax: null,
    text: htmlText(decodeEntities(job.content)),
  }));

const leverPay = z
  .object({ min: amount, max: amount, currency: z.literal("USD"), interval: z.literal("per-year-salary") })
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
  })
  .transform((job): Posting => {
    const lists = job.lists.map((list) => `${list.text}\n${htmlText(list.content)}`);
    return {
      sourceId: job.id,
      url: job.hostedUrl,
      title: job.text,
      place: job.categories.location.trim(),
      remote: job.workplaceType === "remote" || saysRemote(job.categories.location),
      payMin: job.salaryRange?.min ?? null,
      payMax: job.salaryRange?.max ?? null,
      text: tidyLines([job.descriptionPlain, ...lists, job.additionalPlain].join("\n\n")),
    };
  });

const ashbySalary = z.object({
  compensationType: z.literal("Salary"),
  interval: z.literal("1 YEAR"),
  currencyCode: z.literal("USD"),
  minValue: amount,
  maxValue: amount,
});

const ashbyJob = z
  .object({
    id: sourceId,
    title,
    jobUrl: address,
    location: words,
    isRemote: z.boolean().catch(false),
    descriptionPlain: words,
    compensation: z.object({ summaryComponents: z.array(z.unknown()) }).catch({ summaryComponents: [] }),
  })
  .transform((job): Posting => {
    const salary = job.compensation.summaryComponents.map((c) => ashbySalary.safeParse(c)).find((c) => c.success)?.data;
    return {
      sourceId: job.id,
      url: job.jobUrl,
      title: job.title,
      place: job.location.trim(),
      remote: job.isRemote || saysRemote(job.location),
      payMin: salary?.minValue ?? null,
      payMax: salary?.maxValue ?? null,
      text: tidyLines(job.descriptionPlain),
    };
  });

const jobList = z.object({ jobs: z.array(z.unknown()) }).transform((list) => list.jobs);
const unlisted = z.object({ isListed: z.literal(false) });

const BOARDS = {
  greenhouse: { list: jobList, job: greenhouseJob },
  lever: { list: z.array(z.unknown()), job: leverJob },
  ashby: { list: jobList, job: ashbyJob },
};

function entries(kind: BoardKind, json: string): unknown[] {
  try {
    return BOARDS[kind].list.parse(JSON.parse(json));
  } catch (cause) {
    throw new Error(UNREADABLE, { cause });
  }
}

/**
 * A board's public list as postings. An entry without an id, a title or an https address is left
 * out. When none can be read the list is in another shape, and saying so keeps jobs from closing.
 */
export function readPostings(kind: BoardKind, json: string): Posting[] {
  const listed = entries(kind, json).filter((entry) => !unlisted.safeParse(entry).success);
  const read = listed.flatMap((entry) => BOARDS[kind].job.safeParse(entry).data ?? []);
  if (listed.length > 0 && read.length === 0) throw new Error(UNREADABLE);
  return read;
}

/**
 * What fits the rules, and what is already saved and still listed: a new rule closes nothing, except
 * for a company the person never wants to see.
 */
async function worthKeeping({ db }: Native, board: Board, postings: Posting[]): Promise<Posting[]> {
  const rules = await savedRules(db);
  if (isAvoided(board.company, rules)) return [];
  const saved = new Set((await savedJobs(db, board.id)).map((job) => job.sourceId));
  return postings.filter((p) => saved.has(p.sourceId) || fits(p, board.company, rules));
}

/** Reads one board and saves what it finds. What goes wrong is noted on the board and thrown. */
export async function checkBoard(native: Native, board: Board): Promise<{ added: number; closed: number }> {
  const note = (row: { checked_at?: string; problem: string | null }) =>
    native.db.batch([update("boards", row, { id: board.id })]);
  try {
    const postings = readPostings(board.kind, await native.readBoard(board.kind, board.token));
    const found = await saveFound(native, board, await worthKeeping(native, board, postings));
    await note({ checked_at: native.now().toISOString(), problem: null });
    return found;
  } catch (error) {
    await note({ problem: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

const HOSTS: Partial<Record<string, BoardKind>> = {
  "boards.greenhouse.io": "greenhouse",
  "job-boards.greenhouse.io": "greenhouse",
  "jobs.lever.co": "lever",
  "jobs.ashbyhq.com": "ashby",
};

function boardAt(link: string): { kind: BoardKind; token: string } {
  const full = /^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`;
  const url = URL.canParse(full) ? new URL(full) : null;
  const kind = HOSTS[url?.hostname ?? ""];
  const token = url?.pathname.split("/")[1] ?? "";
  // "embed" is Greenhouse's frame for other sites, not an employer's name.
  if (!kind || !/^[A-Za-z0-9._-]{1,80}$/.test(token) || token === "embed") throw new Error(WHICH_LINKS);
  return { kind, token };
}

/** Follows the board a careers link leads to, naming the company after the link. */
export async function followBoard(native: Native, link: string): Promise<Board> {
  const { kind, token } = boardAt(link);
  const company = token.split(/[-_]+/).filter(Boolean).map(capital).join(" ") || token;
  return addBoard(native, { kind, token, company });
}
