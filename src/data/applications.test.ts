import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { addAnswer, changeAnswer } from "./answers";
import { answersFor, approve, formJobs, markSent, skip } from "./applications";
import { insert, update } from "./db";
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

const close = (id: string) => app.db.batch([update("jobs", { closed_at: "2026-12-09T11:00:00Z" }, { id })]);

test.each(["waiting", "unprepared", "skipped", "sent"])(
  "a closed job without my yes comes after every other job, also when it is %s",
  async (kind) => {
    await app.db.batch([
      insert("jobs", { id: "bare", company: "Tidewell", title: "Engineer", posting: "Engineer", found_at: "then" }),
    ]);
    const id = kind === "unprepared" ? "bare" : "tidewell";
    if (kind === "skipped") await skip(app, id);
    if (kind === "sent") {
      await approve(app, id);
      await markSent(app, id);
    }
    await close(id);

    const jobs = await formJobs(app.db);

    expect(jobs.at(-1)).toMatchObject({ jobId: id, state: kind, closed: 1 });
    expect(jobs.slice(0, -1).map((job) => job.closed)).not.toContain(1);
  },
);

test("a closed job I said yes to still comes first", async () => {
  await approve(app, "tidewell");
  await close("tidewell");

  expect((await formJobs(app.db))[0]).toMatchObject({ jobId: "tidewell", state: "approved", closed: 1 });
});
