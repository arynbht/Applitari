import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import type { Posting } from "@/domain/posting";
import { formJobs } from "./applications";
import { addBoard, followedBoards, stopFollowing, type Board } from "./boards";
import { insert, update } from "./db";
import { saveFound } from "./found";

let app: FakeNative;
let board: Board;
beforeEach(async () => {
  app = await fakeNative();
  board = await addBoard(app, { kind: "lever", token: "tidewell", company: "Tidewell" });
});

const posting = (sourceId: string, more: Partial<Posting> = {}): Posting => ({
  sourceId,
  url: `https://jobs.lever.co/tidewell/${sourceId}`,
  title: `Engineer ${sourceId}`,
  place: "Boston",
  remote: false,
  payMin: null,
  payMax: null,
  text: "Build boats.\nKeep them afloat.",
  ...more,
});
const save = (...ids: string[]) =>
  saveFound(
    app,
    board,
    ids.map((id) => posting(id)),
  );
const open = async () =>
  (
    await app.db.all<{ sourceId: string }>(
      "select source_id as sourceId from jobs where closed_at is null order by source_id",
    )
  ).map((job) => job.sourceId);

async function applyTo(sourceId: string) {
  const [job] = await app.db.all<{ id: string }>("select id from jobs where source_id = ?", [sourceId]);
  await app.db.batch([
    insert("resumes", { id: "r", job_id: job!.id, created_at: "now" }),
    insert("applications", { job_id: job!.id, resume_id: "r" }),
    update("applications", { state: "approved", approved_at: "now" }, { job_id: job!.id }),
    update("applications", { state: "sent", sent_at: "now" }, { job_id: job!.id }),
  ]);
}

describe("jobs found on a board", () => {
  test("are added once, with what the board said", async () => {
    expect(await save("a", "b")).toEqual({ added: 2, closed: 0 });
    expect(await save("a", "b")).toEqual({ added: 0, closed: 0 });
    const [first] = await app.db.all(
      "select company, title, posting, found_at as foundAt from jobs order by source_id",
    );
    expect(first).toEqual({
      company: "Tidewell",
      title: "Engineer a",
      posting: "Build boats.\nKeep them afloat.",
      foundAt: "2026-12-09T15:00:00.000Z",
    });
  });

  test("close when they leave the board and reopen when they come back", async () => {
    await save("a", "b");
    expect(await save("a")).toEqual({ added: 0, closed: 1 });
    expect(await open()).toEqual(["a"]);
    expect(await save("a")).toEqual({ added: 0, closed: 0 });
    expect(await save("a", "b")).toEqual({ added: 0, closed: 0 });
    expect(await open()).toEqual(["a", "b"]);
  });

  test("are left alone once I have applied", async () => {
    await save("a");
    await applyTo("a");
    expect(await save()).toEqual({ added: 0, closed: 0 });
    expect(await open()).toEqual(["a"]);
  });

  test("don't touch another board's jobs", async () => {
    await save("a");
    const other = await addBoard(app, { kind: "ashby", token: "tidewell", company: "Tidewell" });
    await saveFound(app, other, []);
    expect(await open()).toEqual(["a"]);
  });

  test("are kept when a posting is very long or listed twice", async () => {
    const long = posting("a", { text: "⛵".repeat(70_000) });
    expect(await saveFound(app, board, [long, long])).toEqual({ added: 1, closed: 0 });
  });

  test("follow one board once", async () => {
    expect(await addBoard(app, { kind: "lever", token: "tidewell", company: "Again" })).toEqual(board);
  });
});

describe("following", () => {
  test("lists what I follow, with when it was checked and what went wrong", async () => {
    expect(await followedBoards(app.db)).toEqual([expect.objectContaining({ checkedAt: null, problem: null })]);
    await app.db.batch([update("boards", { checked_at: "then", problem: "No answer." }, { id: board.id })]);
    expect(await followedBoards(app.db)).toEqual([{ ...board, checkedAt: "then", problem: "No answer.", unread: 0 }]);
  });

  const kept = () => app.db.all("select id, unfollowed_at as unfollowedAt from boards");
  const boardsOfJobs = () => app.db.all("select board_id as boardId from jobs");

  test("stopping keeps the jobs, and the company they came from", async () => {
    await save("a");
    await stopFollowing(app, board.id);
    expect(await followedBoards(app.db)).toEqual([]);
    expect(await open()).toEqual(["a"]);
    expect(await boardsOfJobs()).toEqual([{ boardId: board.id }]);
    expect(await kept()).toEqual([{ id: board.id, unfollowedAt: "2026-12-09T15:00:00.000Z" }]);
  });

  test("stopping forgets a company with no jobs here", async () => {
    await stopFollowing(app, board.id);
    expect(await kept()).toEqual([]);
  });

  test("following a company again brings it back with its jobs", async () => {
    await save("a");
    await stopFollowing(app, board.id);
    expect(await addBoard(app, { kind: "lever", token: "tidewell", company: "Tidewell" })).toEqual(board);
    expect(await followedBoards(app.db)).toEqual([expect.objectContaining({ id: board.id })]);
    expect(await kept()).toEqual([{ id: board.id, unfollowedAt: null }]);
    expect(await boardsOfJobs()).toEqual([{ boardId: board.id }]);
  });

  test("a job's form is still found by its board once I stop following the company", async () => {
    await save("a");
    await stopFollowing(app, board.id);
    expect(await formJobs(app.db)).toEqual([
      expect.objectContaining({ sourceId: "a", boardKind: "lever", boardToken: "tidewell" }),
    ]);
  });
});
