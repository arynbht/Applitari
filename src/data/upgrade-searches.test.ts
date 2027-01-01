import { describe, expect, test } from "vitest";
import { insert, update, type Db } from "./db";
import { olderDb } from "./memory";
import { exportAll } from "./settings";
import { everySearch, savedSearches } from "./searches";

/** What happens to the file of someone who already uses the app. */

const RULES = { titles: ["engineer", "web"], places: ["Boston"], remote: true, minPay: 120000, avoid: ["Acme"] };

async function versionOne(rules: unknown = RULES) {
  const older = await olderDb(1);
  await older.db.batch([update("settings", { value: JSON.stringify(rules) }, { key: "rules" })]);
  return older;
}

const job = (id: string, more: Record<string, string | number> = {}) =>
  insert("jobs", { id, company: "Tidewell", title: "Engineer", posting: "We need ropes.", found_at: "then", ...more });

/** Every kind of thing a person can have saved by now. */
async function fill(db: Db) {
  await db.batch([
    update("person", { name: "Robin Vale", email: "r@example.com" }, { id: 1 }),
    insert("settings", { key: "bridge_key", value: '"key"' }),
    insert("settings", { key: "no_match", value: '["ask-pasted"]' }),
    insert("places", { id: "p", kind: "work", name: "Harbor", created_at: "then" }),
    insert("facts", { id: "f", place_id: "p", text: "Tied the ropes", created_at: "then" }),
    insert("boards", { id: "b", kind: "lever", token: "tidewell", company: "Tidewell", created_at: "then" }),
    job("board", { board_id: "b", source_id: "1", place: "Remote in the US", url: "https://x.example/1" }),
    job("pasted", { read_at: "then", place: "Remote, Canada", pay_max: 90000 }),
    job("shut", { board_id: "b", source_id: "2", closed_at: "then", place: "Remotely, Texas" }),
    job("passed", { skipped_at: "then", pay_min: 5 }),
    job("sent", { read_at: "then" }),
    insert("asks", { id: "ask", job_id: "pasted", position: 1, text: "Ropes", quote: "ropes" }),
    insert("matches", { ask_id: "ask", fact_id: "f", chosen_by: "you" }),
    insert("resumes", { id: "r", job_id: "sent", created_at: "then" }),
    insert("resume_lines", { id: "l", resume_id: "r", fact_id: "f", position: 1, text: "Tied the ropes" }),
    insert("applications", { job_id: "sent", resume_id: "r" }),
    insert("application_answers", { job_id: "sent", key: "why", question: "Why?", answer: "Because." }),
    update("applications", { state: "approved", approved_at: "then" }, { job_id: "sent" }),
    update("applications", { state: "sent", sent_at: "then" }, { job_id: "sent" }),
  ]);
}

describe("a file from the first version", () => {
  test("keeps every row it had", async () => {
    const { db, upgrade } = await versionOne();
    await fill(db);
    const before = await exportAll(db);
    upgrade();
    const after = await exportAll(db);
    for (const [table, rows] of Object.entries(before)) {
      if (table === "settings") continue;
      const columns = Object.keys(rows[0] ?? {});
      const kept = after[table]!.map((row) =>
        Object.fromEntries(columns.map((column) => [column, (row as Record<string, unknown>)[column]])),
      );
      expect(kept, table).toEqual(rows);
    }
    const others = (rows: unknown[]) =>
      (rows as { key: string }[]).filter(({ key }) => key !== "rules" && key !== "never_show");
    expect(others(after.settings!)).toEqual(others(before.settings!));
  });

  test("turns what I'd consider into my first search, and keeps the companies I never want", async () => {
    const { db, upgrade } = await versionOne();
    upgrade();
    expect(await savedSearches(db)).toEqual([
      {
        id: "first",
        name: "My first search",
        titles: ["engineer", "web"],
        places: ["Boston"],
        remote: true,
        minPay: 120000,
        payCurrency: "USD",
      },
    ]);
    expect(await everySearch(db)).toEqual({ neverShow: ["Acme"], country: "" });
    expect(await db.all("select 1 from settings where key = 'rules'")).toEqual([]);
  });

  test.each([
    ["no places is still anywhere", { ...RULES, places: [] }, { places: [], remote: false }],
    ["no remote jobs is still none", { ...RULES, remote: false }, { places: ["Boston"], remote: false }],
    ["any pay is still any", { ...RULES, minPay: null }, { minPay: null }],
    ["a least pay of nothing is any", { ...RULES, minPay: 0 }, { minPay: null }],
    ["half a setting still opens", {}, { titles: [], places: [], remote: false, minPay: null }],
  ])("%s", async (_, rules, search) => {
    const { db, upgrade } = await versionOne(rules);
    upgrade();
    expect((await savedSearches(db))[0]).toMatchObject(search);
  });

  test("has the pay it saved in dollars, which is all it read before", async () => {
    const { db, upgrade } = await versionOne();
    await fill(db);
    upgrade();
    expect(await db.all("select distinct pay_currency as c from jobs")).toEqual([{ c: "USD" }]);
  });

  test("knows which saved jobs are remote, and makes up no date for any", async () => {
    const { db, upgrade } = await versionOne();
    await fill(db);
    upgrade();
    const jobs = await db.all<{ id: string; remote: number }>(
      "select id, remote from jobs where remote = 1 order by id",
    );
    expect(jobs.map((j) => j.id)).toEqual(["board", "pasted", "shut"]);
    expect(
      await db.all(
        "select 1 from jobs where coalesce(first_posted_at, updated_at, closes_at, public_list, left_at) is not null",
      ),
    ).toEqual([]);
  });
});
