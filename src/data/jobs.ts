import type { Doubt } from "@/domain/doubts";
import { saysRemote } from "@/domain/posting";
import { fit, tally, type Standing } from "@/domain/standing";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db, type Statement } from "./db";
import { doubtsByJob, noteDoubts, returnsByJob } from "./doubts";
import { ASKS, JOB_COLUMNS, JOBS_AND_APPLICATIONS, type Ask, type Job } from "./today";

/** The same limit as the database's. */
const LONGEST_POSTING = 60_000;

/**
 * A match needs a fact, so "none of my facts answers this" is kept in settings, one key for each
 * ask of a job. One quote can hold several asks, so the key has the skill and text too.
 */
const NONE_CHOSEN = "no_match:";
/** That key for one ask, from NONE_CHOSEN and the ask's row. */
const KEY_OF_ASK = "? || job_id || ':' || json_array(quote, skill, text)";

/** What Jobs shows of a job on top of what Today does. */
const COLUMNS_WITH_ORIGIN = `${JOB_COLUMNS}, j.source_id is not null as listed, j.seen_at as seenAt, j.first_posted_at as firstPostedAt`;

/** Where a job was found, and what there is to say about whether it adds up. */
interface Origin {
  /** Found by a look, not pasted by the person. */
  listed: number;
  /** When a public list last named it. */
  seenAt: string | null;
  firstPostedAt: string | null;
  /** The days it was seen to come back after it had left. */
  returns: string[];
  /** Why it doesn't add up, if anything. */
  doubts: Doubt[];
}

/** A job with its posting, and whether it was read, skipped or has closed. */
type OpenedJob = Job &
  Origin & {
    posting: string;
    read: number;
    skipped: number;
    closed: number;
    /** Why one of the person's rules skipped it, in their words. */
    skippedWhy: string;
    updatedAt: string | null;
    closesAt: string | null;
  };

export async function jobById(db: Db, id: string): Promise<OpenedJob | null> {
  const [job] = await db.all<Omit<OpenedJob, "asks" | "returns" | "doubts">>(
    `select ${COLUMNS_WITH_ORIGIN}, j.posting, j.read_at is not null as read, j.skipped_at is not null as skipped,
      j.skipped_why as skippedWhy, j.closed_at is not null as closed, j.updated_at as updatedAt, j.closes_at as closesAt
    from ${JOBS_AND_APPLICATIONS} where j.id = ?`,
    [id],
  );
  if (!job) return null;
  const asks = await db.all<Ask>(`${ASKS} where a.job_id = ? order by a.position`, [id]);
  const [returns, doubts] = [await returnsByJob(db), await doubtsByJob(db)];
  return { ...job, asks, returns: returns.get(id) ?? [], doubts: doubts.get(id) ?? [] };
}

export interface ListedJob extends Omit<Job, "asks">, Origin {
  /** What it asks for, in the posting's order. */
  asks: { text: string; standing: Standing }[];
  /** How each ask stands, in the posting's order. */
  standings: Standing[];
  counts: Record<Standing, number>;
  read: number;
  skipped: number;
  closed: number;
  remote: number;
}

/**
 * Every job not applied to yet that is open, or that closed with a yes on it, with how its asks
 * stand: newest first, and the best match first among those that came in together.
 */
export async function listJobs(db: Db): Promise<ListedJob[]> {
  const jobs = await db.all<
    Omit<ListedJob, "asks" | "standings" | "counts" | "returns" | "doubts"> & { found: string }
  >(
    `select ${COLUMNS_WITH_ORIGIN}, j.read_at is not null as read, j.skipped_at is not null as skipped,
      j.closed_at is not null as closed, j.remote, j.found_at as found
    from ${JOBS_AND_APPLICATIONS}
    where p.sent_at is null and (j.closed_at is null or p.state in ('approved', 'filled'))
    order by j.found_at desc, j.id`,
  );
  const asks = await db.all<{ jobId: string; text: string; standing: Standing }>(
    "select s.job_id as jobId, a.text, s.standing from ask_standing s join asks a on a.id = s.ask_id order by a.position",
  );
  const [returns, doubts] = [await returnsByJob(db), await doubtsByJob(db)];
  return jobs
    .map((job) => {
      const own = asks.filter((a) => a.jobId === job.id).map(({ text, standing }) => ({ text, standing }));
      const standings = own.map((a) => a.standing);
      return {
        ...job,
        asks: own,
        standings,
        counts: tally(standings),
        returns: returns.get(job.id) ?? [],
        doubts: doubts.get(job.id) ?? [],
      };
    })
    .sort((a, b) => b.found.localeCompare(a.found) || fit(b.standings) - fit(a.standings));
}

interface Pasted {
  company: string;
  title: string;
  place: string;
  url: string;
  posting: string;
}

export function webAddress(typed: string): string {
  const bare = typed.trim().replace(/^https?:\/\//i, "");
  if (/^[a-z][\w+.-]*:(?!\d)/i.test(bare)) throw new Error("Use a web address that starts with https://.");
  return bare && `https://${bare}`;
}

/** Saves a posting the person pasted, still to be read. Gives back its id. */
export async function addPasted(native: Native, pasted: Pasted): Promise<string> {
  const company = pasted.company.trim();
  const title = pasted.title.trim();
  const posting = pasted.posting.trim();
  if (!company) throw new Error("Say which company it is.");
  if (!title) throw new Error("Say what the job is called.");
  if (!posting) throw new Error("Paste the posting.");
  if (posting.length > LONGEST_POSTING) throw new Error("That is too long for a posting. Paste only the posting.");
  const id = newId();
  await native.db.batch([
    insert("jobs", {
      id,
      company,
      title,
      posting,
      place: pasted.place.trim(),
      remote: saysRemote(pasted.place),
      url: webAddress(pasted.url),
      found_at: native.now().toISOString(),
    }),
  ]);
  await noteDoubts(native);
  return id;
}

/** Undoes a skip, so the job is offered again. */
export function bringBack({ db }: Native, jobId: string): Promise<void> {
  return db.batch([update("jobs", { skipped_at: null, skipped_by: null, skipped_why: "" }, { id: jobId })]);
}

function keepNone(askId: string): Statement {
  return {
    sql: `insert into settings (key, value) select ${KEY_OF_ASK}, 'true' from asks where id = ?
      on conflict (key) do nothing`,
    params: [NONE_CHOSEN, askId],
  };
}

/** The person's own answer to which fact shows an ask, or that none does. */
export async function chooseFact({ db }: Native, askId: string, factId: string | null): Promise<void> {
  const [ask] = await db.all("select 1 from asks where id = ?", [askId]);
  if (!ask) throw new Error("That requirement has changed. Open the job again.");
  if (factId === null) {
    await db.batch([{ sql: "delete from matches where ask_id = ?", params: [askId] }, keepNone(askId)]);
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

/** What tells one ask of a posting from another. */
type Asked = Pick<ReadAsk, "quote" | "skill" | "text">;

/** An ask the person answered themselves. `noneKey` is where an answer of none is kept. */
type Choice = Asked & Pick<ReadAsk, "must" | "factId"> & { noneKey?: string };

type Laid = ReadAsk & { yours: boolean };

/** A second reading may cut a quote longer or shorter. */
const sameQuote = (a: Asked, b: Asked) => a.quote.includes(b.quote) || b.quote.includes(a.quote);
const sameText = (a: Asked, b: Asked) => a.text === b.text;
const sameSkill = (a: Asked, b: Asked) => a.skill !== "" && a.skill.toLowerCase() === b.skill.toLowerCase();
const anyAsk = () => true;

/**
 * Finds which ask of a new reading each choice was made for: the one with its text, else with its
 * skill, else the only one its quote can mean. A choice that could be for several is given to none.
 */
function pairChoices(choices: Choice[], read: ReadAsk[], before: Asked[]): Map<ReadAsk, Choice> {
  const pairs = new Map<ReadAsk, Choice>();
  for (const alike of [sameText, sameSkill, anyAsk]) {
    const only = (asks: Asked[], of: Asked) => asks.filter((a) => sameQuote(a, of) && alike(a, of)).length === 1;
    for (const choice of choices) {
      if ([...pairs.values()].includes(choice)) continue;
      const found = read.find((r) => !pairs.has(r) && sameQuote(r, choice) && alike(r, choice));
      if (!found || !only(read, choice) || !only(before, found)) continue;
      const otherSkill = found.skill && choice.skill && !sameSkill(found, choice);
      if (alike === anyAsk && otherSkill) continue;
      pairs.set(found, choice);
    }
  }
  return pairs;
}

/** What the person chose for a job's asks: a fact, or that none of their facts answers. */
async function choicesFor(db: Db, jobId: string): Promise<Choice[]> {
  const facts = await db.all<Choice>(
    `select a.text, a.quote, a.skill, a.must, m.fact_id as factId
    from asks a join matches m on m.ask_id = a.id join facts f on f.id = m.fact_id
    where a.job_id = ? and m.chosen_by = 'you' and f.retired_at is null order by a.position`,
    [jobId],
  );
  const prefix = `${NONE_CHOSEN}${jobId}:`;
  const none = await db.all<{ noneKey: string; ask: string }>(
    "select key as noneKey, substr(key, length(?) + 1) as ask from settings where instr(key, ?) = 1",
    [prefix, prefix],
  );
  return [
    ...facts,
    ...none.map(({ noneKey, ask }) => {
      const [quote, skill, text] = JSON.parse(ask) as [string, string, string];
      return { quote, skill, text, must: false, factId: null, noneKey };
    }),
  ];
}

/** Every ask the job is known to have had, each one once. */
async function asksBefore(db: Db, jobId: string, choices: Choice[]): Promise<Asked[]> {
  const rows = await db.all<Asked>("select quote, skill, text from asks where job_id = ?", [jobId]);
  return [...new Map([...rows, ...choices].map((a) => [JSON.stringify([a.quote, a.text]), a])).values()];
}

/**
 * Lays what the person chose over a new reading. An ask they chose a fact for stays, even when the
 * new reading leaves it out, as long as the posting still says it. `movedKeys` are the answers of
 * none that now belong to an ask of the new reading.
 */
async function withChoices(db: Db, jobId: string, read: ReadAsk[]): Promise<{ asks: Laid[]; movedKeys: string[] }> {
  const choices = await choicesFor(db, jobId);
  const pairs = pairChoices(choices, read, await asksBefore(db, jobId, choices));
  const asks = read.map((ask) => {
    const mine = pairs.get(ask);
    return mine ? { ...ask, factId: mine.factId, yours: true } : { ...ask, yours: false };
  });
  const paired = [...pairs.values()];
  const [job] = await db.all<{ posting: string }>("select posting from jobs where id = ?", [jobId]);
  const stillQuoted = choices.filter((c) => c.factId !== null && !paired.includes(c) && job!.posting.includes(c.quote));
  return {
    asks: [...asks, ...stillQuoted.map((ask) => ({ ...ask, yours: true }))],
    movedKeys: paired.flatMap((c) => c.noneKey ?? []),
  };
}

function askRows(jobId: string) {
  return ({ factId, yours, ...ask }: Laid, i: number): Statement[] => {
    const id = newId();
    const row = insert("asks", { ...ask, id, job_id: jobId, position: i + 1 });
    if (factId !== null) {
      return [row, insert("matches", { ask_id: id, fact_id: factId, chosen_by: yours ? "you" : "claude" })];
    }
    return yours ? [row, keepNone(id)] : [row];
  };
}

/** Saves a reading of a job's posting over the last one, all of it or none of it. */
export async function saveReading({ db, now }: Native, jobId: string, read: ReadAsk[]): Promise<void> {
  const { asks, movedKeys } = await withChoices(db, jobId, read);
  await db.batch([
    { sql: "delete from asks where job_id = ?", params: [jobId] },
    ...movedKeys.map((key) => ({ sql: "delete from settings where key = ?", params: [key] })),
    ...asks.flatMap(askRows(jobId)),
    update("jobs", { read_at: now().toISOString() }, { id: jobId }),
  ]);
}
