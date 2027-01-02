import { followedBoards, unfollowedBoardsWithOpenJobs } from "@/data/boards";
import type { Db } from "@/data/db";
import { noteDoubts } from "@/data/doubts";
import { failedOn, givenUpOn, noteFailedReads } from "@/data/failed-reads";
import { clearOut } from "@/data/found";
import { prepareApplication } from "@/data/prepare";
import { everySearch, savedSearches } from "@/data/searches";
import { startNow } from "@/data/start";
import { todaysJobs, type Job } from "@/data/today";
import { fitsAny, isAvoided, skillsNamed } from "@/domain/rules";
import type { Native } from "@/native/native";
import { BadAnswer } from "./ask";
import { checkBoard, NotSaved } from "./boards";
import { isUsageLimit, limitReached, said } from "./limit";
import { checkLists } from "./lists";
import { runOwnRules, wholeShare, type Share } from "./own-rules";
import { readPosting } from "./read-posting";

const STARTS_AT_HOUR = 6;
const MOST_READ = 10;
const MOST_PREPARED = 5;
const TRY_AGAIN_MS = 60 * 60 * 1000;
const KEY = "last_morning";

/** What the last look did. */
export interface Morning {
  when: string;
  found: number;
  closed: number;
  read: number;
  prepared: number;
  /** How many things the person's own rules did, if any. */
  byRules?: number;
  problems: string[];
  /** Nothing could be reached, so the same day tries again. */
  unreached?: boolean;
}

export async function lastMorning(db: Db): Promise<Morning | null> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [KEY]);
  return row ? (JSON.parse(row.value) as Morning) : null;
}

function keep({ db }: Native, done: Morning): Promise<void> {
  return db.batch([
    {
      sql: `insert into settings (key, value) values (?, ?)
        on conflict (key) do update set value = excluded.value`,
      params: [KEY, JSON.stringify(done)],
    },
  ]);
}

/** Notes what went wrong. One cause, such as no connection, stops everything and is said once. */
function noteIn(done: Morning) {
  const causes = new Set<string>();
  return (company: string, error: unknown) => {
    if (!causes.has(said(error))) done.problems.push(`${company}: ${said(error)}`);
    causes.add(said(error));
  };
}

async function checkBoards(native: Native, done: Morning, saved: () => Promise<void>) {
  const note = noteIn(done);
  const boards = await followedBoards(native.db);
  let failed = 0;
  for (const board of boards) {
    try {
      const { added, closed } = await checkBoard(native, board);
      done.found += added;
      done.closed += closed;
    } catch (error) {
      note(board.company, error);
      failed += 1;
    }
    if (failed === boards.length) done.unreached = true;
    await saved();
  }
}

/**
 * So their jobs still close. Nobody follows them, so a page that can't be reached isn't the
 * person's problem. Jobs that can't be saved are.
 */
async function checkUnfollowedBoards(native: Native, done: Morning, saved: () => Promise<void>) {
  const note = noteIn(done);
  for (const board of await unfollowedBoardsWithOpenJobs(native)) {
    // `checkBoard` notes what went wrong on the board itself.
    const checked = await checkBoard(native, board).catch((error: unknown) => {
      if (error instanceof NotSaved) note(board.company, error);
      return null;
    });
    done.closed += checked?.closed ?? 0;
    await saved();
  }
}

async function checkPublicLists(native: Native, done: Morning, saved: () => Promise<void>) {
  for (const { name, tried, reached, added, closed, problem } of await checkLists(native)) {
    if (!tried) continue;
    done.found += added;
    done.closed += closed;
    if (problem) done.problems.push(problem.includes(name) ? problem : `${name}: ${problem}`);
    if (reached) delete done.unreached;
    else if ((await followedBoards(native.db)).length === 0) done.unreached = true;
    await saved();
  }
}

interface UnreadJob {
  id: string;
  company: string;
  title: string;
  place: string;
  remote: number;
  payMin: number | null;
  payMax: number | null;
  payCurrency: string;
  posting: string;
  /** 1 when the person pasted it, so they want it whatever they search for. */
  pasted: number;
}

/**
 * The unread jobs that fit a search or that the person pasted, the likeliest first: those that
 * never failed to be read, then those that name the most of the person's own skills, then the
 * newest. One that doesn't add up waits for the person to look at it.
 */
async function jobsToRead(db: Db): Promise<UnreadJob[]> {
  const unread = await db.all<UnreadJob>(
    `select id, company, title, place, remote, pay_min as payMin, pay_max as payMax,
      pay_currency as payCurrency, posting, source_id is null and posting <> '' as pasted
    from jobs j where read_at is null and closed_at is null and skipped_at is null
      and not exists (select 1 from doubts d where d.job_id = j.id)
      and not exists (select 1 from applications a where a.job_id = j.id and a.sent_at is not null)
    order by found_at desc, id`,
  );
  const searches = await savedSearches(db);
  const { neverShow } = await everySearch(db);
  const skills = await db.all<{ skill: string }>(
    "select distinct s.skill from fact_skills s join facts f on f.id = s.fact_id where f.retired_at is null",
  );
  const own = skills.map((row) => row.skill);
  const givenUp = await givenUpOn(db);
  const failed = await failedOn(db);
  return unread
    .filter((job) => !givenUp.has(job.id))
    .filter((job) => job.pasted === 1 || fitsAny({ ...job, remote: job.remote === 1 }, searches))
    .filter((job) => !isAvoided(job.company, neverShow))
    .map((job) => ({ job, named: skillsNamed(job.posting, own) }))
    .sort((a, b) => Number(failed.has(a.job.id)) - Number(failed.has(b.job.id)) || b.named - a.named)
    .map(({ job }) => job)
    .slice(0, MOST_READ);
}

/** Ten postings take minutes, and the person may have read or skipped one meanwhile. */
async function stillUnread(db: Db, id: string): Promise<boolean> {
  const rows = await db.all("select 1 from jobs where id = ? and read_at is null and skipped_at is null", [id]);
  return rows.length > 0;
}

async function readNewJobs(native: Native, done: Morning, saved: () => Promise<void>) {
  const note = noteIn(done);
  const blamed: string[] = [];
  // Failed for no clear reason: the posting's fault only if a later one is read.
  let unsure: string[] = [];
  for (const job of await jobsToRead(native.db)) {
    if (await limitReached(native)) break;
    if (!(await stillUnread(native.db, job.id))) continue;
    try {
      await readPosting(native, job.id);
      done.read += 1;
      blamed.push(...unsure);
      unsure = [];
    } catch (error) {
      note(job.company, error);
      if (error instanceof BadAnswer) blamed.push(job.id);
      else if (!isUsageLimit(error)) unsure.push(job.id);
    }
    await saved();
  }
  // One that fails alone behind others that were read, and did so before, is the posting's fault too.
  const before = await failedOn(native.db);
  if (done.read > 0 && unsure.length === 1) blamed.push(...unsure.filter((id) => before.has(id)));
  await noteFailedReads(native, blamed);
}

/** The best fits that have no résumé yet. */
async function jobsToPrepare(db: Db): Promise<Job[]> {
  const facts = await db.all("select 1 from facts where retired_at is null limit 1");
  if (facts.length === 0) return [];
  const made = await db.all<{ jobId: string }>(`select job_id as jobId from resumes
    union select job_id from own_rule_acts where did in ('resume', 'answers') and taken_back_at is not null`);
  const has = new Set(made.map((r) => r.jobId));
  const jobs = await todaysJobs(db, Infinity);
  return jobs.filter((job) => !has.has(job.id)).slice(0, MOST_PREPARED);
}

async function prepareBest(native: Native, done: Morning, saved: () => Promise<void>) {
  for (const job of await jobsToPrepare(native.db)) {
    try {
      await prepareApplication(native, job.id);
      done.prepared += 1;
    } catch (error) {
      done.problems.push(`${job.company}: ${said(error)}`);
    }
    await saved();
  }
}

/** The person's own rules. They run before the reading, and again once it is known what jobs ask for. */
async function applyRules(native: Native, done: Morning, share: Share, saved: () => Promise<void>) {
  const { did, problems } = await runOwnRules(native, share, saved);
  if (did > 0) done.byRules = (done.byRules ?? 0) + did;
  done.problems.push(...problems.filter((problem) => !done.problems.includes(problem)));
  if (did > 0 || problems.length > 0) await saved();
}

/** Saved from the start and after each step, so a look cut short isn't done twice in a day. */
async function look(native: Native, changed: () => void): Promise<void> {
  const done: Morning = { when: native.now().toISOString(), found: 0, closed: 0, read: 0, prepared: 0, problems: [] };
  const saved = async () => {
    await keep(native, done);
    changed();
  };
  const share = wholeShare();
  await keep(native, done);
  try {
    done.closed += (await clearOut(native)).closed;
    await checkBoards(native, done, saved);
    await checkUnfollowedBoards(native, done, saved);
    await checkPublicLists(native, done, saved);
    await noteDoubts(native);
    await applyRules(native, done, share, saved);
    await readNewJobs(native, done, saved);
    await applyRules(native, done, share, saved);
    await prepareBest(native, done, saved);
  } catch (error) {
    done.problems.push(said(error));
    await saved();
  }
}

const running = new WeakMap<Native, Promise<void>>();

/** Checks, reads and prepares now. While a look is under way, asking again waits for that one. */
export function lookNow(native: Native, changed: () => void = () => undefined): Promise<void> {
  const underWay = running.get(native);
  if (underWay) return underWay;
  const started = look(native, changed).finally(() => running.delete(native));
  running.set(native, started);
  return started;
}

async function isDue({ db, now }: Native): Promise<boolean> {
  const sixToday = new Date(now());
  sixToday.setHours(STARTS_AT_HOUR, 0, 0, 0);
  if (now() < sixToday) return false;
  const last = await lastMorning(db);
  if (!last || new Date(last.when) < sixToday) return true;
  return last.unreached === true && now().getTime() - new Date(last.when).getTime() >= TRY_AGAIN_MS;
}

/**
 * The once-a-day look, at the first call after six, and hourly while nothing can be reached. It
 * waits while someone new is still setting up, or the day's look would be over before there was
 * anything to look for. It never approves or sends anything, and skips only what the person's own
 * rules say. Says whether it looked.
 */
export async function morning(native: Native, changed?: () => void): Promise<boolean> {
  if (!(await isDue(native)) || (await startNow(native.db)).leading) return false;
  await lookNow(native, changed);
  return true;
}
