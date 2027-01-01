import { z } from "zod";
import { saveAnswer } from "@/data/answers";
import { answersFor, formJobs, markFilled, markSent, type FormJob } from "@/data/applications";
import { letterAsItGoes } from "@/data/letters";
import { resumeFor } from "@/data/resumes";
import { uploadKind } from "@/data/settings";
import type { Paper } from "@/domain/letter";
import { letterFileName, resumeFileName } from "@/domain/resume";
import type { BoardKind, Native } from "@/native/native";
import { makeFile, type MakePdf } from "./paper";

const jobId = z.string().min(1).max(100);
const question = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("page"), url: z.url({ protocol: /^https$/ }).max(4000) }),
  z.strictObject({
    type: z.literal("learned"),
    question: z.string().max(2000),
    answer: z.string().max(10_000),
    sure: z.literal(true).optional(),
  }),
  z.strictObject({ type: z.literal("filled"), jobId }),
  z.strictObject({ type: z.literal("sent"), jobId }),
]);

/** Greenhouse keeps its European boards apart, so one name there is another company here. */
const EUROPE = "greenhouse in Europe";
type Site = BoardKind | typeof EUROPE;

const BOARD_HOSTS: Partial<Record<string, Site>> = {
  "boards.eu.greenhouse.io": EUROPE,
  "job-boards.eu.greenhouse.io": EUROPE,
  "boards.greenhouse.io": "greenhouse",
  "job-boards.greenhouse.io": "greenhouse",
  "jobs.lever.co": "lever",
  "jobs.ashbyhq.com": "ashby",
};

const GREENHOUSE_PATH = /^\/([^/]+)\/jobs\/([^/]+)$/;
const POSTING_PATHS: Record<Site, RegExp> = {
  greenhouse: GREENHOUSE_PATH,
  [EUROPE]: GREENHOUSE_PATH,
  lever: /^\/([^/]+)\/([^/]+)$/,
  ashby: /^\/([^/]+)\/([^/]+)$/,
};

const boardPosting = (kind: Site, token: string, id: string) => `${kind} ${token.toLowerCase()} ${id}`;

/** The posting an address on a job board leads to. Greenhouse's frame names it in the query. */
function postingAt(kind: Site, url: URL, path: string): string | null {
  const embedded = (kind === "greenhouse" || kind === EUROPE) && path === "/embed/job_app";
  const [, token, id] = embedded
    ? [path, url.searchParams.get("for"), url.searchParams.get("token")]
    : (POSTING_PATHS[kind].exec(path) ?? []);
  return token && id ? boardPosting(kind, token, id) : null;
}

/**
 * What two addresses of one job have in common. A company's own site can tell its Greenhouse jobs
 * apart only by `gh_jid`, so that much of the query counts.
 */
function addressOf(link: string): string | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  const path = url.pathname.replace(/\/+$/, "").replace(/\/(apply|application)$/, "");
  const kind = BOARD_HOSTS[url.host];
  if (kind) return postingAt(kind, url, path);
  // An embedded form on a host not known here could be any company's.
  if (path === "/embed/job_app") return null;
  return `${url.host}${path} ${url.searchParams.get("gh_jid") ?? ""}`;
}

/** A page is at the address it has, and at the one without its query, for a job saved without one. */
function addressesOfPage(link: string): string[] {
  return [link, link.split("?")[0]!].map(addressOf).filter((address) => address !== null);
}

const hasYes = ({ state }: FormJob) => state === "approved" || state === "filled";

function isAt(job: FormJob, addresses: string[]): boolean {
  const { boardKind, boardToken, sourceId } = job;
  const onBoard = boardKind && boardToken && sourceId ? boardPosting(boardKind, boardToken, sourceId) : null;
  return [onBoard, addressOf(job.url)].some((own) => own !== null && addresses.includes(own));
}

function base64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

/** What the form is filled with: the résumé, cover letter and answers of the application the person approved. */
async function approvedReply(native: Native, makePdf: MakePdf, { jobId, company, title }: FormJob) {
  const resume = (await resumeFor(native.db, jobId))!;
  const answers = await answersFor(native, jobId);
  const going = await letterAsItGoes(native.db, jobId);
  const kind = await uploadKind(native.db);
  const { person } = resume;
  const file = async (paper: Paper, name: string) => ({
    name,
    data: base64(await makeFile(paper, kind, makePdf)),
  });
  return {
    state: "approved",
    jobId,
    company,
    title,
    person,
    answers: Object.fromEntries(answers.map((a) => [a.key, a.answer])),
    file: await file(resume, resumeFileName(person.name, company, kind)),
    ...(going && {
      letter: {
        text: going.letter.text,
        file: await file(going.letter, letterFileName(person.name, company, kind)),
      },
    }),
  };
}

async function replyToPage(native: Native, makePdf: MakePdf, url: string) {
  const addresses = addressesOfPage(url);
  const job = (await formJobs(native.db)).find((known) => isAt(known, addresses));
  if (!job) return { state: "none" };
  const reply = hasYes(job) ? await approvedReply(native, makePdf, job) : { state: job.state, company: job.company };
  return job.closed ? { ...reply, closed: true } : reply;
}

async function record(native: Native, what: "filled" | "sent", jobId: string) {
  const jobs = await formJobs(native.db);
  if (!jobs.some((job) => job.jobId === jobId && hasYes(job))) {
    throw new Error("That application isn’t approved and waiting to go out. Check it in Applitari.");
  }
  await (what === "filled" ? markFilled : markSent)(native, jobId);
  return { ok: true };
}

/**
 * Answers one question from the browser extension, which decides nothing itself. A refusal is
 * thrown as a sentence for the person, and `onBridge` passes it on.
 */
export async function answerExtension(native: Native, makePdf: MakePdf, asked: unknown): Promise<unknown> {
  const read = question.safeParse(asked);
  if (!read.success) return { problem: "Applitari didn’t understand the extension. Save it again from Settings." };
  const said = read.data;
  if (said.type === "page") return replyToPage(native, makePdf, said.url);
  if (said.type === "learned") {
    await saveAnswer(native, said.question, said.answer, { sure: said.sure });
    return { ok: true };
  }
  return record(native, said.type, said.jobId);
}
