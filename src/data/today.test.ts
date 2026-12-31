import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { todaysJobs } from "./today";

test("the job I have open stays, even when five better ones come in", async () => {
  const { db } = await fakeNative();
  await fillSample(db);
  const ids = async (most: number, open?: string) => (await todaysJobs(db, most, open)).map((job) => job.id);
  const all = await ids(Infinity);
  const [last] = all.slice(-1);
  expect(await ids(3)).toEqual(all.slice(0, 3));
  expect(await ids(3, last)).toEqual([...all.slice(0, 2), last]);
  expect(await ids(3, all[1])).toEqual(all.slice(0, 3));
  expect(await ids(3, "gone")).toEqual(all.slice(0, 3));
});
