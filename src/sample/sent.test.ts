import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { sentJobs, whatWorks } from "@/data/sent";
import { gaps, todaysJobs } from "@/data/today";
import { fillSample, fillSent, SAMPLE_NOW } from "./fill";

test("the sample has applications out, one gone quiet, and they change nothing on Today", async () => {
  const { db } = await fakeNative();
  await fillSample(db);
  const before = [await gaps(db), await todaysJobs(db)];
  await fillSent(db);
  const sent = await sentJobs(db, new Date(SAMPLE_NOW));
  expect(sent.map((job) => job.state)).toEqual(["sent", "interview", "sent", "interview", "rejected"]);
  expect(sent.filter((job) => job.quiet).map((job) => job.company)).toEqual(["Osier Library Trust"]);
  expect((await whatWorks(db))?.all).toEqual({ sent: 5, replied: 3 });
  expect([await gaps(db), await todaysJobs(db)]).toEqual(before);
});
