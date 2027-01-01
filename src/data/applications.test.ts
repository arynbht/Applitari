import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { shown } from "@test/shown";
import { fillSample } from "@/sample/fill";
import { addAnswer, changeAnswer, saveDraft } from "./answers";
import { answersFor, approve, formJobs, markSent, skip } from "./applications";
import { insert, update } from "./db";
import { saveFact } from "./facts";
import { putBack, removeLine, resumeFor, rewordLine, rewordLines } from "./resumes";
import { savedPerson, savePerson } from "./settings";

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

describe("my yes to what a page showed me", () => {
  const first = async () => (await resumeFor(app.db, "tidewell"))!.places[0]!.lines[0]!;
  const state = async () =>
    (await app.db.all<{ state: string }>("select state from applications where job_id = 'tidewell'"))[0]!.state;

  test("is taken when nothing changed, or changed back", async () => {
    const seen = await shown(app, "tidewell");
    const { id, factId } = await first();
    await removeLine(app.db, id);
    await putBack(app.db, "tidewell", factId);
    await approve(app, "tidewell", seen);
    expect(await state()).toBe("approved");
  });

  test.each([
    [
      "an answer was drafted",
      "The answers changed since this page showed them. Read them, then approve.",
      () => saveDraft(app.db, "tidewell", { question: "Why us?", answer: "Boats.", factIds: ["timetable"] }),
    ],
    [
      "an answer has other words",
      "The answers changed",
      () => changeAnswer(app, "tidewell", "when can you start", "Now"),
    ],
    [
      "an answer went",
      "The answers changed",
      () => app.db.batch([{ sql: "delete from application_answers where key = 'when can you start'" }]),
    ],
    [
      "I reworded a line",
      "The résumé changed since this page showed it. Read it, then approve.",
      async () => rewordLine(app.db, (await first()).id, "Kept the booking system up."),
    ],
    [
      "Claude worded a line",
      "The résumé changed",
      async () => {
        const { id, text } = await first();
        await rewordLines(app.db, [{ id, from: text, to: "Kept the booking system up." }]);
      },
    ],
    ["a line was left out", "The résumé changed", async () => removeLine(app.db, (await first()).id)],
  ])("is not taken when %s since", async (_what, sentence, change) => {
    const seen = await shown(app, "tidewell");
    await change();
    await expect(approve(app, "tidewell", seen)).rejects.toThrow(sentence);
    expect(await state()).toBe("ready");
    await approve(app, "tidewell", await shown(app, "tidewell"));
    expect(await state()).toBe("approved");
  });
});

describe("a sign the résumé's font can't write", () => {
  const refused = "Your résumé has “🚀”, which the résumé font can’t write.";

  test.each([
    [
      "a fact",
      () => saveFact(app, { id: "booking", placeId: "halden", text: "Ran the 🚀 booking system.", skills: [] }),
    ],
    [
      "a skill",
      () => saveFact(app, { id: "booking", placeId: "halden", text: "Ran the booking system.", skills: ["Go 🚀"] }),
    ],
    ["my headline", async () => savePerson(app, { ...(await savedPerson(app.db)), headline: "Engineer 🚀" })],
  ])("keeps my yes back when it is in %s", async (_where, write) => {
    await write();
    await expect(approve(app, "tidewell")).rejects.toThrow(refused);
  });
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
