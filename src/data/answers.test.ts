import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { PRIVATE_QUESTION, UNSURE_QUESTION } from "@/domain/questions";
import { SAVED_ANSWERS } from "@/sample/data";
import { fillSample } from "@/sample/fill";
import { addAnswer, changeAnswer, forgetAnswer, prepareAnswers, saveAnswer, savedAnswers, saveDraft } from "./answers";
import { answersFor, approve, markSent, skip } from "./applications";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const START = "when can you start";
const EXTRA = "why do you want to work here";
const answerTo = async (key: string, jobId = "tidewell") => (await answersFor(app, jobId)).find((a) => a.key === key);

test("lists what was saved", async () => {
  expect(await savedAnswers(app.db)).toEqual(
    SAVED_ANSWERS.map(([key, question, answer]) => ({ key, question, answer })),
  );
});

test("adds an answer, and replaces it however the question is typed", async () => {
  await saveAnswer(app, "How did you hear of us?", "A friend");
  await saveAnswer(app, "how did you hear of us * (required)", "  A job board  ");
  const saved = (await savedAnswers(app.db)).filter((a) => a.key === "how did you hear of us");
  expect(saved).toEqual([
    { key: "how did you hear of us", question: "how did you hear of us * (required)", answer: "A job board" },
  ]);
});

test("keeps the answers about C++ and C# apart", async () => {
  await saveAnswer(app, "How many years of C++?", "Eight");
  await saveAnswer(app, "How many years of C#?", "None");
  const years = (await savedAnswers(app.db)).filter((a) => a.question.startsWith("How many years"));
  expect(years.map((a) => a.answer)).toEqual(["Eight", "None"]);
});

test("never saves an answer to a private question", async () => {
  await expect(saveAnswer(app, "What is your gender?", "x")).rejects.toThrow(
    "Applitari never saves or drafts answers to questions like this, so answer it on the form yourself.",
  );
  expect(await savedAnswers(app.db)).toHaveLength(SAVED_ANSWERS.length);
});

test.each([
  ["no question", "?*", "Yes", "Write the question."],
  ["no answer", "Do you manage people?", "  ", "Write an answer."],
])("says so when there is %s", async (_why, question, answer, sentence) => {
  await expect(saveAnswer(app, question, answer)).rejects.toThrow(sentence);
});

test("forgets an answer", async () => {
  await forgetAnswer(app.db, START);
  expect((await savedAnswers(app.db)).map((a) => a.key)).not.toContain(START);
});

test("copies new and replaced answers into an application that is waiting", async () => {
  await saveAnswer(app, "When can you start?", "Monday");
  await saveAnswer(app, "How did you hear of us?", "A friend");
  await prepareAnswers(app, "tidewell");
  expect((await answerTo(START))?.answer).toBe("Monday");
  expect((await answerTo("how did you hear of us"))?.answer).toBe("A friend");
});

test("keeps drafts and answers changed for this job", async () => {
  await changeAnswer(app, "tidewell", START, "In May");
  await saveAnswer(app, "When can you start?", "Monday");
  const draft = await answerTo(EXTRA);
  await prepareAnswers(app, "tidewell");
  expect((await answerTo(START))?.answer).toBe("In May");
  expect(await answerTo(EXTRA)).toEqual(draft);
});

test("takes a forgotten answer out of an application that is waiting", async () => {
  await forgetAnswer(app.db, START);
  await prepareAnswers(app, "tidewell");
  expect(await answerTo(START)).toBeUndefined();
});

test("takes a forgotten answer out of what has my yes, and takes the yes back", async () => {
  await approve(app, "tidewell");
  await approve(app, "osprey");
  await changeAnswer(app, "ashgrove", START, "In May");
  await markSent(app, "osprey");
  await forgetAnswer(app.db, START);
  const states = await app.db.all<{ id: string; state: string }>(
    "select job_id as id, state from applications where job_id in ('tidewell', 'osprey') order by job_id",
  );
  expect(states.map((row) => row.state)).toEqual(["sent", "ready"]);
  expect(await answerTo(START)).toBeUndefined();
  expect(await answerTo(EXTRA)).toBeDefined();
  // What went out stays as it went, and an answer written for one job is that job's own.
  expect(await answerTo(START, "osprey")).toBeDefined();
  expect((await answerTo(START, "ashgrove"))?.answer).toBe("In May");
});

test("leaves a yes that didn't cover the forgotten answer", async () => {
  await changeAnswer(app, "tidewell", START, "In May");
  await approve(app, "tidewell");
  await forgetAnswer(app.db, START);
  expect(await app.db.all("select state from applications where job_id = 'tidewell'")).toEqual([{ state: "approved" }]);
});

test("leaves an approved application exactly as it was", async () => {
  await approve(app, "tidewell");
  const before = await answersFor(app, "tidewell");
  await saveAnswer(app, "When can you start?", "Monday");
  await prepareAnswers(app, "tidewell");
  expect(await answersFor(app, "tidewell")).toEqual(before);
});

test("changes one answer for one job", async () => {
  await changeAnswer(app, "tidewell", START, " In May ");
  expect((await answerTo(START))?.answer).toBe("In May");
  expect((await answerTo(START, "osprey"))?.answer).toBe("Four weeks after an offer");
  expect((await savedAnswers(app.db)).find((a) => a.key === START)?.answer).toBe("Four weeks after an offer");
});

test("a draft the person rewrites is their own words, numbers and all", async () => {
  await changeAnswer(app, "tidewell", EXTRA, "I have 9 years of this.");
  expect(await answerTo(EXTRA)).toMatchObject({ answer: "I have 9 years of this.", drafted: 0 });
});

test.each([
  ["an empty answer", START, " ", "Write an answer."],
  ["a question the application doesn't have", "no such question", "x", "That question isn’t on this application."],
])("refuses %s", async (_why, key, answer, sentence) => {
  await expect(changeAnswer(app, "tidewell", key, answer)).rejects.toThrow(sentence);
});

test("changes nothing after approval, and says why", async () => {
  await approve(app, "tidewell");
  await expect(changeAnswer(app, "tidewell", START, "In May")).rejects.toThrow("You already approved");
});

const draftOf = (question: string) => ({ question, answer: "The billing move.", factIds: ["tickets"] });

test("a draft never replaces an answer I wrote or saved", async () => {
  await changeAnswer(app, "tidewell", EXTRA, "My own words.");
  await saveDraft(app.db, "tidewell", draftOf("Why do you want to work here?"));
  await saveDraft(app.db, "tidewell", draftOf("When can you start?"));
  expect(await answerTo(EXTRA)).toMatchObject({ answer: "My own words.", drafted: 0 });
  expect(await answerTo(START)).toMatchObject({ answer: "Four weeks after an offer", drafted: 0 });
});

test("an answer I save later reaches every application waiting for my yes", async () => {
  await saveAnswer(app, "How did you hear of us?", "A friend");
  await saveAnswer(app, "When can you start?", "Monday");
  for (const job of ["tidewell", "osprey"]) {
    expect(await answerTo("how did you hear of us", job)).toMatchObject({ answer: "A friend", drafted: 0 });
    expect((await answerTo(START, job))?.answer).toBe("Monday");
  }
  await saveAnswer(app, "How did you hear of us?", "A job board");
  expect((await answerTo("how did you hear of us"))?.answer).toBe("A job board");
});

test("saving an answer leaves drafts and answers changed for one job", async () => {
  await changeAnswer(app, "tidewell", START, "In May");
  await addAnswer(app, "tidewell", "Do you manage people?", "Not now.");
  const draft = await answerTo(EXTRA);
  await saveAnswer(app, "When can you start?", "Monday");
  await saveAnswer(app, "Do you manage people?", "Yes");
  await saveAnswer(app, "Why do you want to work here?", "The pay.");
  expect((await answerTo(START))?.answer).toBe("In May");
  expect((await answerTo("do you manage people"))?.answer).toBe("Not now.");
  expect(await answerTo(EXTRA)).toEqual(draft);
});

test.each([
  ["skipped", () => skip(app, "tidewell")],
  ["approved", () => approve(app, "tidewell")],
  [
    "filled in",
    async () => {
      await approve(app, "tidewell");
      await app.db.batch([{ sql: "update applications set state = 'filled' where job_id = 'tidewell'" }]);
    },
  ],
  [
    "sent",
    async () => {
      await approve(app, "tidewell");
      await markSent(app, "tidewell");
    },
  ],
])("saving an answer leaves a %s job as it was", async (_state, reach) => {
  await reach();
  const before = await answersFor(app, "tidewell");
  await saveAnswer(app, "When can you start?", "Monday");
  await saveAnswer(app, "How did you hear of us?", "A friend");
  expect(await answersFor(app, "tidewell")).toEqual(before);
});

const UNSURE = "Wann kannst du anfangen?";

test("asks before saving or adding an answer to a question it can't tell is English", async () => {
  const before = await answersFor(app, "tidewell");
  await expect(saveAnswer(app, UNSURE, "Mai")).rejects.toThrow(UNSURE_QUESTION);
  await expect(addAnswer(app, "tidewell", UNSURE, "Mai")).rejects.toThrow(UNSURE_QUESTION);
  expect(await savedAnswers(app.db)).toHaveLength(SAVED_ANSWERS.length);
  expect(await answersFor(app, "tidewell")).toEqual(before);
});

test.each([
  "What is your Konfession?",
  "Do you have a Schwerbehinderung?",
  "What is your raza?",
  "What is your ra\u00adce?",
])("keeps nothing of my answer to %j, for this job or the others", async (question) => {
  await expect(saveAnswer(app, question, "x")).rejects.toThrow();
  await expect(addAnswer(app, "tidewell", question, "x")).rejects.toThrow();
  expect(await app.db.all("select 1 from saved_answers where answer = 'x'")).toEqual([]);
  expect(await app.db.all("select 1 from application_answers where answer = 'x'")).toEqual([]);
});

test("saves and adds it once I say it asks nothing private", async () => {
  await saveAnswer(app, UNSURE, "Mai", { sure: true });
  await addAnswer(app, "osprey", "Wo wohnst du?", "Boston", { sure: true });
  expect((await savedAnswers(app.db)).at(-1)).toMatchObject({ question: UNSURE, answer: "Mai" });
  expect((await answerTo("wo wohnst du", "osprey"))?.answer).toBe("Boston");
});

test("changes an answer saved earlier without asking again", async () => {
  await saveAnswer(app, UNSURE, "Mai", { sure: true });
  await saveAnswer(app, UNSURE, "Juni");
  expect((await savedAnswers(app.db)).at(-1)?.answer).toBe("Juni");
});

test("refuses a private question even when I say it isn't", async () => {
  await expect(saveAnswer(app, "Gender", "x", { sure: true })).rejects.toThrow(PRIVATE_QUESTION);
  await expect(addAnswer(app, "tidewell", "Gender", "x", { sure: true })).rejects.toThrow(PRIVATE_QUESTION);
});
