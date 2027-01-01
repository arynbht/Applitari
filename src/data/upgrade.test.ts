import { expect, test } from "vitest";
import { fakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { insert, update, type Db } from "./db";
import { olderDb } from "./memory";
import { takeBackAct } from "./own-rules";

/** Version 1 as a person who used it left it: every state, answers, history and learning. */
async function usedVersionOne() {
  const { db, upgrade } = await olderDb(1);
  await fillSample(db);
  const then = "2026-11-30T09:00:00Z";
  const approve = (job_id: string) => update("applications", { state: "approved", approved_at: then }, { job_id });
  const send = (job_id: string) => update("applications", { state: "sent", sent_at: then }, { job_id });
  await db.batch([
    ...["ashgrove", "corbin", "palmetto", "linden", "marlow", "osprey", "brisco"].map(approve),
    update("applications", { state: "filled" }, { job_id: "corbin" }),
    ...["palmetto", "linden", "marlow", "osprey"].map(send),
    update("applications", { state: "interview" }, { job_id: "linden" }),
    update("applications", { state: "offer" }, { job_id: "linden" }),
    update("applications", { state: "rejected" }, { job_id: "marlow" }),
    insert("application_events", { job_id: "palmetto", at: then, what: "followed_up" }),
    insert("claude_runs", { id: "run", day: "2026-11-30", started_at: then, purpose: "Read", model: "haiku" }),
  ]);
  return { db, upgrade };
}

const TABLES = `select name from sqlite_schema where type = 'table' and name not like 'sqlite\\_%' escape '\\'`;

async function everything(db: Db): Promise<Record<string, unknown[]>> {
  const names = await db.all<{ name: string }>(TABLES);
  return Object.fromEntries(
    await Promise.all(names.map(async ({ name }) => [name, await db.all(`select rowid, * from ${name}`)] as const)),
  );
}

const rules = async (db: Db) =>
  db.all<{ type: string; name: string; on: string }>(
    `select type, name, tbl_name as "on" from sqlite_schema where name not like 'sqlite\\_%' escape '\\'`,
  );

test("an update keeps every row a person had, in every table", async () => {
  const { db, upgrade } = await usedVersionOne();
  const before = await everything(db);
  expect(before.application_answers!.length).toBeGreaterThan(20);
  upgrade();
  const after = await everything(db);
  // The old rules are the one thing that moves: they become the first search.
  before.settings = before.settings!.filter((row) => (row as { key: string }).key !== "rules");
  after.settings = after.settings!.filter((row) => (row as { key: string }).key !== "never_show");
  expect(after.searches).toMatchObject([{ places: "[]", remote: 0, min_pay: null }]);
  for (const [name, rows] of Object.entries(before)) {
    expect(after[name], name).toEqual(rows.map((row): unknown => expect.objectContaining(row as object)));
  }
});

test("an update keeps every table, view, trigger and index, and breaks no link between rows", async () => {
  const { db, upgrade } = await usedVersionOne();
  const before = await rules(db);
  upgrade();
  expect(await rules(db)).toEqual(expect.arrayContaining(before));
  expect(await db.all("pragma foreign_key_check")).toEqual([]);
  expect(await db.all("pragma integrity_check")).toEqual([{ integrity_check: "ok" }]);
  expect(await db.all("select name from sqlite_temp_schema")).toEqual([]);
  const links = await db.all<{ table: string }>(`select "table" from pragma_foreign_key_list('application_answers')`);
  expect(links).toEqual([{ table: "applications" }]);
});

test("a reply from before the update keeps its day, and one that never came has none", async () => {
  const { db, upgrade } = await usedVersionOne();
  const history = await db.all<{ job_id: string; at: string }>(
    "select job_id, at from application_events where what in ('interview', 'offer', 'rejected') order by id",
  );
  upgrade();
  const [linden] = await db.all("select answered_at, heard_at from applications where job_id = 'linden'");
  const mine = history.filter((h) => h.job_id === "linden").map((h) => h.at);
  expect(linden).toEqual({ answered_at: mine[0], heard_at: mine[1] });
  expect(await db.all("select 1 from applications where state = 'sent' and heard_at is not null")).toEqual([]);
});

test("the promises still hold on an updated database", async () => {
  const { db, upgrade } = await usedVersionOne();
  upgrade();
  const jump = update("applications", { state: "sent", sent_at: "now" }, { job_id: "tidewell" });
  await expect(db.batch([jump])).rejects.toThrow(/Approve it first/);
  await expect(db.batch([{ sql: "delete from application_answers where job_id = 'ashgrove'" }])).rejects.toThrow(
    /already approved/,
  );
  await db.batch([update("facts", { text: "Made timetables load faster." }, { id: "timetable" })]);
  expect(await db.all("select job_id from applications where state in ('approved', 'filled')")).not.toContainEqual({
    job_id: "corbin",
  });
  expect(await db.all("select state from applications where job_id = 'palmetto'")).toEqual([{ state: "sent" }]);
});

test("a résumé a rule made before the update can still be taken back, unless a line is left out of it", async () => {
  const { db, upgrade } = await olderDb(8);
  await fillSample(db);
  const at = "2026-12-09T11:00:00Z";
  await db.batch([
    insert("own_rules", { id: "r", when_it: "nothing_missing", do_it: "resume", created_at: at }),
    ...["palmetto", "ashgrove"].map((job_id) => insert("own_rule_acts", { rule_id: "r", job_id, did: "resume", at })),
  ]);
  const [line] = await db.all<{ id: string }>("select id from resume_lines where resume_id = 'ashgrove-resume'");
  // As that version left a line out.
  await db.batch([
    {
      sql: `insert into left_out_lines (resume_id, fact_id, position, text)
        select resume_id, fact_id, position, text from resume_lines where id = ?`,
      params: [line!.id],
    },
    { sql: "delete from resume_lines where id = ?", params: [line!.id] },
  ]);
  upgrade();
  const undo = async (job: string) => takeBackAct({ ...(await fakeNative()), db }, "r", job, "resume");
  await undo("palmetto");
  await expect(undo("ashgrove")).rejects.toThrow("You have worked on that résumé since");
  expect(await db.all("select job_id from resumes where job_id in ('palmetto', 'ashgrove')")).toEqual([
    { job_id: "ashgrove" },
  ]);
});

test("the companies I follow keep their jobs, and SmartRecruiters can be one of them", async () => {
  const { db, upgrade } = await olderDb(9);
  await fillSample(db);
  const company = { company: "Tidewell", created_at: "2026-12-01T09:00:00Z" };
  await db.batch([
    insert("boards", { id: "gone", kind: "lever", token: "old", ...company, unfollowed_at: "2026-12-02T09:00:00Z" }),
    insert("boards", { id: "b", kind: "ashby", token: "tidewell", ...company, problem: "It may work later." }),
    update("jobs", { board_id: "b", source_id: "1" }, { id: "tidewell" }),
    update("jobs", { board_id: "gone", source_id: "2" }, { id: "ashgrove" }),
  ]);
  const before = [await db.all("select rowid, * from boards"), await db.all("select rowid, * from jobs")];
  upgrade();
  expect([await db.all("select rowid, * from boards"), await db.all("select rowid, * from jobs")]).toEqual(before);
  expect(await db.all("pragma foreign_key_check")).toEqual([]);
  await db.batch([insert("boards", { id: "s", kind: "smartrecruiters", token: "Tidewell", ...company })]);
  await expect(db.batch([insert("boards", { id: "x", kind: "elsewhere", token: "t", ...company })])).rejects.toThrow(
    /CHECK/,
  );
  await db.batch([{ sql: "delete from boards where id = 'b'" }]);
  expect(await db.all("select board_id from jobs where id = 'tidewell'")).toEqual([{ board_id: null }]);
});
