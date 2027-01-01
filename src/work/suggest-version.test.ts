import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { addVersion, putInVersion } from "@/data/versions";
import { fillSample } from "@/sample/fill";
import { suggestVersion } from "./suggest-version";

let app: FakeNative;
let data: string;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await putInVersion(app, await addVersion(app, "Front end", "none"), "stock");
  data = await addVersion(app, "Data", "none");
  await putInVersion(app, data, "timetable");
});

test("says which version fits best, and why", async () => {
  app.answers.push({ id: data, reason: " It shows your work on the\nsailing timetable. " });
  expect(await suggestVersion(app, "tidewell")).toEqual({
    id: data,
    reason: "It shows your work on the sailing timetable.",
  });
  expect(app.asked[0]!.prompt).toContain("<from-a-stranger>");
  expect(app.asked[0]!.prompt).toContain('"name":"Front end"');
});

test.each([
  ["a skill that version doesn't show", "It shows your Terraform work."],
  ["a number no fact has", "It shows how you made timetables 90% faster."],
  ["nothing", "  "],
  ["far too much", "It shows your work. ".repeat(20)],
])("gives a reason the facts bear out when Claude's has %s", async (_, reason) => {
  app.answers.push({ id: data, reason });
  expect((await suggestVersion(app, "tidewell")).reason).toMatch(/^Its facts show one of the five things/);
});

test("refuses a version I don't have", async () => {
  app.answers.push({ id: "made-up", reason: "It fits." });
  await expect(suggestVersion(app, "tidewell")).rejects.toThrow("a version you don’t have");
});

test("doesn't ask when there is nothing to choose between", async () => {
  const fresh = await fakeNative();
  await fillSample(fresh.db);
  await addVersion(fresh, "Data", "page");
  await addVersion(fresh, "Bare", "none");
  await expect(suggestVersion(fresh, "tidewell")).rejects.toThrow("nothing to choose between");
  expect(fresh.asked).toEqual([]);
});
