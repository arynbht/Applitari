import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { addAnswer, answersToRead, changeAnswer, forgetAnswer, saveAnswer, savedAnswers } from "@/data/answers";
import { approve } from "@/data/applications";
import { insert, update } from "@/data/db";
import { whyHeld } from "@/data/held-answers";
import { unansweredFor } from "@/data/own-rules";
import { prepareApplication } from "@/data/prepare";
import { PRIVATE_QUESTION, questionKey, UNSURE_QUESTION } from "@/domain/questions";
import { fillSample } from "@/sample/fill";
import { answerExtension } from "./bridge";
import { draftAnswer } from "./draft-answer";
import { EXTENSION_VERSION } from "./extension-version";

/** One is private now, and one can't be told. The version before took both for ordinary. */
const PRIVATE = "Do you smoke?";
const UNSURE = "What is your raza?";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

/** As the version before saved an answer and copied it into an application. */
async function savedBefore(question: string, factIds = "[]") {
  const row = { key: questionKey(question), question, answer: `Secret: ${question}` };
  await app.db.batch([
    insert("saved_answers", { ...row, updated_at: "2026-12-01T09:00:00Z" }),
    insert("application_answers", { ...row, job_id: "tidewell", fact_ids: factIds }),
  ]);
}

const answersIn = async (jobId: string) => (await answersToRead(app.db, jobId)).map((a) => a.question);

async function sentToTheForm(jobId: string): Promise<Record<string, string>> {
  await app.db.batch([update("applications", { state: "ready", approved_at: null }, { job_id: jobId })]);
  await approve(app, jobId);
  const [job] = await app.db.all<{ url: string }>("select url from jobs where id = ?", [jobId]);
  const asked = { version: EXTENSION_VERSION, type: "page", url: job!.url };
  return ((await answerExtension(app, async () => new Uint8Array([1]), asked)) as { answers: Record<string, string> })
    .answers;
}

describe.each([
  ["private now", PRIVATE, PRIVATE_QUESTION],
  ["one nobody said is safe", UNSURE, UNSURE_QUESTION],
])("an answer saved before, to a question that is %s", (_, question, refusal) => {
  test.each([
    ["saved", "[]"],
    ["changed for the job", '["you"]'],
  ])("goes to no form when it was %s", async (_how, factIds) => {
    await savedBefore(question, factIds);
    const sent = await sentToTheForm("tidewell");
    expect(JSON.stringify(sent)).not.toContain("Secret");
    expect(sent["when can you start"]).toBeTruthy();
  });

  test("isn't copied into another application, and stays as it was saved", async () => {
    await savedBefore(question);
    const before = await savedAnswers(app.db);
    await prepareApplication(app, "osprey");
    expect(await answersIn("osprey")).not.toContain(question);
    await expect(saveAnswer(app, question, "Another")).rejects.toThrow(refusal);
    await expect(changeAnswer(app, "tidewell", questionKey(question), "Another")).rejects.toThrow(refusal);
    expect(await savedAnswers(app.db)).toEqual(before);
    expect(await answersIn("tidewell")).toContain(question);
  });

  test("never goes to Claude, asked for or by a rule", async () => {
    await savedBefore(question);
    await app.db.batch([{ sql: "delete from saved_answers where key = ?", params: [questionKey(question)] }]);
    await app.db.batch([
      insert("application_answers", {
        job_id: "osprey",
        key: questionKey(question),
        question,
        answer: "Secret",
        drafted: 1,
      }),
      update("application_answers", { drafted: 1 }, { key: questionKey(question) }),
    ]);
    expect((await unansweredFor(app.db, "palmetto")).map((q) => q.question)).not.toContain(question);
    await expect(draftAnswer(app, "palmetto", question)).rejects.toThrow(refusal);
    expect(app.asked).toEqual([]);
  });
});

describe("saying that it asks nothing private", () => {
  beforeEach(() => savedBefore(UNSURE));

  test("where the saved answer is changed lets it go to every form", async () => {
    await saveAnswer(app, UNSURE, "Yes", { sure: true });
    expect((await sentToTheForm("tidewell"))[questionKey(UNSURE)]).toBe("Yes");
    await prepareApplication(app, "osprey");
    expect(await answersIn("osprey")).toContain(UNSURE);
  });

  test("where a job's answer is changed lets that one go, and the saved one too", async () => {
    await changeAnswer(app, "tidewell", questionKey(UNSURE), "Yes", { sure: true });
    expect((await sentToTheForm("tidewell"))[questionKey(UNSURE)]).toBe("Yes");
    await prepareApplication(app, "osprey");
    expect(await answersIn("osprey")).toContain(UNSURE);
  });

  test("never lets a private one go", async () => {
    await savedBefore(PRIVATE);
    await expect(saveAnswer(app, PRIVATE, "Yes", { sure: true })).rejects.toThrow(PRIVATE_QUESTION);
    await expect(changeAnswer(app, "tidewell", questionKey(PRIVATE), "Yes", { sure: true })).rejects.toThrow(
      PRIVATE_QUESTION,
    );
    expect(await sentToTheForm("tidewell")).not.toHaveProperty([questionKey(PRIVATE)]);
  });

  test("is forgotten with the last answer to it", async () => {
    await saveAnswer(app, UNSURE, "Yes", { sure: true });
    await forgetAnswer(app.db, questionKey(UNSURE));
    expect((await whyHeld(app.db))(UNSURE)).toBe("unsure");
    await saveAnswer(app, UNSURE, "Yes", { sure: true });
    await addAnswer(app, "tidewell", UNSURE, "For this one");
    await forgetAnswer(app.db, questionKey(UNSURE));
    expect((await whyHeld(app.db))(UNSURE)).toBeNull();
  });
});

describe("a question that names the employer", () => {
  const WHY = "Why do you want to work at Tidewell Energy?";

  test("needs no tick on that employer's form, and its answer goes to no other", async () => {
    const learned = { version: EXTENSION_VERSION, type: "learned", jobId: "tidewell", question: WHY, answer: "Wind" };
    expect(await answerExtension(app, async () => new Uint8Array(), learned)).toEqual({ ok: true });
    expect((await sentToTheForm("tidewell"))[questionKey(WHY)]).toBe("Wind");
    await prepareApplication(app, "osprey");
    expect(await answersIn("osprey")).not.toContain(WHY);
    expect(await answersIn("palmetto")).not.toContain(WHY);
  });

  test("needs one where the employer isn't known", async () => {
    await expect(saveAnswer(app, WHY, "Wind")).rejects.toThrow(UNSURE_QUESTION);
  });
});
