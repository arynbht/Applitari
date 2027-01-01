import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve } from "./applications";
import { insert, update, type Db } from "./db";
import { leftOutOf, makeResume, putBack, removeLine, resumeFor, rewordLine, rewordLines } from "./resumes";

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

  test("a line in Claude's words is still Claude's after it was left out and put back", async () => {
    const before = await lineFor("timetable");
    await rewordLines(db, [{ id: before.id, from: before.text, to: "Shortened a timetable’s load." }]);
    await removeLine(db, before.id);
    expect(await leftOutOf(db, "tidewell")).toMatchObject([
      { fact: before.fact, text: "Shortened a timetable’s load." },
    ]);
    await putBack(db, "tidewell", "timetable");
    expect(await lineFor("timetable")).toMatchObject({ text: "Shortened a timetable’s load.", yours: false });

    await rewordLine(db, (await lineFor("timetable")).id, "Cut a timetable’s load.");
    await removeLine(db, (await lineFor("timetable")).id);
    await putBack(db, "tidewell", "timetable");
    expect(await lineFor("timetable")).toMatchObject({ yours: true });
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

  test("knows the words I wrote from the ones Claude wrote", async () => {
    const stock = await lineFor("stock");
    await rewordLine(db, "tidewell-resume-timetable", "Made timetables load 60% faster");
    await rewordLines(db, [{ id: stock.id, from: stock.text, to: "Claude's words." }]);
    expect(
      await all(`select fact_id as fact, worded from resume_lines
        where resume_id = 'tidewell-resume' and fact_id in ('stock', 'timetable') order by fact_id`),
    ).toEqual([
      { fact: "stock", worded: 1 },
      { fact: "timetable", worded: 0 },
    ]);
    expect((await lines()).filter((l) => l.yours).map((l) => l.factId)).toEqual(["timetable"]);

    await rewordLine(db, stock.id, "My words.");
    expect((await lineFor("stock")).yours).toBe(true);
  });

  test("doesn't call a line mine when it says what its fact says", async () => {
    await rewordLine(db, "tidewell-resume-timetable", (await lineFor("timetable")).fact);
    expect((await lineFor("timetable")).yours).toBe(false);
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

  test("is refused when it has a sign the résumé's font can't write, and says which", async () => {
    const [line] = (await resumeFor(app.db, "tidewell"))!.places.flatMap((p) => p.lines);
    await expect(rewordLine(app.db, line!.id, "Ran it 🚀")).rejects.toThrow("The résumé font can’t write “🚀”.");
  });

  test("is refused with a sentence when the words are missing or far too long", async () => {
    for (const text of ["   ", "a".repeat(601)]) {
      await expect(rewordLine(db, "tidewell-resume-timetable", text)).rejects.toThrow(/between 1 and 600/);
    }
  });
});

describe("a line I left out", () => {
  const leftOut = () => leftOutOf(db, "tidewell");
  const held = () => all("select fact_id, position, text from left_out_lines");
  const placed = () =>
    all("select fact_id, position, text from resume_lines where resume_id = 'tidewell-resume' order by position");

  test("comes back to the same place with the same words", async () => {
    await rewordLine(db, "tidewell-resume-timetable", "Made timetables load 60% faster");
    const before = await placed();
    await removeLine(db, "tidewell-resume-timetable");
    expect(await leftOut()).toMatchObject([{ factId: "timetable", text: "Made timetables load 60% faster" }]);
    await putBack(db, "tidewell", "timetable");
    expect(await placed()).toEqual(before);
    expect(await leftOut()).toEqual([]);
  });

  test("stays on the page when it can't be kept", async () => {
    const before = await placed();
    await db.batch([
      insert("left_out_lines", { resume_id: "tidewell-resume", fact_id: "timetable", position: 99, text: "Old." }),
    ]);
    await expect(removeLine(db, "tidewell-resume-timetable")).rejects.toThrow();
    expect(await placed()).toEqual(before);
  });

  test("stays left out when it can't be put back", async () => {
    await removeLine(db, "tidewell-resume-timetable");
    await db.batch([
      {
        sql: `update left_out_lines set position =
          (select min(position) from resume_lines where resume_id = 'tidewell-resume')`,
      },
    ]);
    const before = { held: await held(), placed: await placed() };
    await expect(putBack(db, "tidewell", "timetable")).rejects.toThrow();
    expect({ held: await held(), placed: await placed() }).toEqual(before);
  });

  test("is listed with its place, in the page's order", async () => {
    const page = await lines();
    for (const line of [...page].reverse()) await removeLine(db, line.id);
    const list = await leftOut();
    expect(list.map((l) => l.factId)).toEqual(page.map((l) => l.factId));
    expect(list.find((l) => l.factId === "booking")!.place).toBe("Halden Ferries");
  });

  test("is no longer listed once the résumé is made again", async () => {
    await removeLine(db, "tidewell-resume-timetable");
    await makeResume(app, "tidewell");
    expect(await leftOut()).toEqual([]);
    expect((await lines()).map((l) => l.factId)).toContain("timetable");
  });

  test("can't be put back once I approved", async () => {
    await removeLine(db, "tidewell-resume-timetable");
    await approve(app, "tidewell");
    const before = await lines();
    await expect(putBack(db, "tidewell", "timetable")).rejects.toThrow("You already approved this résumé.");
    expect(await lines()).toEqual(before);
    expect(await leftOut()).toHaveLength(1);
  });
});

test("a résumé sent before it said whose words are whose still reads", async () => {
  const resume = (await resumeFor(db, "tidewell"))!;
  for (const line of resume.places.flatMap((p) => p.lines)) delete line.yours;
  await db.batch([update("resumes", { sent: JSON.stringify(resume) }, { job_id: "tidewell" })]);
  expect(await resumeFor(db, "tidewell")).toEqual(resume);
});

test("with no fact to use, says to add one and leaves the lines as they were", async () => {
  await db.batch([{ sql: "update facts set retired_at = 'now'" }]);
  await db.batch([
    insert("resume_lines", {
      id: "kept",
      resume_id: "tidewell-resume",
      fact_id: "timetable",
      position: 1,
      text: "My words.",
    }),
  ]);
  await expect(makeResume(app, "tidewell")).rejects.toThrow("Add a fact in My proof first.");
  expect((await lines()).map((l) => l.text)).toEqual(["My words."]);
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
