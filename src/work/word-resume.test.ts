import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve } from "@/data/applications";
import { insert, update } from "@/data/db";
import { resumeFor } from "@/data/resumes";
import { fillSample } from "@/sample/fill";
import { wordForJob } from "./word-resume";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const lines = async () => (await resumeFor(app.db, "tidewell"))!.places.flatMap((p) => p.lines);
const lineFor = async (factId: string) => (await lines()).find((l) => l.factId === factId)!;
const answer = (factId: string, text: string) => ({ id: `tidewell-resume-${factId}`, text });

test("asks Sonnet, with the posting marked as a stranger's", async () => {
  app.answers = [{ lines: [] }];
  await wordForJob(app, "tidewell");
  const [asked] = app.asked;
  expect(asked!.model).toBe("sonnet");
  expect(asked!.prompt).toMatch(/<from-a-stranger>\n[^]* at [^]*\n<\/from-a-stranger>/);
  expect(asked!.prompt).toContain("tidewell-resume-timetable");
  expect(asked!.prompt).toContain((await lineFor("timetable")).fact);
});

test("takes wording that says no more than the fact", async () => {
  const total = (await lines()).length;
  app.answers = [{ lines: [answer("timetable", "Made timetables load 60% faster with Redis caching.")] }];
  expect(await wordForJob(app, "tidewell")).toEqual({ changed: 1, kept: total - 1 });
  expect((await lineFor("timetable")).text).toBe("Made timetables load 60% faster with Redis caching.");
});

test.each([
  ["a number the fact doesn't have", "Made timetables load 75% faster."],
  ["a skill only another fact has", "Made timetables load 60% faster on AWS."],
  ["a skill only a posting asks for", "Made timetables load 60% faster with Terraform."],
  ["more than 240 characters", `Made timetables load faster. ${"Really. ".repeat(30)}`],
  ["nothing at all", "  "],
])("keeps the old words when the answer has %s", async (_why, text) => {
  await app.db.batch([
    insert("asks", { id: "extra", job_id: "osprey", position: 20, text: "Terraform", quote: "a", skill: "Terraform" }),
  ]);
  const before = await lines();
  app.answers = [{ lines: [answer("timetable", text)] }];
  expect(await wordForJob(app, "tidewell")).toEqual({ changed: 0, kept: before.length });
  expect(await lines()).toEqual(before);
});

test("leaves a line alone when its fact is reworded while Claude is writing", async () => {
  const askClaude = app.askClaude;
  app.askClaude = async (question) => {
    await app.db.batch([update("facts", { text: "Made timetables load faster." }, { id: "timetable" })]);
    return askClaude(question);
  };
  app.answers = [{ lines: [answer("timetable", "Cut timetable load time by 60%.")] }];
  expect((await wordForJob(app, "tidewell")).changed).toBe(0);
  expect((await lineFor("timetable")).text).toBe("Made timetables load faster.");
});

test("never changes an approved résumé, and says why", async () => {
  await approve(app, "tidewell");
  app.answers = [{ lines: [answer("timetable", "Made timetables load 60% faster.")] }];
  await expect(wordForJob(app, "tidewell")).rejects.toThrow("You already approved this résumé.");
});

test("says to make the résumé first when there is none", async () => {
  await expect(wordForJob(app, "no-such-job")).rejects.toThrow("Make the résumé first.");
  expect(app.asked).toEqual([]);
});
