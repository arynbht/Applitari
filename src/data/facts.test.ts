import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve, markSent } from "./applications";
import { insert } from "./db";
import { addLink, allPlaces, removePlace, retireFact, saveFact, savePlace } from "./facts";
import { resumeFor } from "./resumes";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const facts = async () => (await allPlaces(app.db)).flatMap((p) => p.facts);
const fact = async (id: string) => (await facts()).find((f) => f.id === id);
const state = async () =>
  (await app.db.all<{ state: string }>("select state from applications where job_id = 'tidewell'"))[0]?.state;

const BOATS = { kind: "project", name: "Boat log", role: "", town: "", started: "2026-01", ended: null } as const;

describe("what I can claim", () => {
  test("is listed by work, then projects, then study, newest first", async () => {
    expect((await allPlaces(app.db)).map((p) => p.name)).toEqual([
      "Halden Ferries",
      "Tallis & Rowe",
      "Tidebook",
      "Plotter",
      "Signpost",
      "Wexford State University",
    ]);
  });

  test("says how each fact stands, what it shows and what is still unexplained", async () => {
    expect(await fact("stock")).toMatchObject({
      standing: "proven",
      openNumber: null,
      skills: ["React", "TypeScript"],
      proofs: [{ kind: "link", label: "The shop’s own write-up", url: "https://tallis-rowe.example/stock-app" }],
    });
    expect(await fact("timetable")).toMatchObject({ standing: "word", openNumber: "60%", proofs: [] });
  });

  test("doesn't show a link that no longer opens as proof", async () => {
    await app.db.batch([{ sql: "update proofs set opens = 0 where fact_id = 'stock'" }]);
    expect(await fact("stock")).toMatchObject({ standing: "word", proofs: [] });
  });

  test("leaves out a fact I took out", async () => {
    await retireFact(app, "stock");
    expect(await fact("stock")).toBeUndefined();
    expect(await facts()).toHaveLength(9);
  });
});

describe("changing what I can claim", () => {
  test("adds a place, and a fact with its skills under it", async () => {
    await savePlace(app, { ...BOATS, name: "  Boat log " });
    const place = (await allPlaces(app.db)).find((p) => p.name === "Boat log");
    expect(place).toMatchObject({ ...BOATS, facts: [] });

    await saveFact(app, { placeId: place?.id ?? "", text: " Logs every trip. ", skills: ["Go", " Go ", "", "SQL"] });
    expect((await facts()).find((f) => f.text === "Logs every trip.")).toMatchObject({
      placeId: place?.id,
      standing: "word",
      skills: ["Go", "SQL"],
    });
  });

  test("changes a place", async () => {
    await savePlace(app, { ...BOATS, id: "plotter" });
    expect((await allPlaces(app.db)).find((p) => p.id === "plotter")).toMatchObject(BOATS);
  });

  test("changes a fact's words and skills together", async () => {
    await saveFact(app, { id: "stock", placeId: "tallis", text: "Built the stock app.", skills: ["Swift"] });
    expect(await fact("stock")).toMatchObject({ text: "Built the stock app.", skills: ["Swift"] });
  });

  test("takes my approval back when the words it leaned on change", async () => {
    await approve(app, "tidewell");
    const same = (await fact("timetable"))?.text ?? "";
    await saveFact(app, { id: "timetable", placeId: "halden", text: same, skills: ["PostgreSQL", "Redis"] });
    expect(await state()).toBe("approved");

    await saveFact(app, { id: "timetable", placeId: "halden", text: "Made timetables load faster.", skills: [] });
    expect(await state()).toBe("ready");
  });

  test("says what to do, and saves nothing, when a box is blank or a skill is too long", async () => {
    await expect(savePlace(app, { ...BOATS, name: "  " })).rejects.toThrow("Give the place a name.");
    const blank = { placeId: "halden", text: "  ", skills: [] };
    await expect(saveFact(app, blank)).rejects.toThrow("Write what you did.");
    const long = { id: "stock", placeId: "tallis", text: "Changed.", skills: ["x".repeat(61)] };
    await expect(saveFact(app, long)).rejects.toThrow(/60 characters/);
    expect(await fact("stock")).toMatchObject({ skills: ["React", "TypeScript"] });
    expect(await facts()).toHaveLength(10);
  });

  test("changes nothing if the words can't be kept", async () => {
    await app.db.batch([insert("fact_skills", { fact_id: "robot", skill: "Go" })]);
    const tooLong = { id: "robot", placeId: "plotter", text: "a".repeat(601), skills: [] };
    await expect(saveFact(app, tooLong)).rejects.toThrow();
    expect((await fact("robot"))?.skills).toContain("Go");
  });
});

describe("taking a place out", () => {
  const lines = async () => (await resumeFor(app.db, "tidewell"))!.places.flatMap((p) => p.lines).map((l) => l.factId);

  test("takes its facts out of my proof and of every résumé that hasn't gone out, and my yes back", async () => {
    await approve(app, "tidewell");
    expect(await lines()).toContain("timetable");
    await removePlace(app, "halden");
    expect((await allPlaces(app.db)).map((p) => p.id)).not.toContain("halden");
    expect(await fact("timetable")).toBeUndefined();
    expect(await lines()).not.toContain("timetable");
    expect(await state()).toBe("ready");
  });

  test("leaves what I sent as I sent it", async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    const before = await resumeFor(app.db, "tidewell");
    await removePlace(app, "halden");
    expect(await resumeFor(app.db, "tidewell")).toEqual(before);
    expect(await state()).toBe("sent");
  });
});

test("a fact I take out leaves a résumé I approved, and takes that yes back", async () => {
  await approve(app, "tidewell");
  await retireFact(app, "timetable");
  expect(await state()).toBe("ready");
  expect(await app.db.all("select 1 from resume_lines where fact_id = 'timetable'")).toEqual([]);
});

describe("a link as proof", () => {
  const url = async () => (await fact("timetable"))?.proofs.map((p) => p.url);

  test("typed with http is kept as https when it opens that way", async () => {
    await addLink(app, "timetable", "http://code.example/timetable", "");
    expect(await url()).toEqual(["https://code.example/timetable"]);
  });

  test("that only opens with http is refused with a sentence", async () => {
    app.look = async () => ({ opens: false, title: "" });
    await expect(addLink(app, "timetable", "http://code.example/old", "")).rejects.toThrow(/only an https link/);
    expect(await url()).toEqual([]);
  });

  test.each(["ftp://code.example/a", "not a link", "", "https://"])(
    "that is no web address is refused: %j",
    async (typed) => {
      await expect(addLink(app, "timetable", typed, "")).rejects.toThrow("That isn’t a web address.");
    },
  );
});
