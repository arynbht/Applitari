import type { SentState } from "@/domain/applied";
import { fit, type Standing } from "@/domain/standing";
import type { Db } from "./db";

export type ApplicationState = "ready" | "approved" | "filled" | SentState;

export interface Ask {
  id: string;
  jobId: string;
  text: string;
  quote: string;
  skill: string;
  must: number;
  standing: Standing;
  factId: string | null;
  fact: string | null;
  openNumber: string | null;
}

export interface Job {
  id: string;
  company: string;
  title: string;
  place: string;
  url: string;
  payMin: number | null;
  payMax: number | null;
  payCurrency: string;
  /** Pay in the posting's own terms, when it isn't for a year. */
  paySaid: string;
  /** The public list it was found on, or nothing for the company's own page and what was pasted. */
  publicList: string | null;
  state: ApplicationState | null;
  asks: Ask[];
  /** 1 when one of the person's own rules put it first. */
  first?: number;
}

/** A job's asks and how each stands, to be narrowed and ordered. */
export const ASKS = `
  select a.id, a.job_id as jobId, a.text, a.quote, a.skill, a.must, s.standing,
    s.fact_id as factId, f.text as fact, s.open_number as openNumber
  from asks a
  join ask_standing s on s.ask_id = a.id
  left join facts f on f.id = s.fact_id`;

export const JOB_COLUMNS = `j.id, j.company, j.title, j.place, j.url, j.pay_min as payMin, j.pay_max as payMax,
  j.pay_currency as payCurrency, j.pay_said as paySaid, j.public_list as publicList, p.state`;
export const JOBS_AND_APPLICATIONS = "jobs j left join applications p on p.job_id = j.id";

/** Put there by a rule that is still on, and not taken back. */
const PUT_FIRST = `exists (select 1 from own_rule_acts t join own_rules r on r.id = t.rule_id
  where t.job_id = j.id and t.did = 'first' and t.taken_back_at is null and t.problem is null and r.is_on = 1)`;

/**
 * The jobs worth today's hour: read, still open, not yet sent, best fit first, and those with a
 * résumé ready before those without. What the person's own rules put first comes before all of them. One that doesn't add up waits on Jobs until the person takes it
 * up. The one the person has open keeps its place, so nothing swaps it from under their pointer.
 */
export async function todaysJobs(db: Db, most = 5, open: string | null = null): Promise<Job[]> {
  const jobs = await db.all<Omit<Job, "asks">>(`
    select ${JOB_COLUMNS}, ${PUT_FIRST} as first from ${JOBS_AND_APPLICATIONS}
    where j.read_at is not null and j.closed_at is null and j.skipped_at is null
      and coalesce(p.state, 'ready') in ('ready', 'approved', 'filled')
      and exists (select 1 from asks a where a.job_id = j.id)
      and (p.state is not null or not exists (select 1 from doubts d where d.job_id = j.id))
    order by j.found_at desc, j.id`);
  const asks = await db.all<Ask>(`${ASKS} order by a.position`);
  const best = jobs
    .map((job) => ({ ...job, asks: asks.filter((a) => a.jobId === job.id) }))
    .sort(
      (a, b) =>
        (b.first ?? 0) - (a.first ?? 0) ||
        Number(b.state !== null) - Number(a.state !== null) ||
        fit(b.asks.map((x) => x.standing)) - fit(a.asks.map((x) => x.standing)),
    );
  const pushedOut = best.slice(most).filter((job) => job.id === open);
  return [...best.slice(0, most - pushedOut.length), ...pushedOut];
}

/** Whether the person has put in any proof yet. Nothing else works before that. */
export async function hasProof(db: Db): Promise<boolean> {
  return (await db.all("select 1 from facts where retired_at is null limit 1")).length > 0;
}

export interface Gap {
  skill: string;
  jobs: number;
  hasGuide: number;
}

/** What the open jobs ask for that the person can't show yet, most wanted first. */
export function gaps(db: Db): Promise<Gap[]> {
  return db.all<Gap>(`
    select a.skill, count(distinct a.job_id) as jobs,
      exists (select 1 from guides g where g.skill = a.skill) as hasGuide
    from asks a join ask_standing s on s.ask_id = a.id join jobs j on j.id = a.job_id
    where s.standing = 'gap' and a.skill <> '' and j.closed_at is null and j.skipped_at is null
    group by a.skill order by jobs desc, a.skill`);
}

export interface GuideStart {
  skill: string;
  read: string | null;
  practise: string | null;
  make: string;
}

/** The first thing to read, practise and make, for each skill with a guide. */
export function guideStarts(db: Db): Promise<GuideStart[]> {
  const first = (kind: string) =>
    `(select text from guide_steps s where s.skill = g.skill and s.kind = '${kind}' order by week, position limit 1)`;
  return db.all<GuideStart>(
    `select g.skill, ${first("read")} as read, ${first("practise")} as practise, g.project as make from guides g`,
  );
}
