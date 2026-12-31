import { daysSince } from "@/domain/dates";
import { doubtsOf } from "@/domain/doubts";
import type { ListKind } from "@/domain/lists";
import type { ListedPosting, Posting, Search } from "@/domain/posting";
import { fitsAny, isAvoided } from "@/domain/rules";
import { sameJobKey } from "@/domain/same-job";
import type { Native } from "@/native/native";
import type { Board } from "./boards";
import { insert, newId, update, type Db, type Statement } from "./db";
import { doubtRows } from "./doubts";
import { noted, type Looked } from "./looks";
import { everySearch, savedSearches } from "./searches";

/** The schema takes no longer posting. */
const LONGEST_POSTING = 60_000;
/** A source can drop a job for a day by mistake, so a shorter absence doesn't count. */
const AWAY_DAYS = 3;

export interface Found {
  added: number;
  closed: number;
}

interface SavedJob {
  id: string;
  sourceId: string | null;
  publicList: ListKind | null;
  boardId: string | null;
  company: string;
  title: string;
  state: string | null;
  read: number;
  sent: number;
  skipped: number;
  remote: number;
  closedAt: string | null;
  leftAt: string | null;
  firstPostedAt: string | null;
  updatedAt: string | null;
  closesAt: string | null;
}

const savedJobs = (db: Db): Promise<SavedJob[]> =>
  db.all<SavedJob>(
    `select j.id, j.source_id as sourceId, j.public_list as publicList, j.board_id as boardId, j.company, j.title,
      a.state, j.read_at is not null as read, a.sent_at is not null as sent, j.skipped_at is not null as skipped,
      j.remote, j.closed_at as closedAt, j.left_at as leftAt, j.first_posted_at as firstPostedAt,
      j.updated_at as updatedAt, j.closes_at as closesAt
    from jobs j left join applications a on a.job_id = j.id`,
  );

const cut = (text: string) => Array.from(text).slice(0, LONGEST_POSTING).join("");

const dates = ({ firstPostedAt, updatedAt, closesAt }: Posting) => ({
  first_posted_at: firstPostedAt,
  updated_at: updatedAt,
  closes_at: closesAt,
});

type Origin = { board_id: string } | { public_list: ListKind; seen_at: string };

function newJob(id: string, company: string, posting: Posting, origin: Origin, at: Date): Statement[] {
  const text = cut(posting.text);
  const doubts = doubtsOf({ company, posting: text, firstPostedAt: posting.firstPostedAt ?? null, returns: [] }, at);
  return [
    insert("jobs", {
      id,
      ...origin,
      source_id: posting.sourceId,
      url: posting.url,
      company,
      title: posting.title,
      place: posting.place,
      remote: posting.remote,
      pay_min: posting.payMin,
      pay_max: posting.payMax,
      pay_said: posting.paySaid,
      ...dates(posting),
      posting: text,
      found_at: at.toISOString(),
    }),
    ...doubtRows(id, doubts),
  ];
}

/** Fills in what the source says now, when that is different. A date it stops giving is kept. */
function refreshed(job: SavedJob, posting: Posting): Statement[] {
  const differs =
    (posting.firstPostedAt ?? job.firstPostedAt) !== job.firstPostedAt ||
    (posting.updatedAt ?? job.updatedAt) !== job.updatedAt ||
    (posting.closesAt ?? job.closesAt) !== job.closesAt ||
    posting.remote !== (job.remote === 1);
  return differs ? [update("jobs", { ...dates(posting), remote: posting.remote }, { id: job.id })] : [];
}

const reopened = (job: SavedJob, at: Date): { statements: Statement[]; again: boolean } => {
  const again = job.leftAt !== null && daysSince(job.leftAt, at) >= AWAY_DAYS;
  return {
    again,
    statements: [
      update("jobs", { closed_at: null, left_at: null }, { id: job.id }),
      ...(again ? [insert("job_returns", { job_id: job.id, at: at.toISOString() })] : []),
    ],
  };
};

/** A job this app already has, still listed. One that was put up again is new once more. */
function knownJob(job: SavedJob, posting: Posting, at: Date): { statements: Statement[]; outcome: "new" | "seen" } {
  if (job.sent) return { statements: [], outcome: "seen" };
  const back = job.closedAt ? reopened(job, at) : { statements: [], again: false };
  return {
    statements: [...back.statements, ...refreshed(job, posting)],
    outcome: back.again && !job.skipped ? "new" : "seen",
  };
}

const once = <P extends Posting>(postings: P[]): P[] => [...new Map(postings.map((p) => [p.sourceId, p])).values()];

/**
 * Moves a job from a public list to the company's own page, now that the page has it too. Its
 * posting is only replaced while nothing was read from it. One the person said yes to stays put.
 */
function onTheirOwnPage(job: SavedJob, board: Board, posting: Posting, at: Date): Statement[] {
  if (job.state !== null && job.state !== "ready") return [];
  const moved = {
    public_list: null,
    board_id: board.id,
    source_id: posting.sourceId,
    url: posting.url,
    first_posted_at: posting.firstPostedAt,
    // The list's own dates don't hold for the company's page.
    updated_at: posting.updatedAt ?? null,
    closes_at: posting.closesAt ?? null,
  };
  if (job.read) return [update("jobs", moved, { id: job.id })];
  const text = cut(posting.text);
  const doubts = doubtsOf(
    { company: board.company, posting: text, firstPostedAt: posting.firstPostedAt ?? null, returns: [] },
    at,
  );
  return [
    { sql: "delete from doubts where job_id = ?", params: [job.id] },
    update("jobs", { ...moved, posting: text }, { id: job.id }),
    ...doubtRows(job.id, doubts),
  ];
}

interface Sorted {
  statements: Statement[];
  looked: Looked[];
  added: number;
}

function sortBoard(board: Board, postings: Posting[], saved: SavedJob[], searches: Search[], at: Date): Sorted {
  const own = new Map(saved.filter((job) => job.boardId === board.id).map((job) => [job.sourceId, job]));
  const elsewhere = new Map(
    saved.filter((job) => job.publicList && !job.closedAt).map((job) => [sameJobKey(job.company, job.title), job]),
  );
  const sorted: Sorted = { statements: [], looked: [], added: 0 };
  const note = (posting: Posting, outcome: Looked["outcome"], jobId: string | null, statements: Statement[] = []) => {
    const { title, place, url } = posting;
    const key = `${board.id}:${posting.sourceId}`;
    sorted.looked.push({ key, company: board.company, title, place, url, outcome, jobId });
    sorted.statements.push(...statements);
  };
  for (const posting of postings) {
    const job = own.get(posting.sourceId);
    if (job) {
      const known = knownJob(job, posting, at);
      note(posting, known.outcome, job.id, known.statements);
      continue;
    }
    if (!fitsAny(posting, searches)) {
      note(posting, "no_fit", null);
      continue;
    }
    const key = sameJobKey(board.company, posting.title);
    const twin = elsewhere.get(key);
    if (twin) {
      elsewhere.delete(key);
      note(posting, "same", twin.id, onTheirOwnPage(twin, board, posting, at));
      continue;
    }
    const id = newId();
    note(posting, "new", id, newJob(id, board.company, posting, { board_id: board.id }, at));
    sorted.added += 1;
  }
  return sorted;
}

/**
 * Brings a followed company's jobs up to date with what its page lists now: keeps the new ones that
 * fit a search, closes those that left and reopens those that came back. A job that was applied to
 * is never touched. For a company never to show, everything closes and nothing is kept.
 */
export async function saveFound(native: Native, board: Board, listed: Posting[]): Promise<Found> {
  const { db, now } = native;
  const at = now();
  const postings = once(listed);
  const saved = await savedJobs(db);
  const { neverShow } = await everySearch(db);
  const never = isAvoided(board.company, neverShow);
  const stillThere = new Set(never ? [] : postings.map((p) => p.sourceId));
  const gone = saved.filter(
    (job) => job.boardId === board.id && !job.sent && !job.closedAt && !stillThere.has(job.sourceId ?? ""),
  );
  const { statements, looked, added } = never
    ? {
        statements: [],
        looked: postings.map((p) => neverShown(`${board.id}:${p.sourceId}`, board.company, p)),
        added: 0,
      }
    : sortBoard(board, postings, saved, await savedSearches(db), at);
  const closing = { closed_at: at.toISOString(), left_at: never ? undefined : at.toISOString() };
  await db.batch([
    ...gone.map((job) => update("jobs", closing, { id: job.id })),
    ...statements,
    ...(await noted(native, { source: "boards", asked: [board.company] }, looked)),
  ]);
  return { added, closed: gone.length };
}

const neverShown = (key: string, company: string, { title, place, url }: Posting): Looked => ({
  key,
  company,
  title,
  place,
  url,
  outcome: "never",
  jobId: null,
});

/** Whether a job already here stands for the same one on a list. The company's own page decides. */
const standsFor = (job: SavedJob) => !job.closedAt || job.sent === 1 || job.boardId !== null;

/**
 * Keeps what a public list answered to one question. The answer is a slice of the list, so a job
 * that isn't in it has not closed.
 */
export async function saveListed(
  native: Native,
  list: ListKind,
  question: string,
  answer: ListedPosting[],
): Promise<Found> {
  const { db, now } = native;
  const at = now();
  const saved = await savedJobs(db);
  const searches = await savedSearches(db);
  const { neverShow } = await everySearch(db);
  const known = new Map(saved.filter((job) => job.publicList === list).map((job) => [job.sourceId, job]));
  const twins = new Map(saved.filter(standsFor).map((job) => [sameJobKey(job.company, job.title), job.id]));
  const seenAt = at.toISOString();
  let added = 0;

  const sort = (
    posting: ListedPosting,
  ): { statements: Statement[]; outcome: Looked["outcome"]; jobId: string | null } => {
    const key = sameJobKey(posting.company, posting.title);
    if (isAvoided(posting.company, neverShow)) return { statements: [], outcome: "never", jobId: null };
    const job = known.get(posting.sourceId);
    if (job) {
      const { statements, outcome } = knownJob(job, posting, at);
      return {
        statements: [...statements, update("jobs", { seen_at: seenAt }, { id: job.id })],
        outcome,
        jobId: job.id,
      };
    }
    if (!fitsAny(posting, searches)) return { statements: [], outcome: "no_fit", jobId: null };
    const twin = twins.get(key);
    if (twin) return { statements: [], outcome: "same", jobId: twin };
    const id = newId();
    twins.set(key, id);
    added += 1;
    const statements = newJob(id, posting.company, posting, { public_list: list, seen_at: seenAt }, at);
    return { statements, outcome: "new", jobId: id };
  };

  const sorted = once(answer).map((posting) => ({ posting, ...sort(posting) }));
  const looked = sorted.map(({ posting: { sourceId, company, title, place, url }, outcome, jobId }) => ({
    key: sourceId,
    company,
    title,
    place,
    url,
    outcome,
    jobId,
  }));
  await db.batch([
    ...sorted.flatMap(({ statements }) => statements),
    ...(await noted(native, { source: list, asked: [question] }, looked)),
    {
      sql: `insert into list_questions (list, question, asked_at) values (?, ?, ?)
        on conflict (list, question) do update set asked_at = excluded.asked_at`,
      params: [list, question.toLowerCase(), seenAt],
    },
  ]);
  return { added, closed: 0 };
}

/** The questions put to a list before, and when. */
export async function askedBefore(db: Db, list: ListKind): Promise<Map<string, string>> {
  const rows = await db.all<{ question: string; at: string }>(
    "select question, asked_at as at from list_questions where list = ?",
    [list],
  );
  return new Map(rows.map(({ question, at }) => [question, at]));
}

/** Open jobs from a list that it hasn't named since `since`, the longest unseen first. */
export const notSeenSince = (db: Db, list: ListKind, since: Date, most: number) =>
  db.all<{ id: string; url: string }>(
    `select j.id, j.url from jobs j left join applications a on a.job_id = j.id
    where j.public_list = ? and j.closed_at is null and j.skipped_at is null and a.sent_at is null
      and coalesce(j.seen_at, '') < ?
    order by j.seen_at, j.id limit ?`,
    [list, since.toISOString(), most],
  );

/** Notes that a list still has a job, or that it has closed there. */
export function saveStillOpen({ db, now }: Native, jobId: string, open: boolean): Promise<void> {
  const at = now().toISOString();
  return db.batch([update("jobs", open ? { seen_at: at } : { closed_at: at, left_at: at }, { id: jobId })]);
}

/** Closes what is past its closing date, and lets go of what earlier looks noted a week ago. */
export async function clearOut({ db, now }: Native): Promise<{ closed: number }> {
  const at = now().toISOString();
  const past = await db.all<{ id: string }>(
    `select j.id from jobs j left join applications a on a.job_id = j.id
    where j.closed_at is null and j.closes_at <= ? and a.sent_at is null`,
    [at],
  );
  const weekAgo = new Date(now().getTime() - 7 * 86_400_000).toISOString();
  await db.batch([
    ...past.map(({ id }) => update("jobs", { closed_at: at }, { id })),
    { sql: "delete from looked_at where day < ?", params: [weekAgo.slice(0, 10)] },
    { sql: "delete from list_questions where asked_at < ?", params: [weekAgo] },
  ]);
  return { closed: past.length };
}
