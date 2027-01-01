import { dayOf } from "@/domain/days";
import { nextReview } from "@/domain/review";
import type { Native } from "@/native/native";
import { addLink } from "./facts";
import { chooseFact } from "./jobs";
import { insert, newId, update, type Db, type Statement } from "./db";

/** The same limit as the database's. */
const LONGEST_FACT = 600;

interface Resource {
  id: string;
  kind: "book" | "course" | "reference";
  title: string;
  author: string;
  url: string;
  isbn: string;
  free: boolean;
}

interface Step {
  id: string;
  week: number;
  kind: "read" | "practise" | "make";
  text: string;
  resourceId: string | null;
  done: boolean;
}

export interface Guide {
  skill: string;
  project: string;
  finishedAt: string | null;
  resources: Resource[];
  steps: Step[];
}

export async function guideFor(db: Db, skill: string): Promise<Guide | null> {
  const [guide] = await db.all<Pick<Guide, "skill" | "project" | "finishedAt">>(
    "select skill, project, finished_at as finishedAt from guides where skill = ?",
    [skill],
  );
  if (!guide) return null;
  const resources = await db.all<Resource>(
    "select id, kind, title, author, url, isbn, free from resources where skill = ? order by rowid",
    [skill],
  );
  const steps = await db.all<Step>(
    `select id, week, kind, text, resource_id as resourceId, done_at is not null as done
    from guide_steps where skill = ? order by week, position`,
    [skill],
  );
  return {
    ...guide,
    resources: resources.map((r) => ({ ...r, free: Boolean(r.free) })),
    steps: steps.map((s) => ({ ...s, done: Boolean(s.done) })),
  };
}

/** The companies behind each gap in the open jobs, in the order of their names. */
export function companiesAsking(db: Db): Promise<{ skill: string; company: string }[]> {
  return db.all<{ skill: string; company: string }>(`
    select distinct a.skill, j.company
    from asks a join ask_standing s on s.ask_id = a.id join jobs j on j.id = a.job_id
    where s.standing = 'gap' and a.skill <> '' and j.closed_at is null and j.skipped_at is null
    order by j.company`);
}

/** Every guide made, with how many of its questions are due on `today`. */
export function guidesMade(db: Db, today: string): Promise<{ skill: string; finished: number; due: number }[]> {
  return db.all(
    `select skill, finished_at is not null as finished,
      (select count(*) from review_cards c where c.skill = guides.skill and c.due_on <= ?) as due
    from guides order by skill`,
    [today],
  );
}

/** How many open jobs ask for the skill, whether or not the person can show it. */
export async function jobsAsking(db: Db, skill: string): Promise<number> {
  const [found] = await db.all<{ jobs: number }>(
    `select count(distinct a.job_id) as jobs from asks a join jobs j on j.id = a.job_id
    where lower(a.skill) = lower(?) and j.closed_at is null and j.skipped_at is null`,
    [skill],
  );
  return found?.jobs ?? 0;
}

export interface GuideDraft {
  project: string;
  steps: { week: number; kind: Step["kind"]; text: string; resourceId: string | null }[];
  cards: { question: string; answer: string }[];
}

interface KeptCard {
  question: string;
  answer: string;
  box: number;
  due: string;
}

/** What the person has got through in the guide being replaced. */
async function progress(db: Db, skill: string) {
  const [guide] = await db.all<{ project: string; finishedAt: string | null }>(
    "select project, finished_at as finishedAt from guides where skill = ?",
    [skill],
  );
  const steps = await db.all<{ text: string; doneAt: string }>(
    "select text, done_at as doneAt from guide_steps where skill = ? and done_at is not null",
    [skill],
  );
  const cards = await db.all<KeptCard>(
    "select question, answer, box, due_on as due from review_cards where skill = ?",
    [skill],
  );
  return { guide, steps, cards };
}

/**
 * Saves a guide over the last one for the skill, keeping what was done in it. `resources` are the
 * writes for the things it uses, which run once the old steps no longer point at the old ones.
 */
export async function saveGuide(
  { db, now }: Native,
  skill: string,
  draft: GuideDraft,
  resources: Statement[],
): Promise<void> {
  const before = await progress(db, skill);
  // Each finished step marks one new step done, so two with the same words stay apart.
  const doneAt = (text: string) => {
    const i = before.steps.findIndex((s) => s.text === text);
    return i < 0 ? null : before.steps.splice(i, 1)[0]!.doneAt;
  };
  const at = now().toISOString();
  await db.batch([
    { sql: "delete from guides where skill = ?", params: [skill] },
    ...resources,
    insert("guides", {
      skill,
      project: draft.project,
      created_at: at,
      finished_at: before.guide?.project === draft.project ? before.guide.finishedAt : null,
    }),
    ...draft.steps.map(({ week, kind, text, resourceId }, i) =>
      insert("guide_steps", {
        id: newId(),
        skill,
        week,
        position: i + 1,
        kind,
        text,
        resource_id: resourceId,
        done_at: doneAt(text),
      }),
    ),
    ...draft.cards.map(({ question, answer }) => {
      const kept = before.cards.find((c) => c.question === question && c.answer === answer);
      return insert("review_cards", {
        id: newId(),
        skill,
        question,
        answer,
        box: kept?.box ?? 0,
        due_on: kept?.due ?? dayOf(at),
      });
    }),
  ]);
}

export async function finishStep({ db, now }: Native, stepId: string, done: boolean): Promise<void> {
  const [step] = await db.all("select 1 from guide_steps where id = ?", [stepId]);
  if (!step) throw new Error("That step isn’t here any more.");
  await db.batch([update("guide_steps", { done_at: done ? now().toISOString() : null }, { id: stepId })]);
}

interface Finished {
  placeName: string;
  factText: string;
  url?: string;
}

async function checkFinished(db: Db, skill: string, name: string, text: string): Promise<void> {
  const [guide] = await db.all<{ finishedAt: string | null }>(
    "select finished_at as finishedAt from guides where skill = ?",
    [skill],
  );
  if (!guide) throw new Error(`There is no guide for ${skill} yet, so build one first.`);
  if (guide.finishedAt) throw new Error("You already finished this guide.");
  if (!name) throw new Error("Give the project a name.");
  if (!text) throw new Error("Write what you did.");
  if (text.length > LONGEST_FACT) throw new Error(`Keep what you did to ${LONGEST_FACT} characters or fewer.`);
}

/** Makes the project with its one fact and marks the guide finished. A link that is refused undoes both. */
async function addProject(native: Native, skill: string, name: string, text: string, url: string): Promise<string> {
  const { db } = native;
  const at = native.now().toISOString();
  const [placeId, factId] = [newId(), newId()];
  await db.batch([
    insert("places", { id: placeId, kind: "project", name, created_at: at }),
    insert("facts", { id: factId, place_id: placeId, text, created_at: at }),
    insert("fact_skills", { fact_id: factId, skill }),
    update("guides", { finished_at: at }, { skill }),
  ]);
  if (!url) return factId;
  try {
    await addLink(native, factId, url, "");
  } catch (error) {
    await db.batch([
      { sql: "delete from places where id = ?", params: [placeId] },
      update("guides", { finished_at: null }, { skill }),
    ]);
    throw error;
  }
  return factId;
}

/** Answers every ask for the skill that the open jobs still show as a gap. */
async function closeGap(native: Native, skill: string, factId: string): Promise<void> {
  const open = await native.db.all<{ id: string }>(
    `select a.id from asks a join ask_standing s on s.ask_id = a.id join jobs j on j.id = a.job_id
    where s.standing = 'gap' and lower(a.skill) = lower(?) and j.closed_at is null and j.skipped_at is null`,
    [skill],
  );
  for (const { id } of open) await chooseFact(native, id, factId);
}

/** Turns a finished guide into proof: a project with a fact that has the skill. */
export async function finishGuide(native: Native, skill: string, finished: Finished): Promise<void> {
  const [name, text] = [finished.placeName.trim(), finished.factText.trim()];
  await checkFinished(native.db, skill, name, text);
  const factId = await addProject(native, skill, name, text, finished.url?.trim() ?? "");
  await closeGap(native, skill, factId);
}

export interface ReviewCard {
  id: string;
  question: string;
  answer: string;
}

/** The questions to go over on `today`, such as "2026-12-09", the longest waiting first. */
export function dueCards(db: Db, skill: string, today: string): Promise<ReviewCard[]> {
  return db.all<ReviewCard>(
    "select id, question, answer from review_cards where skill = ? and due_on <= ? order by due_on, rowid",
    [skill, today],
  );
}

/** The day the next question comes back after `today`, or nothing when none is waiting. */
export async function nextDue(db: Db, skill: string, today: string): Promise<string | null> {
  const [next] = await db.all<{ due: string | null }>(
    "select min(due_on) as due from review_cards where skill = ? and due_on > ?",
    [skill, today],
  );
  return next?.due ?? null;
}

export async function answerCard({ db, now }: Native, cardId: string, right: boolean): Promise<void> {
  const [card] = await db.all<{ box: number }>("select box from review_cards where id = ?", [cardId]);
  if (!card) throw new Error("That question isn’t here any more.");
  const { box, due } = nextReview(card.box, right, dayOf(now()));
  await db.batch([update("review_cards", { box, due_on: due }, { id: cardId })]);
}
