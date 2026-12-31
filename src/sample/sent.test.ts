import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { preparation } from "@/data/interviews";
import { sentJobs, unsentJobs, whatWorks } from "@/data/sent";
import { gaps, todaysJobs } from "@/data/today";
import { clockOf } from "@/domain/days";
import { statusOf } from "@/domain/applied";
import { whatGotInterviews } from "@/domain/going";
import { draftFollowUp } from "@/work/follow-up";
import { fillSample, fillSent, SAMPLE_NOW, writtenAlready } from "./fill";

async function sample() {
  const app = await fakeNative({ now: () => new Date(SAMPLE_NOW), askClaude: async (q) => writtenAlready(q) });
  await fillSample(app.db);
  const before = await todaysJobs(app.db);
  await fillSent(app.db);
  return { app, before };
}

test("the sample has eight out, two gone quiet, and one form filled in", async () => {
  const { app } = await sample();
  const sent = await sentJobs(app.db, new Date(SAMPLE_NOW));
  expect(sent.map((job) => [job.company, statusOf(job), job.waited])).toEqual([
    ["Penrose Ferries", "Sent", 2],
    ["Fennick Health", "Interview", 6],
    ["Merrowdale Schools", "No answer", 11],
    ["Osier Library Trust", "No answer", 13],
    ["Larkspur Maps", "No answer", 16],
    ["Brae Water", "Interview", 7],
    ["Quill and Harbor", "No", 12],
    ["Copperwick Savings", "No", 4],
  ]);
  expect(sent.filter((job) => job.quiet).map((job) => job.company)).toEqual([
    "Merrowdale Schools",
    "Osier Library Trust",
  ]);
  expect((await whatWorks(app.db))?.all).toEqual({ sent: 8, replied: 4 });
  expect(whatGotInterviews(sent)?.main).toMatch(/^Both interviews came from jobs where you can prove three things/);
  expect(await unsentJobs(app.db)).toMatchObject([{ company: "Corbin Medical", state: "filled", on: "2026-12-08" }]);
});

test("they change nothing on Today but the form that was filled in", async () => {
  const { app, before } = await sample();
  const but = (jobs: typeof before) => jobs.filter((job) => job.id !== "corbin");
  expect(but(await todaysJobs(app.db))).toEqual(but(before));
});

test("what to learn first stays the same, and what the sent ones ask for is counted too", async () => {
  const { app } = await sample();
  const wanted = await gaps(app.db);
  expect(wanted[0]!.skill).toBe("Terraform");
  expect(wanted.map((g) => g.skill)).toContain("FHIR");
});

test("the sample's follow-ups pass the checks Claude's do", async () => {
  const { app } = await sample();
  for (const job of ["osier", "merrowdale"]) expect((await draftFollowUp(app, job)).text).toMatch(/^Hello, I applied/);
});

test("every sample interview has worded notes that lean on the fact that answers it", async () => {
  const { app } = await sample();
  expect(clockOf(app.now()).slice(0, 10)).toBe("2026-12-09");
  for (const job of ["fennick", "brae"]) {
    const it = (await preparation(app.db, job))!;
    expect(it.questions.length).toBeGreaterThan(3);
    for (const q of it.questions) {
      expect(q.question, q.ask).toBeTruthy();
      expect(q.notes.start, q.ask).toBeTruthy();
    }
  }
});
