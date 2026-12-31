import { prepareAnswers } from "@/data/answers";
import { followedBoards, savedRules } from "@/data/boards";
import type { Db } from "@/data/db";
import { makeResume } from "@/data/resumes";
import { todaysJobs, type Job } from "@/data/today";
import type { Posting } from "@/domain/posting";
import { fits } from "@/domain/rules";
import type { Native } from "@/native/native";
import { checkBoard } from "./boards";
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
  problems: string[];
  /** No board could be reached, so the same day tries again. */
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

const said = (error: unknown) => (error instanceof Error ? error.message : String(error));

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

type UnreadJob = Omit<Posting, "remote"> & { id: string; company: string };

/** The newest unread jobs that fit the person's rules. */
async function jobsToRead(db: Db): Promise<UnreadJob[]> {
  const unread = await db.all<UnreadJob>(
    `select id, company, title, place, url, posting as text, pay_min as payMin, pay_max as payMax,
      coalesce(source_id, '') as sourceId
    from jobs where read_at is null and closed_at is null and skipped_at is null
    order by found_at desc, id`,
  );
  const rules = await savedRules(db);
  return unread
    .filter((job) => fits({ ...job, remote: /\bremote\b/i.test(job.place) }, job.company, rules))
    .slice(0, MOST_READ);
}

/** Ten postings take minutes, and the person may have read or skipped one meanwhile. */
async function stillUnread(db: Db, id: string): Promise<boolean> {
  const rows = await db.all("select 1 from jobs where id = ? and read_at is null and skipped_at is null", [id]);
  return rows.length > 0;
}

/** Whether Claude has done the day's share, counted the way `ask` counts it. */
async function limitReached({ db, now }: Native): Promise<boolean> {
  const [row] = await db.all<{ reached: number }>(
    `select (select count(*) from claude_runs where day = ?)
      >= (select cast(value as integer) from settings where key = 'daily_limit') as reached`,
    [now().toISOString().slice(0, 10)],
  );
  return row!.reached === 1;
}

async function readNewJobs(native: Native, done: Morning, saved: () => Promise<void>) {
  const note = noteIn(done);
  for (const job of await jobsToRead(native.db)) {
    if (await limitReached(native)) return;
    if (!(await stillUnread(native.db, job.id))) continue;
    try {
      await readPosting(native, job.id);
      done.read += 1;
    } catch (error) {
      note(job.company, error);
    }
    await saved();
  }
}

/** The best fits that have no résumé yet. */
async function jobsToPrepare(db: Db): Promise<Job[]> {
  const facts = await db.all("select 1 from facts where retired_at is null limit 1");
  if (facts.length === 0) return [];
  const made = await db.all<{ jobId: string }>("select job_id as jobId from resumes");
  const has = new Set(made.map((r) => r.jobId));
  const jobs = await todaysJobs(db, Infinity);
  return jobs.filter((job) => !has.has(job.id)).slice(0, MOST_PREPARED);
}

async function prepareBest(native: Native, done: Morning, saved: () => Promise<void>) {
  for (const job of await jobsToPrepare(native.db)) {
    try {
      await makeResume(native, job.id);
      await prepareAnswers(native, job.id);
      done.prepared += 1;
    } catch (error) {
      done.problems.push(`${job.company}: ${said(error)}`);
    }
    await saved();
  }
}

/** Saved from the start and after each step, so a look cut short isn't done twice in a day. */
async function look(native: Native, changed: () => void): Promise<void> {
  const done: Morning = { when: native.now().toISOString(), found: 0, closed: 0, read: 0, prepared: 0, problems: [] };
  const saved = async () => {
    await keep(native, done);
    changed();
  };
  await keep(native, done);
  try {
    await checkBoards(native, done, saved);
    await readNewJobs(native, done, saved);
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
 * The once-a-day look, at the first call after six, and hourly while no board can be
 * reached. It never approves, sends or skips anything.
 * Says whether it looked.
 */
export async function morning(native: Native, changed?: () => void): Promise<boolean> {
  if (!(await isDue(native))) return false;
  await lookNow(native, changed);
  return true;
}
