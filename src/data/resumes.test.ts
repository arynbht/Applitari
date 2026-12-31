import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve } from "./applications";
import { insert, type Db } from "./db";
import { makeResume, removeLine, resumeFor, rewordLine } from "./resumes";

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
  await fillSample(db);
});

const all = <T>(sql: string) => db.all<T>(sql);
const lines = async (jobId = "tidewell") => (await resumeFor(db, jobId))!.places.flatMap((p) => p.lines);
const lineFor = async (factId: string) => (await lines()).find((l) => l.factId === factId)!;

async function newJob() {
  await db.batch([
    insert("jobs", { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" }),
    insert("asks", { id: "new-1", job_id: "new", position: 1, text: "AWS", quote: "Run AWS", skill: "AWS" }),
    insert("matches", { ask_id: "new-1", fact_id: "booking", chosen_by: "you" }),
  ]);
}

describe("a résumé for a job", () => {
  test("is nothing until one is made", async () => {
    await newJob();
    expect(await resumeFor(db, "new")).toBeNull();
  });

  test("is made from the facts' own words, work first, with the person on top", async () => {
    await newJob();
    await makeResume(app, "new");
    const resume = (await resumeFor(db, "new"))!;
    expect(resume.person).toMatchObject({ name: "Ines Calder", place: "Portland, Maine" });
    expect(resume.person.links[0]).toEqual({ label: "Code", url: "https://code.example/ines" });
    expect(resume.places.slice(0, 2).map((p) => p.id)).toEqual(["halden", "tallis"]);
    expect(resume.places.map((p) => p.kind)).toEqual(["work", "work", "project", "project", "project", "study"]);
    expect(resume.places[0]).toMatchObject({ name: "Halden Ferries", role: "Software engineer", ended: null });
    expect(resume.places[0]!.lines[0]!.factId).toBe("booking");
    for (const line of resume.places.flatMap((p) => p.lines)) expect(line.text).toBe(line.fact);
  });

  test("says which lines are proven, and lists only the skills its lines name", async () => {
    await makeResume(app, "tidewell");
    expect((await lineFor("stock")).standing).toBe("proven");
    expect((await lineFor("timetable")).standing).toBe("word");
    await removeLine(db, (await lineFor("robot")).id);
    const { skills } = (await resumeFor(db, "tidewell"))!;
    expect(skills).toContain("PostgreSQL");
    expect(skills).not.toContain("Robotics");
    expect(new Set(skills).size).toBe(skills.length);
  });

  test("starts an application waiting for a yes, when the job has none", async () => {
    await newJob();
    await makeResume(app, "new");
    expect(
      await all(`select a.state from applications a join resumes r on r.id = a.resume_id
        where a.job_id = 'new' and r.job_id = 'new'`),
    ).toEqual([{ state: "ready" }]);
  });

  test("made twice keeps the same résumé with new lines", async () => {
    await newJob();
    await makeResume(app, "new");
    const before = await lines("new");
    await rewordLine(db, before[0]!.id, "Runs booking APIs");
    await makeResume(app, "new");
    const after = await lines("new");
    expect(after.map((l) => l.factId)).toEqual(before.map((l) => l.factId));
    expect(after[0]!.text).toBe(after[0]!.fact);
    expect(await all("select id from resumes where job_id = 'new'")).toHaveLength(1);
    expect(await all("select job_id from applications where job_id = 'new'")).toHaveLength(1);
  });

  test("leaves out a fact the person has retired", async () => {
    await db.batch([{ sql: "update facts set retired_at = 'now' where id = 'robot'" }]);
    await makeResume(app, "tidewell");
    expect((await lines()).map((l) => l.factId)).not.toContain("robot");
  });
});

describe("changing a line", () => {
  test("rewords it", async () => {
    await rewordLine(db, "tidewell-resume-timetable", " Made timetables load 60% faster ");
    expect((await lineFor("timetable")).text).toBe("Made timetables load 60% faster");
  });

  test("removes it", async () => {
    await removeLine(db, "tidewell-resume-timetable");
    expect((await lines()).map((l) => l.factId)).not.toContain("timetable");
  });

  test("is refused with a sentence when it states a number the fact doesn't", async () => {
    await expect(rewordLine(db, "tidewell-resume-timetable", "Made them 90% faster")).rejects.toThrow(
      "That line states a number its fact doesn't have.",
    );
  });

  test("is refused with a sentence when the words are missing or far too long", async () => {
    for (const text of ["   ", "a".repeat(601)]) {
      await expect(rewordLine(db, "tidewell-resume-timetable", text)).rejects.toThrow(/between 1 and 600/);
    }
  });
});

test("an approved résumé can't be changed, and the person is told why", async () => {
  await approve(app, "tidewell");
  const before = await lines();
  for (const change of [
    () => makeResume(app, "tidewell"),
    () => rewordLine(db, "tidewell-resume-timetable", "Made timetables faster"),
    () => removeLine(db, "tidewell-resume-timetable"),
  ]) {
    await expect(change()).rejects.toThrow("You already approved this résumé.");
  }
  expect(await lines()).toEqual(before);
});
