import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve, markSent } from "@/data/applications";
import { fillSample } from "@/sample/fill";
import { draftFollowUp } from "./follow-up";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await approve(app, "tidewell");
  await markSent(app, "tidewell");
});

const good = { answer: "I’m still keen. I cut a timetable’s load time by 60%.", facts: ["timetable"] };

test("asks Sonnet for at most 80 words, with the job marked as a stranger's", async () => {
  app.answers = [good];
  await draftFollowUp(app, "tidewell");
  const [asked] = app.asked;
  expect(asked!.model).toBe("sonnet");
  expect(asked!.system).toContain("80 words");
  expect(asked!.prompt).toMatch(/<from-a-stranger>\nBackend engineer at Tidewell Energy\n[^]*<\/from-a-stranger>/);
  expect(asked!.prompt).toContain('"id":"timetable"');
});

test("gives back the words and the fact they lean on, and sends nothing", async () => {
  app.answers = [good];
  const draft = await draftFollowUp(app, "tidewell");
  expect(draft.text).toBe(good.answer);
  expect(draft.fact).toMatch(/^Cut the time a sailing timetable takes to load by 60%/);
  expect(app.opened).toEqual([]);
});

test.each([
  ["no fact", { answer: "Still keen.", facts: [] }, /named no fact/],
  ["two facts", { answer: "Still keen.", facts: ["timetable", "tickets"] }, /exactly one fact/],
  ["an unknown fact", { answer: "Still keen.", facts: ["made-up"] }, /isn't in the list/],
  ["a number its fact lacks", { answer: "I cut it by 75%.", facts: ["timetable"] }, /75%/],
  ["a skill its fact doesn't show", { answer: "I run Terraform daily.", facts: ["timetable"] }, /claims a skill/],
  ["too many words", { answer: "word ".repeat(81), facts: ["timetable"] }, /over 80 words/],
])("asks once more, saying what was wrong, after %s", async (_why, wrong, said) => {
  app.answers = [wrong, good];
  expect((await draftFollowUp(app, "tidewell")).text).toBe(good.answer);
  expect(app.asked).toHaveLength(2);
  expect(app.asked[1]!.prompt).toMatch(said);
});

test("gives up after the second wrong answer", async () => {
  const wrong = { answer: "Still keen.", facts: [] };
  app.answers = [wrong, wrong];
  await expect(draftFollowUp(app, "tidewell")).rejects.toThrow(
    "Claude couldn’t draft this from your facts, so write it yourself.",
  );
});

test.each(["ashgrove", "no-such-job"])("asks nothing for %s, which isn't waiting for a reply", async (jobId) => {
  await expect(draftFollowUp(app, jobId)).rejects.toThrow("This application isn’t waiting for a reply.");
  expect(app.asked).toEqual([]);
});
