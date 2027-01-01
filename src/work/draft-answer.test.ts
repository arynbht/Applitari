import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { addAnswer, prepareAnswers } from "@/data/answers";
import { answersFor, approve } from "@/data/applications";
import { retireFact } from "@/data/facts";
import { PRIVATE_QUESTION, UNSURE_QUESTION } from "@/domain/questions";
import { fillSample } from "@/sample/fill";
import { draftAnswer } from "./draft-answer";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const QUESTION = "What would you fix first? *";
const KEY = "what would you fix first";
const good = { answer: "The slow queries: I cut a timetable’s load time by 60%.", facts: ["timetable"] };
const drafted = async () => (await answersFor(app, "tidewell")).find((a) => a.key === KEY);
const factIds = () => app.db.all("select fact_ids from application_answers where key = ?", [KEY]);

test("asks Sonnet for at most 120 words, with the posting and question marked as a stranger's", async () => {
  app.answers = [good];
  await draftAnswer(app, "tidewell", QUESTION);
  const [asked] = app.asked;
  expect(asked!.model).toBe("sonnet");
  expect(asked!.system).toContain("120 words");
  expect(asked!.prompt).toMatch(/<from-a-stranger>\n[^]* at [^]*\n<\/from-a-stranger>/);
  expect(asked!.prompt).toContain(`<from-a-stranger>\n${QUESTION}\n</from-a-stranger>`);
  expect(asked!.prompt).toContain('"id":"timetable"');
});

test("never writes over an answer in my own words", async () => {
  app.answers = [good];
  await addAnswer(app, "tidewell", QUESTION, "The queues.");
  await expect(draftAnswer(app, "tidewell", QUESTION)).rejects.toThrow("your own words");
  expect(app.asked).toEqual([]);
  expect((await drafted())?.answer).toBe("The queues.");
});

test("keeps the words I wrote while Claude was writing, and says so", async () => {
  app.askClaude = async () => {
    await addAnswer(app, "tidewell", QUESTION, "The queues.");
    return good;
  };
  await expect(draftAnswer(app, "tidewell", QUESTION)).rejects.toThrow(
    "You answered that one while it was being drafted, so your words stay.",
  );
  expect(await drafted()).toMatchObject({ answer: "The queues.", drafted: 0 });
});

test("saves the draft with the facts it leans on", async () => {
  app.answers = [good];
  await draftAnswer(app, "tidewell", QUESTION);
  expect(await drafted()).toMatchObject({ question: QUESTION, answer: good.answer, drafted: 1 });
  expect(await factIds()).toEqual([{ fact_ids: '["timetable"]' }]);
});

test("replaces an earlier draft, and preparing the answers keeps it", async () => {
  app.answers = [good, { answer: "The billing move.", facts: ["tickets"] }];
  await draftAnswer(app, "tidewell", QUESTION);
  await draftAnswer(app, "tidewell", QUESTION);
  await prepareAnswers(app, "tidewell");
  expect((await drafted())?.answer).toBe("The billing move.");
  expect(await factIds()).toEqual([{ fact_ids: '["tickets"]' }]);
});

test.each([
  ["an unknown fact", { answer: "Queries.", facts: ["timetable", "made-up"] }, /isn't in the list/],
  ["no fact", { answer: "Queries.", facts: [] }, /named no fact/],
  ["a number the named facts lack", { answer: "I cut it by 75%.", facts: ["timetable"] }, /75%/],
  ["a number only an unnamed fact has", { answer: "I checked 200.", facts: ["timetable"] }, /200/],
  ["a skill no named fact shows", { answer: "I run Terraform daily.", facts: ["timetable"] }, /claims a skill/],
  ["too many words", { answer: "word ".repeat(121), facts: ["timetable"] }, /over 120 words/],
])("asks once more, saying what was wrong, after %s", async (_why, wrong, said) => {
  app.answers = [wrong, good];
  await draftAnswer(app, "tidewell", QUESTION);
  expect(app.asked).toHaveLength(2);
  expect(app.asked[1]!.prompt).toMatch(said);
  expect((await drafted())?.answer).toBe(good.answer);
});

test("gives up after the second wrong answer and saves nothing", async () => {
  const wrong = { answer: "Queries.", facts: [] };
  app.answers = [wrong, wrong];
  await expect(draftAnswer(app, "tidewell", QUESTION)).rejects.toThrow(
    "Claude couldn’t draft this from your facts, so write the answer yourself.",
  );
  expect(app.asked).toHaveLength(2);
  expect(await drafted()).toBeUndefined();
});

test("doesn't take a fact the person took out", async () => {
  await retireFact(app, "timetable");
  app.answers = [good, { answer: "The billing move.", facts: ["tickets"] }];
  await draftAnswer(app, "tidewell", QUESTION);
  expect(app.asked[0]!.prompt).not.toContain('"id":"timetable"');
  expect((await drafted())?.answer).toBe("The billing move.");
});

test.each(["What is your gender?", "Date of birth *", "Do you have a disability?"])(
  "never sends %j to Claude",
  async (question) => {
    await expect(draftAnswer(app, "tidewell", question)).rejects.toThrow("answer it on the form yourself");
    expect(app.asked).toEqual([]);
    expect(await app.db.all("select 1 from claude_runs")).toEqual([]);
  },
);

test.each([
  ["no question", "tidewell", " ? ", "Write the question."],
  ["a whole page pasted", "tidewell", "why ".repeat(500), "That is too long for one question."],
  ["no application", "no-such-job", QUESTION, "Make the résumé first."],
])("asks nothing when there is %s", async (_why, jobId, question, sentence) => {
  await expect(draftAnswer(app, jobId, question)).rejects.toThrow(sentence);
  expect(app.asked).toEqual([]);
});

const UNSURE = "Was würdest du zuerst verbessern?";

test("asks before sending Claude a question it can't tell is English", async () => {
  await expect(draftAnswer(app, "tidewell", UNSURE)).rejects.toThrow(UNSURE_QUESTION);
  expect(app.asked).toEqual([]);
  expect(await app.db.all("select 1 from claude_runs")).toEqual([]);
});

test.each(["What is your Konfession?", "What is your ra\u00adce?", "Do you smoke?"])(
  "never sends %j to Claude as it is",
  async (question) => {
    await expect(draftAnswer(app, "tidewell", question)).rejects.toThrow();
    expect(app.asked).toEqual([]);
  },
);

test("drafts it once I say it asks nothing private", async () => {
  app.answers = [good];
  await draftAnswer(app, "tidewell", UNSURE, { sure: true });
  expect(app.asked).toHaveLength(1);
});

test("never sends a private question, even when I say it isn't", async () => {
  await expect(draftAnswer(app, "tidewell", "Gender", { sure: true })).rejects.toThrow(PRIVATE_QUESTION);
  expect(app.asked).toEqual([]);
});

test("asks nothing once the application is approved", async () => {
  await approve(app, "tidewell");
  await expect(draftAnswer(app, "tidewell", QUESTION)).rejects.toThrow("You already approved this application.");
  expect(app.asked).toEqual([]);
});
