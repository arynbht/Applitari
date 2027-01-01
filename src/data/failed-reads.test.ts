import { describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { insert, update } from "./db";
import { failedOn, givenUpOn, noteFailedReads } from "./failed-reads";

async function withJobs(...ids: string[]) {
  let clock = new Date(2026, 11, 9, 7);
  const native = await fakeNative({ now: () => clock });
  await native.db.batch(
    ids.map((id) =>
      insert("jobs", { id, company: "Tidewell", title: id, posting: "Ropes.", found_at: "2026-12-01T00:00:00Z" }),
    ),
  );
  return Object.assign(native, { setDay: (day: number) => (clock = new Date(2026, 11, day, 7)) });
}

const kept = async (native: FakeNative) => {
  const [row] = await native.db.all<{ value: string }>("select value from settings where key = 'failed_reads'");
  return JSON.parse(row!.value) as unknown;
};

describe("postings that couldn't be read", () => {
  test("are given up on after two different days, not two tries", async () => {
    const native = await withJobs("a");
    for (const day of [9, 9]) {
      native.setDay(day);
      await noteFailedReads(native, ["a"]);
    }
    expect(await givenUpOn(native.db)).toEqual(new Set());
    native.setDay(10);
    await noteFailedReads(native, ["a"]);
    expect(await givenUpOn(native.db)).toEqual(new Set(["a"]));
  });

  test("are known from their first failure", async () => {
    const native = await withJobs("a", "b");
    await noteFailedReads(native, ["a"]);
    expect(await failedOn(native.db)).toEqual(new Set(["a"]));
  });

  test("are kept as job ids and days only", async () => {
    const native = await withJobs("a", "b");
    await noteFailedReads(native, ["a", "b"]);
    native.setDay(10);
    await noteFailedReads(native, ["a"]);
    expect(await kept(native)).toEqual({ a: ["2026-12-09", "2026-12-10"], b: ["2026-12-09"] });
  });

  test("are forgotten once the job closed, was read or is gone", async () => {
    const native = await withJobs("open", "shut", "read", "gone");
    await noteFailedReads(native, ["open", "shut", "read", "gone"]);
    await native.db.batch([
      update("jobs", { closed_at: "2026-12-09T00:00:00Z" }, { id: "shut" }),
      update("jobs", { read_at: "2026-12-09T00:00:00Z" }, { id: "read" }),
      { sql: "delete from jobs where id = 'gone'" },
    ]);
    await noteFailedReads(native, []);
    expect(await kept(native)).toEqual({ open: ["2026-12-09"] });
  });
});
