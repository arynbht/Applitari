import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { listJobs } from "@/data/jobs";
import { latestLook } from "@/data/looks";
import { savedSearches } from "@/data/searches";
import { todaysJobs } from "@/data/today";
import { reason } from "@/domain/doubts";
import { fits, fitsAny } from "@/domain/rules";
import { fillSample, fillSent, SAMPLE_NOW } from "./fill";
import { fillSearches } from "./searches";

async function sample() {
  const { db } = await fakeNative();
  await fillSample(db);
  await fillSent(db);
  const today = await todaysJobs(db);
  await fillSearches(db);
  return { db, today };
}

test("the sample's morning adds up: 46 found, 39 left out, seven shown", async () => {
  const { db } = await sample();
  const { postings, sources } = (await latestLook(db))!;
  const by = (name: "source" | "why") =>
    postings.reduce<Record<string, number>>((all, p) => {
      const key = String(p[name]);
      return { ...all, [key]: (all[key] ?? 0) + 1 };
    }, {});
  expect(by("source")).toEqual({ boards: 29, himalayas: 17 });
  expect(by("why")).toEqual({ null: 7, no_fit: 24, same: 9, seen: 6 });
  expect(sources.map((s) => s.asked.length)).toEqual([11, 6]);
});

test("each new job is in one search, and what is said not to fit fits none", async () => {
  const { db } = await sample();
  const searches = await savedSearches(db);
  const { postings } = (await latestLook(db))!;
  const fresh = new Set(postings.filter((p) => p.why === null).map((p) => p.jobId));
  const jobs = (await listJobs(db))
    .filter((job) => fresh.has(job.id))
    .map((job) => ({ ...job, remote: job.remote === 1 }));
  expect(searches.map((search) => jobs.filter((job) => fits(job, search)).length)).toEqual([1, 4, 2]);
  for (const { title, place } of postings.filter((p) => p.why === "no_fit")) {
    const posting = { title, place, remote: place.startsWith("Remote"), payMin: null, payMax: null };
    expect(fitsAny(posting, searches), `${title}, ${place}`).toBe(false);
  }
});

test("two don't add up, for reasons the app's own rules found", async () => {
  const { db } = await sample();
  const doubtful = (await listJobs(db)).filter((job) => job.doubts.length > 0);
  const now = new Date(SAMPLE_NOW);
  expect(doubtful.map((job) => [job.company, job.doubts.map((doubt) => reason(doubt, job, now))])).toEqual([
    ["Cawdor Systems", ["First posted 74 days ago", "Put up again on October 27 and November 24"]],
    ["Ferrowby Staffing", ["Asks you to pay $85 for a background check", "Wants to move to a private chat"]],
  ]);
});

test("the new jobs change nothing on Today", async () => {
  const { db, today } = await sample();
  expect(await todaysJobs(db)).toEqual(today);
});
