import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample, fillSent } from "@/sample/fill";
import { insert, update } from "./db";
import {
  addAsked,
  addInterview,
  addToAsk,
  changeInterview,
  isPrivateToAsk,
  preparation,
  removeInterview,
  removeQuestion,
  saidIt,
  savePlan,
} from "./interviews";
import { sentJobs } from "./sent";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
});
const ready = async (id: string) => (await preparation(app.db, id))!;
const time = { day: "2026-12-15", at: "09:00", minutes: 30, how: "phone" as const };

test("something private a posting asks for is never prepared for", async () => {
  await app.db.batch([
    update("jobs", { posting: "Protected veteran status. Python." }, { id: "larkspur" }),
    insert("asks", { id: "v", job_id: "larkspur", position: 90, text: "Protected veteran status", quote: "veteran" }),
  ]);
  expect((await ready("larkspur")).questions.map((q) => q.askId)).not.toContain("v");
  const ref = { askId: "v", question: "What is your protected veteran status?" };
  await expect(savePlan(app, ref, "I served")).rejects.toThrow("never kept");
});

test("there is nothing to prepare for a job that hasn't gone out", async () => {
  expect(await preparation(app.db, "tidewell")).toBeNull();
  expect(await preparation(app.db, "made-up")).toBeNull();
});

describe("an interview", () => {
  test("means they want to talk, and brings questions to ask them", async () => {
    await addInterview(app, "penrose", time, "2026-12-08");
    const job = (await sentJobs(app.db, app.now())).find((j) => j.jobId === "penrose")!;
    expect(job).toMatchObject({ state: "interview", heardOn: "2026-12-08", interviews: [time] });
    expect((await ready("penrose")).toAsk.map((q) => q.question)).toEqual([
      "Where does “Make slow pages fast” come up in this job?",
      "Where does “Python services” come up in this job?",
    ]);
  });

  test("leaves nothing behind when it can't be saved", async () => {
    await expect(addInterview(app, "penrose", { ...time, day: "2026-02-31" })).rejects.toThrow();
    await expect(addInterview(app, "penrose", { ...time, minutes: 2 })).rejects.toThrow("how many minutes");
    await expect(addInterview(app, "penrose", { ...time, day: "" })).rejects.toThrow("Choose the day");
    const it = await ready("penrose");
    expect([it.interviews, it.toAsk]).toEqual([[], []]);
    expect((await sentJobs(app.db, app.now()))[0]).toMatchObject({ jobId: "penrose", state: "sent" });
  });

  test("after an offer doesn't take the offer back", async () => {
    await app.db.batch([{ sql: "update applications set state = 'offer' where job_id = 'brae'" }]);
    await addInterview(app, "brae", time);
    expect((await sentJobs(app.db, app.now())).find((j) => j.jobId === "brae")).toMatchObject({ state: "offer" });
  });

  test("they come in the order they happen, and can be moved or called off", async () => {
    await addInterview(app, "fennick", { ...time, day: "2026-12-12" });
    const [first] = (await ready("fennick")).interviews;
    expect(first!.day).toBe("2026-12-12");
    await changeInterview(app, first!.id, { ...time, day: "2026-12-20" });
    expect((await ready("fennick")).interviews.map((i) => i.day)).toEqual(["2026-12-14", "2026-12-20"]);
    await removeInterview(app, first!.id);
    expect((await ready("fennick")).interviews).toHaveLength(1);
  });
});

describe("a question from their posting", () => {
  const ask = "penrose-1";
  test("starts plain, and keeps my plan and when I said it", async () => {
    const [, before] = (await ready("penrose")).questions;
    expect(before).toMatchObject({ askId: ask, question: null, plan: "", saidOn: null });
    const ref = { askId: ask, question: "Plain?" };
    await savePlan(app, ref, " Talk about boats. ");
    await saidIt(app, ref);
    expect((await ready("penrose")).questions[1]).toMatchObject({
      question: null,
      plan: "Talk about boats.",
      saidOn: "2026-12-09",
    });
  });
});

describe("what they really asked", () => {
  test("is there for the next interview, with any employer", async () => {
    const [first] = (await ready("brae")).interviews;
    await addAsked(app, "brae", first!.id, "Why boats?\n\n  What broke last?  ");
    const next = (await ready("fennick")).asked;
    expect(next.map((q) => q.question)).toContain("What broke last?");
    expect(next[0]).toMatchObject({ company: "Brae Water", on: "2026-12-03" });
    await savePlan(app, { id: next[0]!.id }, "Say so.");
    await saidIt(app, { id: next[0]!.id });
    expect((await ready("brae")).asked[0]).toMatchObject({ plan: "Say so.", saidOn: "2026-12-09" });
    await removeQuestion(app, next[0]!.id);
    expect((await ready("fennick")).asked).toHaveLength(next.length - 1);
  });

  test("never keeps one about me, but does keep one about the work with blind users", async () => {
    const [first] = (await ready("brae")).interviews;
    await expect(addAsked(app, "brae", first!.id, "Why boats?\nHow old are you?")).rejects.toThrow(/never kept/);
    expect((await ready("brae")).asked).toHaveLength(2);
    expect(isPrivateToAsk("How do you test a page for blind users?")).toBe(false);
    expect(isPrivateToAsk("Do you have a disability?")).toBe(true);
  });

  test("needs a question, and keeps what I plan to ask them apart", async () => {
    const [first] = (await ready("brae")).interviews;
    await expect(addAsked(app, "brae", first!.id, " \n ")).rejects.toThrow("at least one");
    await addToAsk(app, "brae", "Who is on call?");
    expect((await ready("brae")).toAsk.at(-1)!.question).toBe("Who is on call?");
  });
});
