import { isSo, checkedRule, type Deed, type RuledJob, type RuleDraft } from "@/domain/own-rules";
import { questionKey, isPrivate, isUnsure } from "@/domain/questions";
import type { Native } from "@/native/native";
import { skipped } from "./applications";
import { insert, newId, update, type Db, type Statement } from "./db";
import { givenUpOn } from "./failed-reads";
import { savedSearches } from "./searches";
import { sentJobs } from "./sent";

/** Almost every form asks this one. */
const WHY_HERE = "Why do you want to work here?";
const MOST_OFTEN_ASKED = 2;
const MOST_TRIES = 2;
const LATELY = 20;

export interface OwnRule extends RuleDraft {
  id: string;
  on: boolean;
  since: string;
}

/** One thing a rule did to one job, or couldn't. */
export interface Act {
  jobId: string;
  company: string;
  title: string;
  did: Deed;
  at: string;
  problem: string | null;
  takenBack: number;
  /** Whether it can still be undone. */
  canTakeBack: number;
}

export async function ownRules(db: Db): Promise<OwnRule[]> {
  const rows = await db.all<Omit<OwnRule, "on"> & { isOn: number }>(
    `select id, when_it as "when", about, days, do_it as deed, reason, is_on as isOn, created_at as since
    from own_rules order by rowid`,
  );
  return rows.map(({ isOn, ...rule }) => ({ ...rule, on: isOn === 1 }));
}

/** What a rule did lately, the latest first. */
export function actsOf(db: Db, ruleId: string): Promise<Act[]> {
  return db.all<Act>(
    `select t.job_id as jobId, j.company, j.title, t.did, t.at, t.problem, t.taken_back_at is not null as takenBack,
      t.taken_back_at is null and t.problem is null and case t.did
        when 'read' then 0
        when 'skip' then j.skipped_by is 'rule'
        when 'first' then a.sent_at is null
        when 'follow_up' then a.state = 'sent'
        else a.state is 'ready'
      end as canTakeBack
    from own_rule_acts t join jobs j on j.id = t.job_id left join applications a on a.job_id = t.job_id
    where t.rule_id = ? order by t.at desc, j.company limit ?`,
    [ruleId, LATELY],
  );
}

/** Adds a rule, or changes one. What it did already stays done, and isn't done again. */
export async function saveRule({ db, now }: Native, draft: RuleDraft, id: string | null): Promise<void> {
  const { when, about, days, deed, reason } = checkedRule(draft);
  const row = { when_it: when, about, days, do_it: deed, reason };
  await db.batch([
    id === null
      ? insert("own_rules", { id: newId(), ...row, created_at: now().toISOString() })
      : update("own_rules", row, { id }),
  ]);
}

export const turnRule = ({ db }: Native, id: string, on: boolean): Promise<void> =>
  db.batch([update("own_rules", { is_on: on }, { id })]);

/** Removes a rule and what it noted. What it did to a job stays as it is. */
export const removeRule = ({ db }: Native, id: string): Promise<void> =>
  db.batch([{ sql: "delete from own_rules where id = ?", params: [id] }]);

/** A job a rule has something to do for. */
export interface RuleJob {
  jobId: string;
  company: string;
  title: string;
  /** Whether its posting was read, and whether it has a résumé. */
  read: boolean;
  made: boolean;
}

type Candidate = Omit<RuledJob, "remote"> & {
  jobId: string;
  remote: number;
  read: number;
  made: number;
  doubtful: number;
};

/** Open jobs with no yes on them, or just the one, without the postings when nobody looks into those. */
function candidates(db: Db, withPostings: boolean, only?: string): Promise<Candidate[]> {
  return db.all<Candidate>(
    `select j.id as jobId, j.company, j.title, j.place, j.remote, j.pay_min as payMin, j.pay_max as payMax,
      j.pay_currency as payCurrency,
      ${withPostings ? "j.posting" : "''"} as posting, j.found_at as foundAt, j.read_at is not null as read,
      a.job_id is not null as made, exists (select 1 from doubts d where d.job_id = j.id) as doubtful,
      (select count(*) from asks k where k.job_id = j.id) as asks,
      (select count(*) from ask_standing s where s.job_id = j.id and s.standing = 'gap') as gaps
    from jobs j left join applications a on a.job_id = j.id
    where j.closed_at is null and j.skipped_at is null and coalesce(a.state, 'ready') = 'ready'
      ${only === undefined ? "" : "and j.id = ?"}
    order by j.found_at desc, j.id`,
    only === undefined ? [] : [only],
  );
}

/** The questions worth drafting an answer to: why them, and what other forms asked more than once. */
async function questionsToDraft(db: Db): Promise<{ key: string; question: string }[]> {
  const asked = await db.all<{ key: string; question: string }>(
    `select key, min(question) as question from application_answers
    where (drafted = 1 or fact_ids = '["you"]') and key not in (select key from saved_answers)
    group by key having count(distinct job_id) > 1 order by count(distinct job_id) desc, key`,
  );
  const why = { key: questionKey(WHY_HERE), question: WHY_HERE };
  const others = asked.filter(({ key, question }) => key !== why.key && !isPrivate(question) && !isUnsure(question));
  return [why, ...others.slice(0, MOST_OFTEN_ASKED)];
}

/** Those of them this job's application has no answer to yet. */
export async function unansweredFor(db: Db, jobId: string): Promise<{ key: string; question: string }[]> {
  const answered = await db.all<{ key: string }>("select key from application_answers where job_id = ?", [jobId]);
  const keys = new Set(answered.map((a) => a.key));
  return (await questionsToDraft(db)).filter(({ key }) => !keys.has(key));
}

/** The jobs the deed would change something for. */
async function stillToDo(db: Db, deed: Deed, jobs: Candidate[]): Promise<Candidate[]> {
  if (deed === "skip") return jobs;
  // One that doesn't add up waits for the person to look at it.
  const good = jobs.filter((job) => job.doubtful === 0);
  const givenUp = await givenUpOn(db);
  const readable = good.filter((job) => job.read === 1 || !givenUp.has(job.jobId));
  if (deed === "read") return readable.filter((job) => job.read === 0);
  if (deed === "resume") return readable.filter((job) => job.made === 0);
  if (deed !== "answers") return readable;
  const questions = await questionsToDraft(db);
  const answered = await db.all<{ jobId: string; key: string }>("select job_id as jobId, key from application_answers");
  const known = new Set(answered.map(({ jobId, key }) => `${jobId} ${key}`));
  return readable.filter((job) => questions.some(({ key }) => !known.has(`${job.jobId} ${key}`)));
}

/** Applications without an answer that a reminder would be for. */
async function unanswered({ db, now }: Native, days: number): Promise<RuleJob[]> {
  const sent = await sentJobs(db, now());
  return sent
    .filter((job) => job.state === "sent" && job.days >= days && !job.followedUp && job.letGoOn === null)
    .map(({ jobId, company, title }) => ({ jobId, company, title, read: true, made: true }));
}

/** Every job a rule has something to do for now, whatever it did before. `only` looks at that one alone. */
export async function jobsItFits(native: Native, rule: RuleDraft, since: string, only?: string): Promise<RuleJob[]> {
  if (rule.when === "no_answer") return unanswered(native, rule.days ?? 0);
  const { db, now } = native;
  const searches = await savedSearches(db);
  const jobs = await candidates(db, rule.when === "names_word", only);
  const so = jobs.filter((job) => isSo(rule, { ...job, remote: job.remote === 1 }, { searches, now: now(), since }));
  return (await stillToDo(db, rule.deed, so)).map(({ jobId, company, title, read, made }) => ({
    jobId,
    company,
    title,
    read: read === 1,
    made: made === 1,
  }));
}

/** The same, without the jobs it did this to already, was taken back on, or failed on too often. */
export async function jobsToDo(native: Native, rule: OwnRule, only?: string): Promise<RuleJob[]> {
  const before = await native.db.all<{ jobId: string }>(
    `select job_id as jobId from own_rule_acts where rule_id = ? and did = ? and (problem is null or tries >= ?)`,
    [rule.id, rule.deed, MOST_TRIES],
  );
  const done = new Set(before.map((act) => act.jobId));
  return (await jobsItFits(native, rule, rule.since, only)).filter((job) => !done.has(job.jobId));
}

/** Notes what a rule did to a job. Each rule does one thing to one job once. */
export function acted(
  { now }: Native,
  rule: OwnRule,
  jobId: string,
  { drafted = [], problem = null }: { drafted?: string[]; problem?: string | null } = {},
): Statement {
  return {
    sql: `insert into own_rule_acts (rule_id, job_id, did, at, drafted, problem, made)
      values (?, ?, ?, ?, ?, ?, (select contents from resume_contents where job_id = ? and ? = 'resume'))
      on conflict (rule_id, job_id, did) do update set
        at = excluded.at, drafted = excluded.drafted, problem = excluded.problem, made = excluded.made,
        tries = tries + 1
        where own_rule_acts.problem is not null`,
    params: [rule.id, jobId, rule.deed, now().toISOString(), JSON.stringify(drafted), problem, jobId, rule.deed],
  };
}

/** Skips a job for a rule, with the person's own reason, and notes it. */
export const skipForRule = (native: Native, rule: OwnRule, jobId: string): Promise<void> =>
  native.db.batch([acted(native, rule, jobId), ...skipped(jobId, native.now(), { by: "rule", why: rule.reason })]);

/** What is on a résumé, by fact. */
interface Contents {
  version: string | null;
  lines: string[];
  leftOut: string[];
}

/** Whether it is another résumé than the rule made. What went with its fact or its version isn't the person's work. */
async function isMadeAnew(db: Db, jobId: string, made: string | null): Promise<boolean> {
  const [now] = await db.all<{ contents: string }>("select contents from resume_contents where job_id = ?", [jobId]);
  if (!made || !now) return true;
  const there = await db.all<{ id: string }>(
    "select id from facts where retired_at is null union all select id from resume_versions",
  );
  const still = new Set(there.map(({ id }) => id));
  const { version, lines, leftOut } = JSON.parse(made) as Contents;
  const asItWouldBe: Contents = {
    version: version !== null && still.has(version) ? version : null,
    lines: lines.filter((id) => still.has(id)),
    leftOut: leftOut.filter((id) => still.has(id)),
  };
  return JSON.stringify(asItWouldBe) !== now.contents;
}

/** A résumé the person has touched is theirs, so a rule's undo leaves it. */
async function removeMade(db: Db, jobId: string, made: string | null): Promise<Statement[]> {
  const touched = await db.all(
    `select 1 from resumes r join resume_lines l on l.resume_id = r.id join facts f on f.id = l.fact_id
      where r.job_id = ? and l.text <> f.text
    union all select 1 from application_answers where job_id = ? and fact_ids = '["you"]'
    union all select 1 from application_answers where job_id = ? and drafted = 1 and key not in (
      select i.value from own_rule_acts t, json_each(t.drafted) i where t.job_id = ?
    )
    union all select 1 from letters where job_id = ?`,
    [jobId, jobId, jobId, jobId, jobId],
  );
  if (touched.length > 0 || (await isMadeAnew(db, jobId, made)))
    throw new Error("You have worked on that résumé since, so it stays. Skip the job instead.");
  return [
    { sql: "delete from applications where job_id = ? and state = 'ready'", params: [jobId] },
    { sql: "delete from resumes where job_id = ?", params: [jobId] },
  ];
}

const removeDrafts = (jobId: string, keys: string): Statement => ({
  sql: `delete from application_answers where job_id = ? and drafted = 1
    and key in (select value from json_each(?))
    and job_id in (select job_id from applications where state = 'ready')`,
  params: [jobId, keys],
});

/** Undoes one thing a rule did. The rule won't do it to that job again. */
export async function takeBackAct({ db, now }: Native, ruleId: string, jobId: string, did: Deed): Promise<void> {
  const [act] = await db.all<{ drafted: string; made: string | null; state: string | null }>(
    `select t.drafted, t.made, a.state from own_rule_acts t left join applications a on a.job_id = t.job_id
    where t.rule_id = ? and t.job_id = ? and t.did = ? and t.taken_back_at is null and t.problem is null`,
    [ruleId, jobId, did],
  );
  if (!act) return;
  const isMade = did === "resume" || did === "answers";
  if (isMade && act.state !== "ready") throw new Error("You said yes to that application. Take your yes back first.");
  const undone: Statement[] =
    did === "skip"
      ? [
          {
            sql: `update jobs set skipped_at = null, skipped_by = null, skipped_why = ''
              where id = ? and skipped_by = 'rule'`,
            params: [jobId],
          },
        ]
      : did === "resume"
        ? await removeMade(db, jobId, act.made)
        : did === "answers"
          ? [removeDrafts(jobId, act.drafted)]
          : [];
  await db.batch([
    ...undone,
    update("own_rule_acts", { taken_back_at: now().toISOString() }, { rule_id: ruleId, job_id: jobId, did }),
  ]);
}

export interface Reminder {
  ruleId: string;
  jobId: string;
  company: string;
  days: number;
}

/** The follow-ups a rule is reminding the person of: until they follow up, hear back or let it go. */
export async function reminders({ db, now }: Native): Promise<Reminder[]> {
  const acts = await db.all<{ ruleId: string; jobId: string }>(
    `select min(t.rule_id) as ruleId, t.job_id as jobId from own_rule_acts t join own_rules r on r.id = t.rule_id
    where t.did = 'follow_up' and t.taken_back_at is null and t.problem is null and r.is_on = 1 group by t.job_id`,
  );
  if (acts.length === 0) return [];
  const waiting = new Map((await sentJobs(db, now())).map((job) => [job.jobId, job]));
  return acts.flatMap((act) => {
    const job = waiting.get(act.jobId);
    if (job?.state !== "sent" || job.followedUp || job.letGoOn !== null) return [];
    return [{ ...act, company: job.company, days: job.days }];
  });
}

/** Stops reminding of this one, whichever rules did. */
export const stopReminding = ({ db, now }: Native, jobId: string): Promise<void> =>
  db.batch([
    {
      sql: "update own_rule_acts set taken_back_at = ? where job_id = ? and did = 'follow_up' and taken_back_at is null",
      params: [now().toISOString(), jobId],
    },
  ]);

/** The companies there is anything to say about, to choose one from. */
export async function knownCompanies(db: Db): Promise<string[]> {
  const rows = await db.all<{ company: string }>(
    `select company from boards where unfollowed_at is null
    union select company from jobs where closed_at is null and skipped_at is null order by company`,
  );
  return rows.map((row) => row.company);
}
