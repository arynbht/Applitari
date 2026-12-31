import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { answersFor } from "./applications";
import { insert } from "./db";
import { prepareApplication } from "./prepare";
import { resumeFor } from "./resumes";

const larkfield = { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" };

test("makes the résumé for a job and brings in my saved answers", async () => {
  const native = await fakeNative();
  await fillSample(native.db);
  await native.db.batch([insert("jobs", larkfield)]);
  await prepareApplication(native, "new");
  expect((await resumeFor(native.db, "new"))!.places.length).toBeGreaterThan(0);
  const saved = await native.db.all("select key from saved_answers");
  expect(saved.length).toBeGreaterThan(0);
  expect(await answersFor(native, "new")).toHaveLength(saved.length);
});

test("with no fact to use, says to add one and changes nothing", async () => {
  const native = await fakeNative();
  await native.db.batch([
    insert("jobs", larkfield),
    insert("saved_answers", { key: "why", question: "Why?", answer: "Because.", updated_at: "2026-01-01" }),
  ]);
  await expect(prepareApplication(native, "new")).rejects.toThrow("Add a fact in My proof first.");
  expect(await resumeFor(native.db, "new")).toBeNull();
  expect(await native.db.all("select 1 from applications where job_id = 'new'")).toEqual([]);
});

test("a fact I retired doesn't count", async () => {
  const native = await fakeNative();
  await fillSample(native.db);
  await native.db.batch([insert("jobs", larkfield), { sql: "update facts set retired_at = 'now'" }]);
  await expect(prepareApplication(native, "new")).rejects.toThrow("Add a fact in My proof first.");
  expect(await resumeFor(native.db, "new")).toBeNull();
});
