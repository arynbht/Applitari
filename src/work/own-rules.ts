import { noteFailedReads } from "@/data/failed-reads";
import { acted, jobsToDo, ownRules, skipForRule, unansweredFor, type OwnRule, type RuleJob } from "@/data/own-rules";
import { prepareApplication } from "@/data/prepare";
import { hasProof } from "@/data/today";
import type { Native } from "@/native/native";
import { BadAnswer } from "./ask";
import { draftAnswer } from "./draft-answer";
import { isUsageLimit, limitReached, said } from "./limit";
import { readPosting } from "./read-posting";

/** So that one wide rule can't use up the whole day. What is left is done the next morning. */
const MOST_WITH_CLAUDE = 10;

/** What one morning may still ask Claude for, and the jobs it got nowhere with. */
export interface Share {
  jobs: number;
  failed: Set<string>;
}

export const wholeShare = (): Share => ({ jobs: MOST_WITH_CLAUDE, failed: new Set() });

interface Ran {
  /** How many things were done. */
  did: number;
  problems: string[];
}

const NEEDS_PROOF = new Set<OwnRule["deed"]>(["resume", "answers"]);

/** Skipping comes first, so that nothing is read only to be skipped. */
const inTurn = (rules: OwnRule[]): OwnRule[] =>
  rules.filter((rule) => rule.on).sort((a, b) => Number(b.deed === "skip") - Number(a.deed === "skip"));

const needsClaude = (rule: OwnRule, job: RuleJob): boolean =>
  rule.deed === "answers" || (rule.deed !== "skip" && rule.deed !== "follow_up" && !job.read);

/**
 * The job as it is now, while the rule still wants it. Claude takes minutes, and meanwhile the person may
 * have skipped it, turned the rule off or made its résumé themselves.
 */
async function ifStillWanted(native: Native, rule: OwnRule, jobId: string): Promise<RuleJob | undefined> {
  const now = (await ownRules(native.db)).find((one) => one.id === rule.id);
  if (!now?.on || now.deed !== rule.deed) return undefined;
  return (await jobsToDo(native, now, jobId)).find((job) => job.jobId === jobId);
}

/** Drafts what has no answer yet, and gives back the keys. What was drafted before a failure is noted. */
async function draftAnswers(native: Native, rule: OwnRule, jobId: string): Promise<string[]> {
  const drafted: string[] = [];
  for (const { key, question } of await unansweredFor(native.db, jobId)) {
    if (drafted.length > 0 && (await limitReached(native))) break;
    try {
      await draftAnswer(native, jobId, question);
    } catch (error) {
      if (drafted.length > 0) await native.db.batch([acted(native, rule, jobId, { drafted })]);
      throw error;
    }
    drafted.push(key);
  }
  return drafted;
}

/**
 * Does the one thing, and says whether it did. It reads, makes, drafts, orders, skips or reminds, and
 * never approves, fills in or sends.
 */
async function carryOut(native: Native, rule: OwnRule, job: RuleJob): Promise<boolean> {
  const { jobId } = job;
  const { deed } = rule;
  let made = job.made;
  if (deed === "skip") {
    await skipForRule(native, rule, jobId);
    return true;
  }
  if (!job.read) {
    await readPosting(native, jobId);
    if (deed !== "read") {
      const now = await ifStillWanted(native, rule, jobId);
      if (!now) return false;
      made = now.made;
    }
  }
  if ((deed === "resume" || deed === "answers") && !made) await prepareApplication(native, jobId);
  const drafted = deed === "answers" ? await draftAnswers(native, rule, jobId) : [];
  await native.db.batch([acted(native, rule, jobId, { drafted })]);
  return true;
}

/** Notes a failure. Only one that is the posting's or the facts' own fault counts as a try. */
async function noteFailure(native: Native, rule: OwnRule, job: RuleJob, error: unknown): Promise<void> {
  if (!(error instanceof BadAnswer)) return;
  await native.db.batch([acted(native, rule, job.jobId, { problem: said(error) })]);
  if (!job.read) await noteFailedReads(native, [job.jobId]);
}

async function runAll(native: Native, share: Share, saved: () => Promise<void>): Promise<Ran> {
  const ran: Ran = { did: 0, problems: [] };
  const rules = inTurn(await ownRules(native.db));
  const proof = rules.length > 0 && (await hasProof(native.db));
  const mayAsk = async () => share.jobs > 0 && !(await limitReached(native));
  for (const rule of rules) {
    if (NEEDS_PROOF.has(rule.deed) && !proof) continue;
    for (const { jobId } of await jobsToDo(native, rule)) {
      const job = share.failed.has(jobId) ? undefined : await ifStillWanted(native, rule, jobId);
      if (!job) continue;
      if (needsClaude(rule, job)) {
        if (!(await mayAsk())) continue;
        share.jobs -= 1;
      }
      try {
        if (await carryOut(native, rule, job)) ran.did += 1;
      } catch (error) {
        const problem = `${job.company}: ${said(error)}`;
        if (!ran.problems.includes(problem)) ran.problems.push(problem);
        share.failed.add(job.jobId);
        if (isUsageLimit(error)) share.jobs = 0;
        await noteFailure(native, rule, job, error);
      }
      await saved();
    }
  }
  return ran;
}

const last = new WeakMap<Native, Promise<unknown>>();

/** Runs every rule that is on, one run at a time, so that two never do the same thing twice. */
export function runOwnRules(
  native: Native,
  share: Share = wholeShare(),
  saved: () => Promise<void> = async () => undefined,
): Promise<Ran> {
  const before = last.get(native) ?? Promise.resolve();
  const run = before.then(() => runAll(native, share, saved));
  // A run that failed has told whoever asked for it, and the next one starts all the same.
  last.set(
    native,
    run.catch(() => undefined),
  );
  return run;
}
