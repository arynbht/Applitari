import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve } from "@/data/applications";
import { changeAnswer } from "@/data/answers";
import { insert, update } from "@/data/db";
import { retireFact } from "@/data/facts";
import { actsOf, ownRules, reminders, saveRule, stopReminding, takeBackAct, turnRule } from "@/data/own-rules";
import { prepareApplication } from "@/data/prepare";
import { putBack, removeLine, resumeFor, rewordLine } from "@/data/resumes";
import { noteFollowUp, recordReply } from "@/data/sent";
import { todaysJobs } from "@/data/today";
import { addVersion, deleteVersion } from "@/data/versions";
import type { RuleDraft } from "@/domain/own-rules";
import { fillSample, fillSent } from "@/sample/fill";
import { lastMorning, lookNow } from "./morning";
import { draftAnswer } from "./draft-answer";
import { runOwnRules } from "./own-rules";
import { readPosting } from "./read-posting";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
});

const draft = (more: Partial<RuleDraft>): RuleDraft => ({
  when: "names_word",
  about: "ropes",
  days: null,
  deed: "read",
  reason: "",
  ...more,
});
const add = async (more: Partial<RuleDraft>) => {
  await saveRule(app, draft(more), null);
  return (await ownRules(app.db)).at(-1)!;
};
const addJob = (id: string, more: Record<string, string> = {}) =>
  app.db.batch([
    insert("jobs", {
      id,
      company: `Ropeworks ${id}`,
      title: "Rigger",
      posting: "We need ropes and knots. Nights.",
      found_at: "2026-12-09T12:00:00Z",
      ...more,
    }),
  ]);
const asks = (factId: string | null = "stock") => ({
  asks: ["ropes", "knots"].map((word) => ({ text: word, quote: word, skill: word, must: true, factId })),
});
const why = { answer: "I built the stock app that shop staff use.", facts: ["stock"] };
const did = async (ruleId: string) => (await actsOf(app.db, ruleId)).map((act) => [act.jobId, act.did, act.problem]);
const linesOf = async (jobId: string) => (await resumeFor(app.db, jobId))!.places.flatMap((place) => place.lines);
const jobNow = async (id: string) =>
  (
    await app.db.all<{ skipped: number; read: number; state: string | null }>(
      `select j.skipped_at is not null as skipped, j.read_at is not null as read, a.state
      from jobs j left join applications a on a.job_id = j.id where j.id = ?`,
      [id],
    )
  )[0];

describe("what a rule does", () => {
  test("reads a job, once", async () => {
    await addJob("a");
    const rule = await add({});
    app.answers = [asks()];
    expect(await runOwnRules(app)).toEqual({ did: 1, problems: [] });
    expect(await jobNow("a")).toMatchObject({ read: 1 });
    expect(await runOwnRules(app)).toEqual({ did: 0, problems: [] });
    expect(await did(rule.id)).toEqual([["a", "read", null]]);
  });

  test("makes the résumé with the saved answers, reading the posting first", async () => {
    await addJob("a");
    await add({ deed: "resume" });
    app.answers = [asks()];
    await runOwnRules(app);
    expect(await jobNow("a")).toMatchObject({ read: 1, state: "ready" });
    expect((await app.db.all("select 1 from application_answers where job_id = 'a'")).length).toBeGreaterThan(0);
  });

  test("drafts an answer to what most forms ask, and only a draft", async () => {
    await addJob("a");
    await add({ deed: "answers" });
    app.answers = [asks(), why];
    expect((await runOwnRules(app)).problems).toEqual([]);
    expect(await jobNow("a")).toMatchObject({ state: "ready" });
    expect(
      await app.db.all("select question, answer, drafted from application_answers where job_id = 'a' and drafted = 1"),
    ).toEqual([{ question: "Why do you want to work here?", answer: why.answer, drafted: 1 }]);
  });

  test("puts a job first on Today, until it is taken back or the rule is off", async () => {
    const before = (await todaysJobs(app.db)).map((job) => job.id);
    const last = before.at(-1)!;
    const [job] = await app.db.all<{ company: string }>("select company from jobs where id = ?", [last]);
    const rule = await add({ when: "at_company", about: job!.company, deed: "first" });
    await runOwnRules(app);
    expect((await todaysJobs(app.db))[0]).toMatchObject({ id: last, first: 1 });
    await turnRule(app, rule.id, false);
    expect((await todaysJobs(app.db)).map((j) => j.id)).toEqual(before);
    await turnRule(app, rule.id, true);
    await takeBackAct(app, rule.id, last, "first");
    await runOwnRules(app);
    expect((await todaysJobs(app.db)).map((j) => j.id)).toEqual(before);
  });

  test("skips with my reason before anything is read, and brings it back for good", async () => {
    await addJob("a");
    await add({ deed: "read" });
    const rule = await add({ about: "nights", deed: "skip", reason: "No nights" });
    await runOwnRules(app);
    expect(app.asked).toEqual([]);
    expect(await jobNow("a")).toMatchObject({ skipped: 1 });
    await takeBackAct(app, rule.id, "a", "skip");
    app.answers = [asks()];
    await runOwnRules(app);
    expect(await jobNow("a")).toMatchObject({ skipped: 0, read: 1 });
  });

  test("reminds me of a follow-up until I did it, heard back or said not now", async () => {
    app.now = () => new Date("2026-12-12T15:00:00Z");
    await add({ when: "no_answer", about: "", days: 5, deed: "follow_up" });
    await runOwnRules(app);
    const due = (await reminders(app)).map((one) => one.jobId);
    expect(due.length).toBeGreaterThan(2);
    await noteFollowUp(app, due[0]!);
    await recordReply(app, due[1]!, "heard");
    await stopReminding(app, due[2]!);
    await runOwnRules(app);
    expect((await reminders(app)).map((one) => one.jobId)).toEqual(due.slice(3));
  });

  test("does nothing while it is off", async () => {
    await addJob("a");
    const rule = await add({ deed: "skip", reason: "No" });
    await turnRule(app, rule.id, false);
    expect((await runOwnRules(app)).did).toBe(0);
    expect(await jobNow("a")).toMatchObject({ skipped: 0 });
  });
});

describe("what a rule never does", () => {
  test("touch an application I said yes to", async () => {
    await approve(app, "tidewell");
    await add({ when: "at_company", about: "Tidewell Energy", deed: "skip", reason: "No" });
    expect((await runOwnRules(app)).did).toBe(0);
    expect(await jobNow("tidewell")).toMatchObject({ skipped: 0, state: "approved" });
  });

  test("say yes, fill in or send: the database has no such rule", async () => {
    for (const deed of ["approve", "fill", "send"] as const)
      await expect(
        app.db.batch([
          insert("own_rules", { id: deed, when_it: "names_word", about: "x", do_it: deed, created_at: "now" }),
        ]),
      ).rejects.toThrow();
    const states = () => app.db.all("select job_id, state from applications order by job_id");
    const before = await states();
    await add({ when: "nothing_missing", about: "", deed: "first" });
    await add({ when: "waiting", about: "", days: 3, deed: "answers" });
    await runOwnRules(app);
    expect(await states()).toEqual(before);
    expect(app.opened).toEqual([]);
  });

  test("go past the day's limit of questions", async () => {
    await app.db.batch([update("settings", { value: "1" }, { key: "daily_limit" })]);
    await addJob("a");
    await addJob("b");
    await add({});
    app.answers = [asks(), asks()];
    expect(await runOwnRules(app)).toEqual({ did: 1, problems: [] });
    expect(app.asked).toHaveLength(1);
  });

  test("ask about more than ten jobs in one go", async () => {
    for (let i = 0; i < 12; i += 1) await addJob(`j${i}`);
    await add({});
    app.answers = Array.from({ length: 12 }, () => asks());
    expect((await runOwnRules(app)).did).toBe(10);
    expect((await runOwnRules(app)).did).toBe(2);
  });

  test("do the same thing twice when two runs start together", async () => {
    await addJob("a");
    await add({});
    app.answers = [asks()];
    const runs = await Promise.all([runOwnRules(app), runOwnRules(app)]);
    expect(runs.map((run) => run.did)).toEqual([1, 0]);
  });
});

describe("when something goes wrong", () => {
  test("says so, tries a bad answer once more, and then leaves it", async () => {
    await addJob("a");
    const rule = await add({});
    for (let day = 0; day < 3; day += 1) {
      app.answers = [{ asks: [] }];
      await runOwnRules(app);
    }
    expect(app.asked).toHaveLength(2);
    expect(await did(rule.id)).toEqual([["a", "read", expect.stringContaining("couldn’t find what this posting")]]);
  });

  test("doesn't blame a job for Claude being out of reach", async () => {
    await addJob("a");
    const rule = await add({});
    app.answers = [new Error("Claude Code isn’t on this computer.")];
    expect((await runOwnRules(app)).problems).toEqual(["Ropeworks a: Claude Code isn’t on this computer."]);
    expect(await did(rule.id)).toEqual([]);
    app.answers = [asks()];
    expect((await runOwnRules(app)).did).toBe(1);
  });
});

test("a résumé I made and reworded while another job was being drafted keeps my words", async () => {
  await addJob("first", { found_at: "2026-12-09T13:00:00Z" });
  await addJob("mine");
  app.answers = [asks(), asks()];
  for (const id of ["first", "mine"]) await readPosting(app, id);
  await add({ deed: "answers" });
  app.askClaude = async () => {
    if ((await jobNow("mine"))?.state === null) {
      await prepareApplication(app, "mine");
      await rewordLine(app.db, (await linesOf("mine"))[0]!.id, "My own words.");
    }
    return why;
  };
  expect(await runOwnRules(app)).toEqual({ did: 2, problems: [] });
  expect((await linesOf("mine"))[0]!.text).toBe("My own words.");
});

describe("taking it back", () => {
  test("removes a résumé I haven't touched, and the morning doesn't make it again", async () => {
    await addJob("a");
    const rule = await add({ deed: "resume" });
    app.answers = [asks()];
    await runOwnRules(app);
    await takeBackAct(app, rule.id, "a", "resume");
    expect(await jobNow("a")).toMatchObject({ state: null });
    expect((await actsOf(app.db, rule.id))[0]).toMatchObject({ takenBack: 1, canTakeBack: 0 });
    await lookNow(app, () => undefined);
    expect(await jobNow("a")).toMatchObject({ state: null });
  });

  test("leaves one I worked on, or said yes to", async () => {
    await addJob("a");
    const rule = await add({ deed: "resume" });
    app.answers = [asks()];
    await runOwnRules(app);
    await changeAnswer(app, "a", "when can you start", "In May");
    await expect(takeBackAct(app, rule.id, "a", "resume")).rejects.toThrow("You have worked on that résumé since");
    await approve(app, "a");
    await expect(takeBackAct(app, rule.id, "a", "resume")).rejects.toThrow("Take your yes back first.");
    expect(await jobNow("a")).toMatchObject({ state: "approved" });
  });

  test("removes the drafts it made and no other answer", async () => {
    await addJob("a");
    const rule = await add({ deed: "answers" });
    app.answers = [asks(), why];
    await runOwnRules(app);
    const count = async () => (await app.db.all("select 1 from application_answers where job_id = 'a'")).length;
    const before = await count();
    await takeBackAct(app, rule.id, "a", "answers");
    expect(await count()).toBe(before - 1);
  });
});

test("the morning runs them, and says how much they did", async () => {
  await addJob("a");
  await add({ deed: "skip", reason: "No" });
  await lookNow(app, () => undefined);
  expect(await jobNow("a")).toMatchObject({ skipped: 1 });
  expect(await lastMorning(app.db)).toMatchObject({ byRules: 1 });
});

describe("taking back a résumé that started from a version", () => {
  const withoutStock = async (name: string) => {
    const id = await addVersion(app, name, "all");
    await app.db.batch([
      { sql: "delete from resume_version_facts where version_id = ? and fact_id = 'stock'", params: [id] },
    ]);
    return id;
  };
  let rule: Awaited<ReturnType<typeof add>>;
  let usual: string;
  beforeEach(async () => {
    usual = await withoutStock("Support");
    await addJob("a");
    rule = await add({ deed: "resume" });
    app.answers = [asks()];
    await runOwnRules(app);
  });
  const undo = () => takeBackAct(app, rule.id, "a", "resume");
  const kept = "You have worked on that résumé since";

  test("removes it, though the version lacks a fact the job asks for", async () => {
    expect(await app.db.all("select fact_id from left_out_lines")).toContainEqual({ fact_id: "stock" });
    await undo();
    expect(await jobNow("a")).toMatchObject({ state: null });
  });

  test("removes it after a fact of mine or the version itself went, and after I undid my own change", async () => {
    const [first] = await linesOf("a");
    await removeLine(app.db, first!.id);
    await putBack(app.db, "a", first!.factId);
    await retireFact(app, "robot");
    await deleteVersion(app, usual);
    await undo();
    expect(await jobNow("a")).toMatchObject({ state: null });
  });

  test.each([
    ["chose another version", async () => prepareApplication(app, "a", await withoutStock("Kitchen"))],
    ["chose facts picked for the job", () => prepareApplication(app, "a", null)],
    ["left a line out", async () => removeLine(app.db, (await linesOf("a"))[0]!.id)],
    ["put a line back", () => putBack(app.db, "a", "stock")],
    ["reworded a line", async () => rewordLine(app.db, (await linesOf("a"))[0]!.id, "My own words.")],
  ])("leaves it once I %s", async (_what, work) => {
    await work();
    await expect(undo()).rejects.toThrow(kept);
    expect(await jobNow("a")).toMatchObject({ state: "ready" });
  });

  test("removes it with an answer another rule drafted", async () => {
    await add({ deed: "answers" });
    app.answers = [why];
    await runOwnRules(app);
    await undo();
    expect(await jobNow("a")).toMatchObject({ state: null });
  });

  test("leaves it with an answer I had drafted myself", async () => {
    app.answers = [why];
    await draftAnswer(app, "a", "What did you build?");
    await expect(undo()).rejects.toThrow(kept);
  });
});
