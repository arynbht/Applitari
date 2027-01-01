import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { addAnswer, changeAnswer } from "./answers";
import { answersFor, approve } from "./applications";
import { removeLine, resumeFor } from "./resumes";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

test("an application with every line left out of its résumé can't be approved", async () => {
  const resume = (await resumeFor(app.db, "tidewell"))!;
  for (const line of resume.places.flatMap((p) => p.lines)) await removeLine(app.db, line.id);

  await expect(approve(app, "tidewell")).rejects.toThrow(
    "Every line is left out of this résumé. Put a line back, or start again from your facts.",
  );
  expect(await app.db.all("select state, approved_at from applications where job_id = 'tidewell'")).toEqual([
    { state: "ready", approved_at: null },
  ]);
});

test("each answer says whether it was drafted, written by me for this job, or one of my saved answers", async () => {
  await changeAnswer(app, "tidewell", "when can you start", "In May.");
  await addAnswer(app, "tidewell", "Why wind?", "I like it.");

  const answers = await answersFor(app, "tidewell");
  const kinds = Object.fromEntries(answers.map((a) => [a.key, [a.drafted, a.byYou]]));

  expect(kinds["when can you start"]).toEqual([0, 1]);
  expect(kinds["why wind"]).toEqual([0, 1]);
  expect(kinds["what are your salary expectations"]).toEqual([0, 0]);
  expect(answers.filter((a) => a.drafted).map((a) => a.byYou)).toEqual([0]);
});
