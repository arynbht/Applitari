import type { Db, Statement } from "./db";

/** The parts of a first start, in the order they are asked. Claude comes early: it reads an old résumé. */
export const PARTS = ["you", "claude", "proof", "work", "jobs"] as const;
export type Part = (typeof PARTS)[number];
export const isPart = (name: string | null): name is Part => PARTS.some((part) => part === name);

const KEY = "start";
const TYPED = "start_typed";

/** What is kept about a first start. Without it, the person has never been led through one. */
interface Kept {
  /** Where they were last. */
  at: Part;
  /** They reached the end or left the rest for later. */
  over: boolean;
  /** They don't want what is left shown on Today. */
  hidden: boolean;
  /** Parts that only the person or this computer can call done. */
  done: Part[];
}

async function kept(db: Db): Promise<Kept | null> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [KEY]);
  return row ? (JSON.parse(row.value) as Kept) : null;
}

const keep = (value: Kept): Statement => ({
  sql: "insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value",
  params: [KEY, JSON.stringify(value)],
});

/** What the data itself says is done. */
async function shownByData(db: Db): Promise<Record<Part, number> & { anything: number }> {
  const [row] = await db.all<Record<Part, number> & { anything: number }>(`
    select
      (select name <> '' and email <> '' from person) as you,
      exists (select 1 from claude_runs where problem is null and ms is not null) as claude,
      exists (select 1 from facts where retired_at is null) as proof,
      exists (select 1 from searches
        where titles <> '[]' or places <> '[]' or remote = 1 or min_pay is not null) as work,
      exists (select 1 from jobs) or exists (select 1 from boards) as jobs,
      (select name <> '' or email <> '' from person) or exists (select 1 from places)
        or exists (select 1 from saved_answers) as anything`);
  return row!;
}

export interface Start {
  /** The person is new here, or left halfway: lead them through it. */
  leading: boolean;
  at: Part;
  /** What is still undone. */
  left: Part[];
  /** Today shows what is left. */
  shown: boolean;
}

/** How far the first start is. Someone who had data before there was one is never led through it. */
export async function startNow(db: Db): Promise<Start> {
  const [start, data] = await Promise.all([kept(db), shownByData(db)]);
  const isNew = !data.anything && !data.jobs && !data.proof && !data.work;
  const left = PARTS.filter((part) => !data[part] && !start?.done.includes(part));
  return {
    leading: start ? !start.over : isNew,
    at: start?.at ?? "you",
    left,
    shown: start !== null && start.over && !start.hidden && left.length > 0,
  };
}

async function change(db: Db, to: (now: Kept) => Partial<Kept>): Promise<void> {
  const start = await kept(db);
  // Someone with data who opens it by hand isn't taken to be new.
  const over = start ? start.over : !(await startNow(db)).leading;
  const now = start ?? { at: "you", over, hidden: over, done: [] };
  await db.batch([keep({ ...now, ...to(now) })]);
}

/** Remembers which part is open, so leaving halfway comes back to it. */
export const openPart = (db: Db, at: Part): Promise<void> => change(db, () => ({ at }));

export const markDone = (db: Db, part: Part): Promise<void> =>
  change(db, ({ done }) => ({ done: [...new Set([...done, part])] }));

/** The end of the first start, whether all of it was done or not. */
export const finishStart = (db: Db): Promise<void> => change(db, () => ({ over: true }));

export const hideStart = (db: Db): Promise<void> => change(db, () => ({ hidden: true }));

export async function openJobs(db: Db): Promise<number> {
  const [row] = await db.all<{ open: number }>(
    "select count(*) as open from jobs where closed_at is null and skipped_at is null",
  );
  return row!.open;
}

/** What was typed and not saved, by box. */
export type Typed = Partial<Record<string, string>>;
/** A part's form, or the old résumé pasted beside one. */
export type Form = Part | "resume";

export async function typedBefore(db: Db): Promise<Partial<Record<Form, Typed>>> {
  const [row] = await db.all<{ value: string }>("select value from settings where key = ?", [TYPED]);
  return row ? (JSON.parse(row.value) as Partial<Record<Form, Typed>>) : {};
}

/** Keeps what is typed as it is typed. Each form changes only its own words. */
export function keepTyped(db: Db, form: Form, typed: Typed): Promise<void> {
  return db.batch([
    { sql: "insert into settings (key, value) values (?, '{}') on conflict (key) do nothing", params: [TYPED] },
    {
      sql: `update settings set value = json_set(value, '$.${form}', json(?)) where key = ?`,
      params: [JSON.stringify(typed), TYPED],
    },
  ]);
}

/** Lets go of boxes that were filled in and saved somewhere else since. */
export const forgetBoxes = (form: Form, boxes: string[]): Statement => ({
  sql: `update settings set value = json_remove(value, ${boxes.map(() => "?").join(", ")}) where key = ?`,
  params: [...boxes.map((box) => `$.${form}.${box}`), TYPED],
});

/** Lets go of it once it is saved where it belongs. */
export const forgetTyped = (db: Db, form: Form): Promise<void> => keepTyped(db, form, {});
