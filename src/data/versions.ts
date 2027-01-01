import { chooseFacts, inResumeOrder } from "@/domain/compose";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db, type Statement } from "./db";
import { allPlaces, placesWithFacts, type Fact, type Place } from "./facts";

const LONGEST_NAME = 60;

/** A named list of facts that a job's résumé can start from. */
export interface Version {
  id: string;
  name: string;
  /** Where a résumé starts when nobody chose another. */
  usual: boolean;
  facts: number;
}

interface VersionRow extends Omit<Version, "usual"> {
  usual: number;
}

const VERSIONS = `
  select v.id, v.name, v.usual, (select count(*) from resume_version_facts f where f.version_id = v.id) as facts
  from resume_versions v`;

/** The usual one first, then the oldest. */
export async function allVersions(db: Db): Promise<Version[]> {
  const rows = await db.all<VersionRow>(`${VERSIONS} order by v.usual desc, v.created_at, v.rowid`);
  return rows.map((row) => ({ ...row, usual: row.usual === 1 }));
}

/** A version's facts, in its own order. */
export async function factsIn(db: Db, versionId: string): Promise<string[]> {
  const rows = await db.all<{ id: string }>(
    "select fact_id as id from resume_version_facts where version_id = ? order by position, rowid",
    [versionId],
  );
  return rows.map((row) => row.id);
}

export interface VersionPlace extends Omit<Place, "facts"> {
  /** What is on the page, in its order. */
  inIt: Fact[];
  /** The person's other facts from this place. */
  others: Fact[];
}

/** A version with every fact the person has, in or not, place by place as a résumé is read. */
export async function readVersion(db: Db, id: string): Promise<(Version & { places: VersionPlace[] }) | null> {
  const version = (await allVersions(db)).find((v) => v.id === id);
  if (!version) return null;
  const order = await factsIn(db, id);
  const places = (await allPlaces(db))
    .filter((place) => place.facts.length > 0)
    .sort(inResumeOrder)
    .map(({ facts, ...place }) => ({
      ...place,
      inIt: facts.filter((f) => order.includes(f.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
      others: facts.filter((f) => !order.includes(f.id)),
    }));
  return { ...version, places };
}

function checkedName(name: string): string {
  const said = name.trim();
  if (!said) throw new Error("Give the version a name, such as “Support”.");
  if (said.length > LONGEST_NAME) throw new Error(`Keep the name to ${LONGEST_NAME} letters.`);
  return said;
}

async function freeName(db: Db, name: string, own?: string): Promise<string> {
  const said = checkedName(name);
  const taken = (await allVersions(db)).some((v) => v.id !== own && v.name.toLowerCase() === said.toLowerCase());
  if (taken) throw new Error(`You already have a version called “${said}”.`);
  return said;
}

const holding = (versionId: string, factIds: string[]): Statement[] => [
  { sql: "delete from resume_version_facts where version_id = ?", params: [versionId] },
  ...factIds.map((factId, i) =>
    insert("resume_version_facts", { version_id: versionId, fact_id: factId, position: i + 1 }),
  ),
];

/** The first version made is the usual one until the person says otherwise. */
function newVersion({ now }: Native, id: string, name: string): Statement {
  return {
    sql: `insert into resume_versions (id, name, usual, created_at)
      select ?, ?, not exists (select 1 from resume_versions where usual = 1), ?`,
    params: [id, name, now().toISOString()],
  };
}

/** What a new version starts with: facts for one page, every fact, or none. */
export type FirstFacts = "page" | "all" | "none";

async function firstFacts(db: Db, which: FirstFacts): Promise<string[]> {
  if (which === "none") return [];
  if (which === "page") return chooseFacts(await placesWithFacts(db), new Set());
  return (await allPlaces(db)).flatMap((place) => place.facts.map((fact) => fact.id));
}

export async function addVersion(native: Native, name: string, which: FirstFacts): Promise<string> {
  const id = newId();
  const free = await freeName(native.db, name);
  await native.db.batch([newVersion(native, id, free), ...holding(id, await firstFacts(native.db, which))]);
  return id;
}

async function nameForCopy(db: Db, name: string): Promise<string> {
  const taken = new Set((await allVersions(db)).map((v) => v.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const after = n === 1 ? " copy" : ` copy ${n}`;
    const copy = `${name.slice(0, LONGEST_NAME - after.length)}${after}`;
    if (!taken.has(copy.toLowerCase())) return copy;
  }
}

export async function copyVersion(native: Native, { id, name }: Pick<Version, "id" | "name">): Promise<string> {
  const copy = newId();
  await native.db.batch([
    newVersion(native, copy, await nameForCopy(native.db, name)),
    ...holding(copy, await factsIn(native.db, id)),
  ]);
  return copy;
}

export async function renameVersion({ db }: Native, id: string, name: string): Promise<void> {
  await db.batch([update("resume_versions", { name: await freeName(db, name, id) }, { id })]);
}

export function makeUsual({ db }: Native, id: string): Promise<void> {
  return db.batch([
    update("resume_versions", { usual: 0 }, { usual: 1 }),
    update("resume_versions", { usual: 1 }, { id }),
  ]);
}

/** Deletes a version. Résumés that started from it stay, and the oldest one left takes over as the usual one. */
export function deleteVersion({ db }: Native, id: string): Promise<void> {
  return db.batch([
    { sql: "delete from resume_versions where id = ?", params: [id] },
    {
      sql: `update resume_versions set usual = 1
        where not exists (select 1 from resume_versions where usual = 1)
          and rowid = (select rowid from resume_versions order by created_at, rowid limit 1)`,
    },
  ]);
}

/** Puts a fact in, after the others. */
export async function putInVersion({ db }: Native, versionId: string, factId: string): Promise<void> {
  const order = await factsIn(db, versionId);
  if (!order.includes(factId)) await db.batch(holding(versionId, [...order, factId]));
}

export function leaveOutOfVersion({ db }: Native, versionId: string, factId: string): Promise<void> {
  return db.batch([
    { sql: "delete from resume_version_facts where version_id = ? and fact_id = ?", params: [versionId, factId] },
  ]);
}

/** Moves a fact before or after the next one from the same place. Places keep their own order on a résumé. */
export async function moveInVersion(
  { db }: Native,
  versionId: string,
  factId: string,
  way: "up" | "down",
): Promise<void> {
  const place = (await placesWithFacts(db)).find((p) => p.facts.some((f) => f.id === factId));
  const order = await factsIn(db, versionId);
  const own = order.filter((id) => place?.facts.some((f) => f.id === id));
  const other = own[own.indexOf(factId) + (way === "up" ? -1 : 1)];
  if (!other || !own.includes(factId)) return;
  const swapped = order.map((id) => (id === factId ? other : id === other ? factId : id));
  await db.batch(holding(versionId, swapped));
}

export interface VersionForJob extends Version {
  /** How many of the job's asks its facts answer, out of how many. */
  answers: number;
  asks: number;
}

/** The versions a job's résumé can start from, with what each shows of what the job asks for. */
export async function versionsForJob(db: Db, jobId: string): Promise<VersionForJob[]> {
  const shown = await db.all<{ id: string; answers: number; asks: number }>(
    `select v.id,
      (select count(*) from asks where job_id = ?) as asks,
      (select count(*) from ask_standing s join resume_version_facts f on f.fact_id = s.fact_id
        where s.job_id = ? and f.version_id = v.id) as answers
    from resume_versions v`,
    [jobId, jobId],
  );
  return (await allVersions(db)).map((version) => {
    const { answers = 0, asks = 0 } = shown.find((s) => s.id === version.id) ?? {};
    return { ...version, answers, asks };
  });
}

/** What a job's résumé starts from: the facts on the page, and those the job asks for that were left off it. */
export interface Start {
  versionId: string | null;
  facts: string[];
  leftOff: string[];
}

/**
 * Where a résumé starts. Without `from` it is the usual version, when that has a fact. With null, or
 * without a version, the facts are picked for the job.
 */
export async function whereToStart(
  db: Db,
  wanted: ReadonlySet<string>,
  from: string | null | undefined,
): Promise<Start> {
  const places = await placesWithFacts(db);
  const mine = new Set(places.flatMap((p) => p.facts).map((f) => f.id));
  if (mine.size === 0) throw new Error("Add a fact in My proof first.");
  const versions = await allVersions(db);
  const version = versions.find((v) => (from === undefined ? v.usual && v.facts > 0 : v.id === from));
  if (!version) {
    if (from) throw new Error("That version isn’t there any more. Choose another one.");
    return { versionId: null, facts: chooseFacts(places, wanted), leftOff: [] };
  }
  const facts = await factsIn(db, version.id);
  if (facts.length === 0) throw new Error(`“${version.name}” has no facts in it. Put some in, or choose another one.`);
  return {
    versionId: version.id,
    facts,
    leftOff: [...wanted].filter((id) => mine.has(id) && !facts.includes(id)),
  };
}
