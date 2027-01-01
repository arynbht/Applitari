import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { insert, type Db } from "./db";
import { allPlaces, saveFact, savePlace } from "./facts";
import { saveSearch } from "./searches";
import { eraseAll, savePerson } from "./settings";
import {
  finishStart,
  forgetTyped,
  hideStart,
  keepTyped,
  markDone,
  openPart,
  PARTS,
  startNow,
  typedBefore,
} from "./start";

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
});

const me = { name: "Robin Vale", email: "robin@vale.example", headline: "", phone: "", place: "Bath", links: [] };

describe("who is led through a first start", () => {
  test("someone with nothing in the app", async () => {
    expect(await startNow(db)).toEqual({ leading: true, at: "you", left: [...PARTS], shown: false });
  });

  test("never someone who already has data, even when they open it by hand", async () => {
    await fillSample(db);
    expect(await startNow(db)).toMatchObject({ leading: false, shown: false });
    await openPart(db, "claude");
    expect(await startNow(db)).toMatchObject({ leading: false, shown: false });
  });

  test("someone who left halfway, back where they were", async () => {
    await openPart(db, "you");
    await savePerson(app, me);
    await openPart(db, "proof");
    expect(await startNow(db)).toMatchObject({ leading: true, at: "proof" });
  });

  test("nobody once it is over, until everything is erased", async () => {
    await openPart(db, "you");
    await finishStart(db);
    expect((await startNow(db)).leading).toBe(false);
    await eraseAll(db);
    expect((await startNow(db)).leading).toBe(true);
  });
});

test("what is done is what is really there", async () => {
  await openPart(db, "you");
  await savePerson(app, me);
  await savePlace(app, { kind: "work", name: "Bakery", role: "", town: "", started: null, ended: null });
  expect((await startNow(db)).left).toContain("proof");
  await saveFact(app, { placeId: (await allPlaces(db))[0]!.id, text: "Baked bread.", skills: [] });
  await saveSearch(app, { id: "first", name: "Baking", titles: ["baker"], places: [], remote: false, minPay: null });
  await db.batch([insert("jobs", { id: "a", company: "A", title: "Baker", posting: "Bake.", found_at: "now" })]);
  expect((await startNow(db)).left).toEqual(["claude"]);
  await markDone(db, "claude");
  expect((await startNow(db)).left).toEqual([]);
});

test("Today shows what is left once it is over, until I hide it", async () => {
  await openPart(db, "you");
  expect((await startNow(db)).shown).toBe(false);
  await finishStart(db);
  expect((await startNow(db)).shown).toBe(true);
  await hideStart(db);
  expect((await startNow(db)).shown).toBe(false);
});

test("what I typed is kept by form until it is saved", async () => {
  await keepTyped(db, "you", { name: "Rob" });
  await keepTyped(db, "resume", { text: "I said “hi” $.you" });
  await keepTyped(db, "you", { name: "Robin" });
  expect(await typedBefore(db)).toEqual({ you: { name: "Robin" }, resume: { text: "I said “hi” $.you" } });
  await forgetTyped(db, "you");
  expect((await typedBefore(db)).you).toEqual({});
});
