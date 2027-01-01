import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve } from "./applications";
import { insert, type Db } from "./db";
import { retireFact, saveFact } from "./facts";
import { leftOutOf, makeResume, putBack, resumeFor, startedFrom, versionAsResume } from "./resumes";
import {
  addVersion,
  allVersions,
  copyVersion,
  deleteVersion,
  factsIn,
  leaveOutOfVersion,
  makeUsual,
  moveInVersion,
  putInVersion,
  readVersion,
  renameVersion,
  versionsForJob,
} from "./versions";

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
  await fillSample(db);
});

const names = async () => (await allVersions(db)).map((v) => (v.usual ? `${v.name}, usual` : v.name));
const lines = async () => (await resumeFor(db, "tidewell"))!.places.flatMap((p) => p.lines);

async function versionWith(name: string, ...facts: string[]): Promise<string> {
  const id = await addVersion(app, name, "none");
  for (const fact of facts) await putInVersion(app, id, fact);
  return id;
}

describe("my versions", () => {
  test("start with a page of facts, all of them or none", async () => {
    const page = await addVersion(app, "Data", "page");
    const all = await addVersion(app, "Everything", "all");
    const none = await addVersion(app, "Bare", "none");
    expect((await factsIn(db, page)).length).toBeGreaterThan(0);
    expect(await factsIn(db, all)).toHaveLength(10);
    expect(await factsIn(db, none)).toEqual([]);
  });

  test("have one usual one, the first until I choose another", async () => {
    await addVersion(app, "Support", "none");
    const data = await addVersion(app, "Data", "none");
    expect(await names()).toEqual(["Support, usual", "Data"]);
    await makeUsual(app, data);
    expect(await names()).toEqual(["Data, usual", "Support"]);
    await expect(db.batch([{ sql: "update resume_versions set usual = 1" }])).rejects.toThrow();
  });

  test("can be renamed, copied and deleted, and another becomes the usual one", async () => {
    const id = await versionWith("Support", "stock", "tides");
    await renameVersion(app, id, " Help desk ");
    const copy = await copyVersion(app, { id, name: "Help desk" });
    await copyVersion(app, { id, name: "Help desk" });
    expect(await names()).toEqual(["Help desk, usual", "Help desk copy", "Help desk copy 2"]);
    expect(await factsIn(db, copy)).toEqual(["stock", "tides"]);
    await deleteVersion(app, id);
    expect(await names()).toEqual(["Help desk copy, usual", "Help desk copy 2"]);
  });

  test("need a name of their own", async () => {
    await addVersion(app, "Support", "none");
    await expect(addVersion(app, "support ", "none")).rejects.toThrow("You already have a version called “support”.");
    await expect(addVersion(app, "  ", "none")).rejects.toThrow("Give the version a name");
    await expect(addVersion(app, "a".repeat(61), "none")).rejects.toThrow("60 letters");
  });

  test("keep the order I give the facts of a place", async () => {
    const id = await versionWith("Data", "booking", "stock", "timetable");
    await moveInVersion(app, id, "timetable", "up");
    const order = async () => (await readVersion(db, id))!.places.map((p) => p.inIt.map((f) => f.id));
    expect(await order()).toContainEqual(["timetable", "booking"]);
    await moveInVersion(app, id, "timetable", "up");
    expect(await order()).toContainEqual(["timetable", "booking"]);
    await leaveOutOfVersion(app, id, "booking");
    expect(await factsIn(db, id)).toEqual(["timetable", "stock"]);
  });
});

describe("a version only points to facts", () => {
  test("so it says what the fact says now", async () => {
    const id = await versionWith("Data", "stock");
    await saveFact(app, { id: "stock", placeId: "tallis", text: "Built the stock app.", skills: ["Swift"] });
    const resume = (await versionAsResume(db, id))!;
    expect(resume.places.flatMap((p) => p.lines).map((l) => l.text)).toEqual(["Built the stock app."]);
    expect(resume.skills).toEqual(["Swift"]);
  });

  test("so a fact I take out leaves it and can't come back", async () => {
    const id = await versionWith("Data", "stock", "tides");
    await retireFact(app, "stock");
    expect(await factsIn(db, id)).toEqual(["tides"]);
    await expect(putInVersion(app, id, "stock")).rejects.toThrow("You took that fact out.");
  });
});

describe("a job's résumé", () => {
  test("starts from the version I choose, in its order", async () => {
    await versionWith("Support", "stock");
    const data = await versionWith("Data", "timetable", "booking");
    await makeResume(app, "tidewell", data);
    expect((await lines()).map((l) => l.factId)).toEqual(["timetable", "booking"]);
    expect(await startedFrom(db, "tidewell")).toEqual({ id: data, name: "Data" });
  });

  test("starts from the usual version when I choose none, and from all my facts when I ask for that", async () => {
    await versionWith("Support", "stock");
    await makeResume(app, "tidewell");
    expect((await lines()).map((l) => l.factId)).toEqual(["stock"]);
    await makeResume(app, "tidewell", null);
    expect((await lines()).length).toBeGreaterThan(1);
    expect(await startedFrom(db, "tidewell")).toBeNull();
  });

  test("isn't made empty by a usual version with nothing in it", async () => {
    const bare = await addVersion(app, "Bare", "none");
    await makeResume(app, "tidewell");
    expect((await lines()).length).toBeGreaterThan(0);
    await expect(makeResume(app, "tidewell", bare)).rejects.toThrow("“Bare” has no facts in it.");
    await expect(makeResume(app, "tidewell", "gone")).rejects.toThrow("isn’t there any more");
  });

  test("lists what the job asks for and the version leaves out, to put back", async () => {
    const id = await versionWith("Support", "robot");
    await makeResume(app, "tidewell", id);
    const leftOut = await leftOutOf(db, "tidewell");
    expect(leftOut.map((l) => l.factId)).toContain("timetable");
    await putBack(db, "tidewell", "timetable");
    expect((await lines()).map((l) => l.factId)).toContain("timetable");
  });

  test("keeps its lines and my yes when the version changes or goes", async () => {
    const id = await versionWith("Data", "timetable", "booking");
    await makeResume(app, "tidewell", id);
    await approve(app, "tidewell");
    const before = await lines();
    await leaveOutOfVersion(app, id, "booking");
    await deleteVersion(app, id);
    expect(await lines()).toEqual(before);
    expect(await db.all("select state from applications where job_id = 'tidewell'")).toEqual([{ state: "approved" }]);
  });

  test("is told how much of what they ask for each version shows", async () => {
    await versionWith("Data", "timetable");
    await versionWith("Bare");
    const [data, bare] = await versionsForJob(db, "tidewell");
    expect(data).toMatchObject({ name: "Data", asks: 5 });
    expect(data!.answers).toBeGreaterThan(0);
    expect(bare!.answers).toBe(0);
  });
});

test("versions can't hold the same fact twice", async () => {
  const id = await versionWith("Data", "stock");
  await expect(
    db.batch([insert("resume_version_facts", { version_id: id, fact_id: "stock", position: 2 })]),
  ).rejects.toThrow();
});
