import { webAddress } from "@/domain/web-address";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";

/** Says where a number in a fact comes from. */
export function explainNumber({ db }: Native, factId: string, number: string, source: string): Promise<void> {
  return db.batch([insert("number_sources", { fact_id: factId, number, source: source.trim() })]);
}

/** Adds a link that shows a fact is true. It is kept as https, and one that doesn't open that way is refused. */
export async function addLink({ db, now, look }: Native, factId: string, url: string, label: string): Promise<void> {
  const typed = webAddress(url);
  if (!typed) throw new Error("That isn’t a web address. Write it like github.com/you.");
  const address = typed.replace(/^https?/i, "https");
  const seen = await look(address);
  if (!seen.opens && address !== typed)
    throw new Error("That link doesn’t open as https, and only an https link can be kept as proof. Use another one.");
  if (!seen.opens) throw new Error("That link doesn’t open without signing in. Check it, or use another one.");
  await db.batch([
    insert("proofs", {
      id: newId(),
      fact_id: factId,
      kind: "link",
      label: label.trim() || seen.title || new URL(address).hostname,
      url: address,
      opens: 1,
      created_at: now().toISOString(),
    }),
  ]);
}

/** Someone who would confirm it if an employer asked. */
export function addPerson({ db, now }: Native, factId: string, who: string): Promise<void> {
  return db.batch([
    insert("proofs", {
      id: newId(),
      fact_id: factId,
      kind: "person",
      label: who.trim(),
      created_at: now().toISOString(),
    }),
  ]);
}

interface PlaceDraft {
  id?: string;
  kind: "work" | "project" | "study";
  name: string;
  role: string;
  town: string;
  started: string | null;
  ended: string | null;
}

export interface Fact {
  id: string;
  placeId: string;
  text: string;
  standing: "proven" | "word";
  openNumber: string | null;
  skills: string[];
  proofs: { kind: "link" | "file" | "person"; label: string; url: string }[];
}

export interface Place extends Required<PlaceDraft> {
  facts: Fact[];
}

/** Everything the person can claim: work, then projects, then study, newest first. */
export async function allPlaces(db: Db): Promise<Place[]> {
  const [places, facts, skills, proofs] = await Promise.all([
    db.all<Omit<Place, "facts">>(`
      select id, kind, name, role, town, started, ended from places
      where removed_at is null
      order by case kind when 'work' then 1 when 'project' then 2 else 3 end,
        coalesce(ended, '9999') desc, started desc, created_at desc, id`),
    db.all<Omit<Fact, "skills" | "proofs">>(`
      select f.id, f.place_id as placeId, f.text, s.open_number as openNumber,
        case when s.has_proof and s.open_number is null then 'proven' else 'word' end as standing
      from facts f join fact_standing s on s.fact_id = f.id
      order by f.created_at, f.rowid`),
    db.all<{ factId: string; skill: string }>("select fact_id as factId, skill from fact_skills order by rowid"),
    db.all<Fact["proofs"][number] & { factId: string }>(`
      select fact_id as factId, kind, label, url from proofs where opens is not 0 order by created_at, rowid`),
  ]);
  const whole = facts.map((fact) => ({
    ...fact,
    skills: skills.filter((s) => s.factId === fact.id).map((s) => s.skill),
    proofs: proofs.filter((p) => p.factId === fact.id),
  }));
  return places.map((place) => ({ ...place, facts: whole.filter((f) => f.placeId === place.id) }));
}

/** Adds a place, or changes the one with this id. */
export async function savePlace({ db, now }: Native, { id, ...place }: PlaceDraft): Promise<void> {
  const row = { ...place, name: place.name.trim(), role: place.role.trim(), town: place.town.trim() };
  if (!row.name) throw new Error("Give the place a name.");
  if (row.started && row.ended && row.ended < row.started) throw new Error("That ends before it starts.");
  await db.batch([
    id ? update("places", row, { id }) : insert("places", { ...row, id: newId(), created_at: now().toISOString() }),
  ]);
}

/** Takes a place out with every fact under it. What was sent stays as it was sent. */
export function removePlace({ db, now }: Native, placeId: string): Promise<void> {
  return db.batch([update("places", { removed_at: now().toISOString() }, { id: placeId })]);
}

/** What a page is chosen from: every place, with the facts that weren't taken out. */
export async function placesWithFacts(db: Db) {
  const places = await db.all<Pick<PlaceDraft, "kind" | "started" | "ended"> & { id: string }>(
    "select id, kind, started, ended from places order by created_at, id",
  );
  const facts = await db.all<{ id: string; placeId: string; text: string; createdAt: string }>(
    "select id, place_id as placeId, text, created_at as createdAt from facts where retired_at is null order by id",
  );
  return places.map((place) => ({ ...place, facts: facts.filter((f) => f.placeId === place.id) }));
}

/**
 * Adds a fact, or changes the one with this id, words and skills together. When either
 * changes, the database takes back any approval that leaned on the old ones.
 */
export async function saveFact(
  { db, now }: Native,
  draft: { id?: string; placeId: string; text: string; skills: string[] },
): Promise<void> {
  const text = draft.text.trim();
  if (!text) throw new Error("Write what you did.");
  const skills = [...new Set(draft.skills.map((s) => s.trim()).filter(Boolean))];
  if (skills.some((s) => s.length > 60))
    throw new Error("Keep each skill to 60 characters or fewer, with commas between them.");
  const id = draft.id ?? newId();
  const before = await db.all<{ skill: string }>("select skill from fact_skills where fact_id = ? order by rowid", [
    id,
  ]);
  const sameSkills = JSON.stringify(before.map((b) => b.skill)) === JSON.stringify(skills);
  await db.batch([
    draft.id
      ? update("facts", { text }, { id })
      : insert("facts", { id, place_id: draft.placeId, text, created_at: now().toISOString() }),
    // Writing the same skills again would take back approvals for nothing.
    ...(sameSkills
      ? []
      : [
          { sql: "delete from fact_skills where fact_id = ?", params: [id] },
          ...skills.map((skill) => insert("fact_skills", { fact_id: id, skill })),
        ]),
  ]);
}

/** Takes a fact out. It stops answering any job. */
export function retireFact({ db, now }: Native, factId: string): Promise<void> {
  return db.batch([update("facts", { retired_at: now().toISOString() }, { id: factId })]);
}
