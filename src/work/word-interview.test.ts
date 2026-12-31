import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { addToAsk, preparation } from "@/data/interviews";
import { keep } from "@/data/sheet";
import { fillSample, fillSent } from "@/sample/fill";
import { wordInterview } from "./word-interview";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
});

/** Larkspur asks for pages a screen reader can use, fast pages, and GraphQL, which is a gap. */
const JOB = "larkspur";
const aloud = {
  ask: "larkspur-0",
  question: "How do you know a page works with a screen reader?",
  fact: "aloud",
  start: "You wrote a browser add-on that reads a page aloud.",
  then: "Read it in the order that makes sense.",
  missing: "",
};
const gap = {
  ask: "larkspur-2",
  question: "What do you know about GraphQL?",
  fact: "tickets",
  start: "you kept an old and a new ticket system in step.",
  then: "",
  missing: "",
};
const words = async () => (await preparation(app.db, JOB))!;
const word = (questions: object[], toAsk: string[] = []) => {
  app.answers = [{ questions, toAsk }];
  return wordInterview(app, JOB);
};

test("keeps what Claude worded, each leaning on the fact that answers the ask", async () => {
  expect(await word([aloud, gap], ["Who tests your pages with a screen reader?"])).toEqual({ worded: 2, all: 3 });
  const it = await words();
  expect(it.questions.map((q) => q.question)).toEqual([aloud.question, null, gap.question]);
  expect(it.questions[0]).toMatchObject({ notes: { start: aloud.start, then: aloud.then }, noteFacts: ["aloud"] });
  expect(it.toAsk.map((q) => q.question)).toEqual(["Who tests your pages with a screen reader?"]);
});

test("tells Claude only the asks and the facts, and marks the posting as a stranger's", async () => {
  await keep(app, JOB, { contact: "Dana Contact", notes: "Private note", signInAs: "secret-name" });
  await word([]);
  const { prompt, system } = app.asked[0]!;
  expect(prompt).toMatch(/<from-a-stranger>\n\[\{"ask":"larkspur-0"/);
  for (const mine of ["Dana Contact", "Private note", "secret-name", "larkspur.example", "ines.calder"]) {
    expect(prompt + system).not.toContain(mine);
  }
});

describe("what fails a check stays plain, and the rest is kept", () => {
  test.each([
    ["an ask that isn't there", { ...aloud, ask: "tidewell-0" }],
    ["a fact that isn't there", { ...aloud, fact: "made-up" }],
    ["another fact than the one that answers it", { ...aloud, fact: "tides" }],
    ["a number the fact doesn't have", { ...aloud, start: "You tested it with 40 people." }],
    ["a number written in words", { ...aloud, then: "Work for forty people." }],
    ["a skill the fact doesn't show", { ...aloud, start: "You wrote it in Terraform." }],
    ["a number in the question", { ...aloud, question: "How did you reach 90% of blind users?" }],
    ["a question about the person", { ...aloud, question: "Do you have a disability yourself?" }],
    ["a link", { ...aloud, missing: "See evil.example/x for more." }],
    ["an address", { ...aloud, question: "Can you write to a@b.example first?" }],
    ["nothing to start with", { ...aloud, start: "" }],
    ["far too many words", { ...aloud, then: "word ".repeat(60) }],
  ])("%s", async (_what, wrong) => {
    expect(await word([wrong, gap])).toEqual({ worded: 1, all: 3 });
    const [first, , last] = (await words()).questions;
    expect(first).toMatchObject({ question: null, notes: {} });
    expect(last!.question).toBe(gap.question);
  });

  test.each([
    ["claims the gap", { ...gap, start: "you used GraphQL for the tickets." }],
    ["claims it in the ask's own words", { ...gap, start: "you did graphql every day." }],
    ["leans on no fact", { ...gap, fact: "none" }],
  ])("a gap that %s", async (_what, wrong) => {
    expect((await word([wrong])).worded).toBe(0);
    expect((await words()).questions[2]).toMatchObject({ question: null, notes: {} });
  });

  test("says nothing about proof for a gap, even when Claude does", async () => {
    await word([{ ...gap, then: "Work well.", missing: "How long it took." }]);
    expect((await words()).questions[2]!.notes).toEqual({ start: gap.start });
  });
});

test("questions to ask them say nothing the posting doesn't, and mine stay", async () => {
  await addToAsk(app, JOB, "Who is on call?");
  await word(
    [aloud],
    ["Do you use Kubernetes here?", "Is it true you lost 300 customers?", "Tell me more.", "What is slow today?"],
  );
  expect((await words()).toAsk.map((q) => q.question)).toEqual(["Who is on call?", "What is slow today?"]);
});

test("when Claude isn't there, the plain questions are untouched and the reason is given", async () => {
  const before = await words();
  app.answers = [new Error("Claude didn’t answer."), new Error("Claude didn’t answer.")];
  await expect(wordInterview(app, JOB)).rejects.toThrow("Claude didn’t answer.");
  expect(await words()).toEqual(before);
});

test("an answer in the wrong shape changes nothing", async () => {
  const before = await words();
  app.answers = [{ nonsense: true }, { nonsense: true }];
  await expect(wordInterview(app, JOB)).rejects.toThrow();
  expect(await words()).toEqual(before);
});
