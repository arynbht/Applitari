import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { followedBoards } from "@/data/boards";
import { insert, update } from "@/data/db";
import { failedOn } from "@/data/failed-reads";
import { readAllOf } from "./read-all";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await app.db.batch([
    insert("boards", { id: "b", kind: "lever", token: "quillon", company: "Quillon", created_at: "now" }),
    ...["1", "2", "3"].map((n) => job(n)),
  ]);
});

const job = (id: string, more = {}) =>
  insert("jobs", {
    id,
    board_id: "b",
    source_id: id,
    company: "Quillon",
    title: "Rigger",
    posting: "We need ropes and knots.",
    found_at: `2026-12-0${id}`,
    ...more,
  });
const asks = {
  asks: ["ropes", "knots"].map((word) => ({ text: word, quote: word, skill: "", must: true, factId: null })),
};
const steps: string[] = [];
const watch = { onStep: (gone: number, all: number) => void steps.push(`${gone} of ${all}`), stopped: () => false };
const unread = async () => (await followedBoards(app.db))[0]!.unread;

test("reads every one, and counts only what is open, unread and not odd", async () => {
  await app.db.batch([
    job("4", { skipped_at: "now" }),
    job("5", { closed_at: "now" }),
    job("6", { first_posted_at: "2026-01-01T00:00:00Z" }),
    insert("doubts", { job_id: "6", kind: "old", quote: "" }),
  ]);
  expect(await unread()).toBe(3);
  app.answers = [asks, asks, asks];
  steps.length = 0;
  expect(await readAllOf(app, "b", watch)).toBe("3 of 3 read.");
  expect(steps).toEqual(["0 of 3", "1 of 3", "2 of 3"]);
  expect(await unread()).toBe(0);
});

test("stops at the day's limit and says so", async () => {
  await app.db.batch([update("settings", { value: "1" }, { key: "daily_limit" })]);
  app.answers = [asks];
  expect(await readAllOf(app, "b", watch)).toMatch(/^1 of 3 read\. That is today’s limit/);
});

test("goes on after a posting that can't be read, and stops when Claude can't be reached", async () => {
  app.answers = [{ asks: [] }, asks, new Error("Claude Code isn’t on this computer.")];
  expect(await readAllOf(app, "b", watch)).toBe("1 of 3 read. 1 couldn’t be read. Claude Code isn’t on this computer.");
  expect([...(await failedOn(app.db))]).toEqual(["3"]);
});

test("stops when asked to", async () => {
  app.answers = [asks];
  let gone = 0;
  const said = await readAllOf(app, "b", { onStep: () => (gone += 1), stopped: () => gone === 1 });
  expect(said).toBe("1 of 3 read.");
});
