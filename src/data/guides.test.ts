import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { allPlaces, type Place } from "./facts";
import { answerCard, finishGuide, finishStep, guideFor } from "./guides";
import { chooseFact, jobById } from "./jobs";
import { gaps } from "./today";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const done = { placeName: "Tidebook in code", factText: "Described a server in Terraform" };
const made = async (): Promise<Place | undefined> => (await allPlaces(app.db)).find((p) => p.name === done.placeName);
const terraformGap = async () => (await gaps(app.db)).find((g) => g.skill === "Terraform");
const terraformAsks = () =>
  app.db.all<{ id: string; jobId: string }>("select id, job_id as jobId from asks where skill = 'Terraform'");

afterEach(() => vi.unstubAllEnvs());

test("a question answered in the evening comes back by my own calendar, not a day late", async () => {
  vi.stubEnv("TZ", "America/New_York");
  const [card] = await app.db.all<{ id: string }>("select id from review_cards where box = 0");
  await answerCard({ ...app, now: () => new Date("2026-12-10T01:30:00Z") }, card!.id, false);
  const kept = await app.db.all("select due_on from review_cards where id = ?", [card!.id]);
  expect(kept).toEqual([{ due_on: "2026-12-10" }]);
});

describe("a guide", () => {
  test("has its project, its books and courses, and its steps in order", async () => {
    const guide = await guideFor(app.db, "Terraform");
    expect(guide).toMatchObject({ project: "Describe one Tidebook server in code", finishedAt: null });
    expect(guide!.resources.map((r) => r.kind)).toEqual(["book", "course"]);
    expect(guide!.steps.map((s) => s.week)).toEqual([1, 1, 2, 2, 3]);
    expect(guide!.steps[0]).toMatchObject({ resourceId: "Terraform-0", done: true });
    expect(guide!.steps[1]).toMatchObject({ done: false });
  });

  test("is nothing for a skill without one", async () => {
    expect(await guideFor(app.db, "Kubernetes")).toBeNull();
  });

  test("says so when a step to tick is gone", async () => {
    await expect(finishStep(app, "gone", true)).rejects.toThrow("That step isn’t here any more.");
  });

  test("remembers a step ticked and unticked", async () => {
    const second = async () => (await guideFor(app.db, "Terraform"))!.steps[1]!.done;
    await finishStep(app, "Terraform-step-1", true);
    expect(await second()).toBe(true);
    await finishStep(app, "Terraform-step-1", false);
    expect(await second()).toBe(false);
  });
});

describe("finishing a guide", () => {
  test("adds a project with one fact that has the skill, and the link as its proof", async () => {
    await finishGuide(app, "Terraform", { ...done, url: "github.com/sam/tidebook" });
    const place = await made();
    expect(place).toMatchObject({ kind: "project" });
    expect(place!.facts).toMatchObject([{ text: done.factText, skills: ["Terraform"], standing: "proven" }]);
    expect(place!.facts[0]!.proofs).toMatchObject([{ kind: "link", url: "https://github.com/sam/tidebook" }]);
    expect((await guideFor(app.db, "Terraform"))!.finishedAt).toBe("2026-12-09T15:00:00.000Z");
  });

  test("closes the gap in every job that asked for the skill", async () => {
    expect(await terraformGap()).toBeDefined();
    await finishGuide(app, "Terraform", done);
    expect(await terraformGap()).toBeUndefined();
    const [ask] = await terraformAsks();
    const job = await jobById(app.db, ask!.jobId);
    expect(job!.asks.find((a) => a.id === ask!.id)).toMatchObject({ fact: done.factText, standing: "word" });
  });

  test("answers an ask the person had said no fact of theirs answered", async () => {
    for (const { id } of await terraformAsks()) await chooseFact(app, id, null);
    await finishGuide(app, "Terraform", done);
    expect(await terraformGap()).toBeUndefined();
  });

  test("with a link that doesn’t open adds nothing, so it can be tried again", async () => {
    app.look = async () => ({ opens: false, title: "" });
    await expect(finishGuide(app, "Terraform", { ...done, url: "https://x.example" })).rejects.toThrow(/doesn’t open/);
    expect(await made()).toBeUndefined();
    expect(await terraformGap()).toBeDefined();
    expect((await guideFor(app.db, "Terraform"))!.finishedAt).toBeNull();
  });

  test("happens once", async () => {
    await finishGuide(app, "Terraform", done);
    await expect(finishGuide(app, "Terraform", done)).rejects.toThrow(/already finished/);
  });

  test("needs a guide, a name and what was done", async () => {
    await expect(finishGuide(app, "Kubernetes", done)).rejects.toThrow(/no guide/);
    await expect(finishGuide(app, "Terraform", { ...done, placeName: " " })).rejects.toThrow(/name/);
    await expect(finishGuide(app, "Terraform", { ...done, factText: " " })).rejects.toThrow(/what you did/);
    await expect(finishGuide(app, "Terraform", { ...done, factText: "a".repeat(601) })).rejects.toThrow(/600/);
  });
});
