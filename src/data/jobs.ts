import { tally, type Standing } from "@/domain/standing";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db, type Statement } from "./db";
import type { Ask, Job } from "./today";

/** The same limit as the database's. */
const LONGEST_POSTING = 60_000;

/**
 * A match needs a fact, so "none of my facts answers this" is kept in settings, one key for each
 * job and quote.
 */
const NONE_CHOSEN = "no_match:";
/** That key for one ask, from NONE_CHOSEN and the ask's row. */
const KEY_OF_ASK = "? || job_id || ':' || quote";

const JOB_COLUMNS = `j.id, j.company, j.title, j.place, j.url, j.pay_min as payMin, j.pay_max as payMax, p.state`;
const JOBS_AND_APPLICATIONS = "jobs j left join applications p on p.job_id = j.id";

export async function jobById(db: Db, id: string): Promise<(Job & { posting: string }) | null> {
  const [job] = await db.all<Omit<Job, "asks"> & { posting: string }>(
    `select ${JOB_COLUMNS}, j.posting from ${JOBS_AND_APPLICATIONS} where j.id = ?`,
    [id],
  );
  if (!job) return null;
  const asks = await db.all<Ask>(
    `select a.id, a.job_id as jobId, a.text, a.quote, a.skill, a.must, s.standing,
      s.fact_id as factId, f.text as fact, s.open_number as openNumber
    from asks a
    join ask_standing s on s.ask_id = a.id
    left join facts f on f.id = s.fact_id
    where a.job_id = ? order by a.position`,
    [id],
  );
  return { ...job, asks };
}

type ListedJob = Omit<Job, "asks"> & { counts: Record<Standing, number> };

/** Every job, newest first, with how many of its asks stand each way. */
export async function listJobs(db: Db): Promise<ListedJob[]> {
  const jobs = await db.all<Omit<Job, "asks">>(
    `select ${JOB_COLUMNS} from ${JOBS_AND_APPLICATIONS} order by j.found_at desc, j.id`,
  );
  const asks = await db.all<{ jobId: string; standing: Standing }>(
    "select job_id as jobId, standing from ask_standing",
  );
  return jobs.map((job) => ({ ...job, counts: tally(asks.filter((a) => a.jobId === job.id).map((a) => a.standing)) }));
}

interface Pasted {
  company: string;
  title: string;
  place: string;
  url: string;
  posting: string;
}

function webAddress(typed: string): string {
  const bare = typed.trim().replace(/^https?:\/\//i, "");
  if (/^[a-z][\w+.-]*:(?!\d)/i.test(bare)) throw new Error("Use a web address that starts with https://.");
  return bare && `https://${bare}`;
}

/** Saves a posting the person pasted, still to be read. Gives back its id. */
export async function addPasted({ db, now }: Native, pasted: Pasted): Promise<string> {
  const company = pasted.company.trim();
  const title = pasted.title.trim();
  const posting = pasted.posting.trim();
  if (!company) throw new Error("Say which company it is.");
  if (!title) throw new Error("Say what the job is called.");
  if (!posting) throw new Error("Paste the posting.");
  if (posting.length > LONGEST_POSTING) throw new Error("That is too long for a posting. Paste only the posting.");
  const id = newId();
  await db.batch([
    insert("jobs", {
      id,
      company,
      title,
      posting,
      place: pasted.place.trim(),
      url: webAddress(pasted.url),
      found_at: now().toISOString(),
    }),
  ]);
  return id;
}

/** The person's own answer to which fact shows an ask, or that none does. */
export async function chooseFact({ db }: Native, askId: string, factId: string | null): Promise<void> {
  const [ask] = await db.all("select 1 from asks where id = ?", [askId]);
  if (!ask) throw new Error("That requirement has changed. Open the job again.");
  if (factId === null) {
    await db.batch([
      { sql: "delete from matches where ask_id = ?", params: [askId] },
      {
        sql: `insert into settings (key, value) select ${KEY_OF_ASK}, 'true' from asks where id = ?
          on conflict (key) do nothing`,
        params: [NONE_CHOSEN, askId],
      },
    ]);
    return;
  }
  const [fact] = await db.all("select 1 from facts where id = ? and retired_at is null", [factId]);
  if (!fact) throw new Error("That fact isn’t in your proof any more.");
  await db.batch([
    {
      sql: `delete from settings where key = (select ${KEY_OF_ASK} from asks where id = ?)`,
      params: [NONE_CHOSEN, askId],
    },
    {
      sql: `insert into matches (ask_id, fact_id, chosen_by) values (?, ?, 'you')
        on conflict (ask_id) do update set fact_id = excluded.fact_id, chosen_by = 'you'`,
      params: [askId, factId],
    },
  ]);
}

/** An ask as it was read from a posting, with the fact that answers it. */
export interface ReadAsk {
  text: string;
  quote: string;
  skill: string;
  must: boolean;
  factId: string | null;
}

/** The same requirement, though a second reading may cut its quote longer or shorter. */
const overlap = (a: string, b: string) => a.includes(b) || b.includes(a);

/**
 * Lays what the person chose over a new reading. An ask they chose a fact for stays, even when the
 * new reading leaves it out, as long as the posting still says it.
 */
async function withChoices(db: Db, jobId: string, read: ReadAsk[]): Promise<(ReadAsk & { yours: boolean })[]> {
  const chosen = await db.all<ReadAsk>(
    `select a.text, a.quote, a.skill, a.must, m.fact_id as factId
    from asks a join matches m on m.ask_id = a.id join facts f on f.id = m.fact_id
    where a.job_id = ? and m.chosen_by = 'you' and f.retired_at is null order by a.position`,
    [jobId],
  );
  const prefix = `${NONE_CHOSEN}${jobId}:`;
  const none = await db.all<{ quote: string }>(
    "select substr(key, length(?) + 1) as quote from settings where instr(key, ?) = 1",
    [prefix, prefix],
  );

  const waiting = new Set(chosen);
  const take = (quote: string) => {
    const left = [...waiting];
    const same =
      left.find((c) => c.quote === quote) ??
      left.find((c) => overlap(c.quote, quote) && !read.some((r) => r.quote === c.quote));
    if (same) waiting.delete(same);
    return same;
  };
  const asks = read.map((ask) => {
    const mine = take(ask.quote);
    if (mine) return { ...ask, factId: mine.factId, yours: true };
    if (none.some((n) => overlap(n.quote, ask.quote))) return { ...ask, factId: null, yours: true };
    return { ...ask, yours: false };
  });
  const [job] = await db.all<{ posting: string }>("select posting from jobs where id = ?", [jobId]);
  const stillQuoted = [...waiting].filter((ask) => job!.posting.includes(ask.quote));
  return [...asks, ...stillQuoted.map((ask) => ({ ...ask, yours: true }))];
}

function askRows(jobId: string) {
  return ({ factId, yours, ...ask }: ReadAsk & { yours: boolean }, i: number): Statement[] => {
    const id = newId();
    const row = insert("asks", { ...ask, id, job_id: jobId, position: i + 1 });
    if (factId === null) return [row];
    return [row, insert("matches", { ask_id: id, fact_id: factId, chosen_by: yours ? "you" : "claude" })];
  };
}

/** Saves a reading of a job's posting over the last one, all of it or none of it. */
export async function saveReading({ db, now }: Native, jobId: string, read: ReadAsk[]): Promise<void> {
  const asks = await withChoices(db, jobId, read);
  await db.batch([
    { sql: "delete from asks where job_id = ?", params: [jobId] },
    ...asks.flatMap(askRows(jobId)),
    update("jobs", { read_at: now().toISOString() }, { id: jobId }),
  ]);
}
