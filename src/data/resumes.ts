import { inResumeOrder } from "@/domain/compose";
import type { Resume, ResumeLine, ResumePlace } from "@/domain/resume";
import type { Native } from "@/native/native";
import { insert, newId, update, type Db } from "./db";
import { placesWithFacts } from "./facts";
import { checkCanGo } from "./settings";
import { readVersion, whereToStart, type Version } from "./versions";

type PlaceRow = Omit<ResumePlace, "lines">;

async function factsTheJobAsksFor(db: Db, jobId: string): Promise<Set<string>> {
  const rows = await db.all<{ factId: string }>(
    "select m.fact_id as factId from matches m join asks a on a.id = m.ask_id where a.job_id = ?",
    [jobId],
  );
  return new Set(rows.map((r) => r.factId));
}

/**
 * Makes the job's résumé from the facts' own words, or remakes its lines. It starts from the version
 * `from`, from facts picked for the job when that is null, and from the usual version when nobody chose.
 * A fact the job asks for that the version doesn't have is left out where the person can put it back.
 */
export async function makeResume({ db, now }: Native, jobId: string, from?: string | null): Promise<void> {
  const [outside] = await db.all("select 1 from applications where job_id = ? and outside = 1", [jobId]);
  if (outside) throw new Error("You sent this one yourself, so its résumé isn’t made here.");
  const words = new Map((await placesWithFacts(db)).flatMap((p) => p.facts).map((f) => [f.id, f.text]));
  const { versionId, facts, leftOff } = await whereToStart(db, await factsTheJobAsksFor(db, jobId), from);
  const [made] = await db.all<{ id: string }>("select id from resumes where job_id = ?", [jobId]);
  const resumeId = made?.id ?? newId();
  await db.batch([
    ...(made ? [] : [insert("resumes", { id: resumeId, job_id: jobId, created_at: now().toISOString() })]),
    { sql: "delete from resume_lines where resume_id = ?", params: [resumeId] },
    { sql: "delete from left_out_lines where resume_id = ?", params: [resumeId] },
    update("resumes", { version_id: versionId }, { id: resumeId }),
    ...facts.map((factId, i) =>
      insert("resume_lines", {
        id: newId(),
        resume_id: resumeId,
        fact_id: factId,
        position: i + 1,
        text: words.get(factId),
      }),
    ),
    ...leftOff.map((factId, i) =>
      insert("left_out_lines", {
        resume_id: resumeId,
        fact_id: factId,
        position: facts.length + i + 1,
        text: words.get(factId),
      }),
    ),
    {
      sql: `insert into applications (job_id, resume_id) values (?, ?)
        on conflict (job_id) do update set resume_id = excluded.resume_id where resume_id is null`,
      params: [jobId, resumeId],
    },
  ]);
}

async function personOnTop(db: Db): Promise<Resume["person"]> {
  const [row] = await db.all<Omit<Resume["person"], "links"> & { links: string }>(
    "select name, headline, email, phone, place, links from person",
  );
  return { ...row!, links: JSON.parse(row!.links) as Resume["person"]["links"] };
}

async function placesAsRead(db: Db): Promise<PlaceRow[]> {
  const places = await db.all<PlaceRow>("select id, kind, name, role, town, started, ended from places");
  return places.sort(inResumeOrder);
}

async function placesWithLines(db: Db, resumeId: string): Promise<ResumePlace[]> {
  const lines = await db.all<Omit<ResumeLine, "yours"> & { placeId: string; yours: number }>(
    `select l.id, l.text, l.fact_id as factId, f.text as fact, f.place_id as placeId,
      l.text <> f.text and l.worded = 0 as yours,
      case when s.has_proof and s.open_number is null then 'proven' else 'word' end as standing
    from resume_lines l
    join facts f on f.id = l.fact_id
    left join fact_standing s on s.fact_id = f.id
    where l.resume_id = ? order by l.position`,
    [resumeId],
  );
  return (await placesAsRead(db)).flatMap((place) => {
    const own = lines
      .filter((l) => l.placeId === place.id)
      .map(({ placeId: _, yours, ...line }) => ({ ...line, yours: yours === 1 }));
    return own.length > 0 ? [{ ...place, lines: own }] : [];
  });
}

async function skillsByFact(db: Db): Promise<Map<string, string[]>> {
  const rows = await db.all<{ factId: string; skill: string }>(
    "select fact_id as factId, skill from fact_skills order by rowid",
  );
  const byFact = new Map<string, string[]>();
  for (const { factId, skill } of rows) byFact.set(factId, [...(byFact.get(factId) ?? []), skill]);
  return byFact;
}

/** A job's résumé: as it went out once it did, and until then as it stands now. */
export async function resumeFor(db: Db, jobId: string): Promise<Resume | null> {
  const [made] = await db.all<{ id: string; sent: string | null }>("select id, sent from resumes where job_id = ?", [
    jobId,
  ]);
  if (!made) return null;
  if (made.sent) return JSON.parse(made.sent) as Resume;
  const places = await placesWithLines(db, made.id);
  const skills = await skillsByFact(db);
  const named = places.flatMap((p) => p.lines).flatMap((l) => skills.get(l.factId) ?? []);
  return { person: await personOnTop(db), places, skills: [...new Set(named)] };
}

/** A version as a page of its own, in the facts' own words. */
export async function versionAsResume(db: Db, versionId: string): Promise<Resume | null> {
  const version = await readVersion(db, versionId);
  if (!version) return null;
  const places = version.places
    .filter((place) => place.inIt.length > 0)
    .map(({ inIt, others: _, ...place }) => ({
      ...place,
      lines: inIt.map(({ id, text, standing }) => ({ id, text, factId: id, fact: text, standing })),
    }));
  const named = version.places.flatMap((p) => p.inIt).flatMap((fact) => fact.skills);
  return { person: await personOnTop(db), places, skills: [...new Set(named)] };
}

/** The version a job's résumé started from, while there is one. */
export async function startedFrom(db: Db, jobId: string): Promise<Pick<Version, "id" | "name"> | null> {
  const [version] = await db.all<Pick<Version, "id" | "name">>(
    "select v.id, v.name from resumes r join resume_versions v on v.id = r.version_id where r.job_id = ?",
    [jobId],
  );
  return version ?? null;
}

/** Who a job's résumé is for, how far its application is, and whether the résumé is kept as it went out. */
export async function resumeJob(db: Db, jobId: string) {
  const [job] = await db.all<{ company: string; title: string; state: string; outside: number; kept: number }>(
    `select j.company, j.title, coalesce(a.state, 'ready') as state, coalesce(a.outside, 0) as outside,
      exists (select 1 from resumes r where r.job_id = j.id and r.sent is not null) as kept
    from jobs j left join applications a on a.job_id = j.id where j.id = ?`,
    [jobId],
  );
  return job ?? null;
}

export async function rewordLine(db: Db, lineId: string, text: string): Promise<void> {
  const words = text.trim();
  if (words.length < 1 || words.length > 600) throw new Error("A line needs between 1 and 600 characters.");
  await checkCanGo(db, words);
  await db.batch([update("resume_lines", { text: words, worded: 0 }, { id: lineId })]);
}

/** Takes a line off the page and keeps its words, whose they are and its position, so it can be put back. */
export function removeLine(db: Db, lineId: string): Promise<void> {
  return db.batch([
    {
      sql: `insert into left_out_lines (resume_id, fact_id, position, text, worded)
        select resume_id, fact_id, position, text, worded from resume_lines where id = ?`,
      params: [lineId],
    },
    { sql: "delete from resume_lines where id = ?", params: [lineId] },
  ]);
}

export function putBack(db: Db, jobId: string, factId: string): Promise<void> {
  const leftOut = "resume_id = (select id from resumes where job_id = ?) and fact_id = ?";
  return db.batch([
    {
      sql: `insert into resume_lines (id, resume_id, fact_id, position, text, worded)
        select ?, resume_id, fact_id, position, text, worded from left_out_lines where ${leftOut}`,
      params: [newId(), jobId, factId],
    },
    { sql: `delete from left_out_lines where ${leftOut}`, params: [jobId, factId] },
  ]);
}

interface LeftOutLine {
  factId: string;
  text: string;
  /** The fact in the person's own words, which the line may not have. */
  fact: string;
  place: string;
}

/** The lines left out of a job's résumé, in the page's order, each with the name of its place. */
export async function leftOutOf(db: Db, jobId: string): Promise<LeftOutLine[]> {
  const lines = await db.all<Omit<LeftOutLine, "place"> & { placeId: string }>(
    `select l.fact_id as factId, l.text, f.text as fact, f.place_id as placeId
    from left_out_lines l
    join resumes r on r.id = l.resume_id
    join facts f on f.id = l.fact_id
    where r.job_id = ? order by l.position`,
    [jobId],
  );
  return (await placesAsRead(db)).flatMap((place) =>
    lines.filter((l) => l.placeId === place.id).map(({ placeId: _, ...line }) => ({ ...line, place: place.name })),
  );
}

/** What new wording is made from and checked against. */
export async function wordingSources(db: Db, jobId: string) {
  const [job] = await db.all<{ posting: string }>("select posting from jobs where id = ?", [jobId]);
  const known = await db.all<{ skill: string }>(
    "select skill from fact_skills union select skill from asks where skill <> ''",
  );
  return { posting: job?.posting ?? "", known: known.map((k) => k.skill), skillsOf: await skillsByFact(db) };
}

/** Saves Claude's wording for several lines at once. A line that changed in the meantime is left alone. */
export function rewordLines(db: Db, changes: { id: string; from: string; to: string }[]): Promise<void> {
  return db.batch(
    changes.map(({ id, from, to }) => update("resume_lines", { text: to, worded: 1 }, { id, text: from })),
  );
}
