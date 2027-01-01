import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve, markFilled, markSent } from "./applications";
import { insert, type Db } from "./db";
import { saveCountry } from "./searches";
import { saveUsajobsAccess } from "./usajobs";
import {
  claudeUse,
  clearDeleted,
  eraseAll,
  exportAll,
  savedPerson,
  savePerson,
  saveDailyLimit,
  saveUploadKind,
} from "./settings";

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
  await fillSample(db);
  await approve(app, "tidewell");
  await approve(app, "palmetto");
  await markSent(app, "palmetto");
  await db.batch([
    insert("settings", { key: "bridge_key", value: '"secret-key-of-mine"' }),
    insert("boards", { id: "b", kind: "lever", token: "tidewell", company: "Tidewell", created_at: "now" }),
  ]);
});

const tables = async (from: Db) =>
  (
    await from.all<{ name: string }>(
      "select name from sqlite_schema where type = 'table' and name not like 'sqlite\\_%' escape '\\'",
    )
  ).map((t) => t.name);

const run = (n: number, day = "2026-12-09") =>
  insert("claude_runs", {
    id: `run-${n}`,
    day,
    started_at: `${day}T10:${String(n).padStart(2, "0")}:00.000Z`,
    purpose: `Question ${n}`,
    model: "haiku",
  });

describe("exporting everything", () => {
  test("has every table and every row, sent applications included", async () => {
    const all = await exportAll(db);
    expect(Object.keys(all).sort()).toEqual((await tables(db)).sort());
    for (const name of Object.keys(all).filter((n) => n !== "settings")) {
      expect(all[name], name).toEqual(await db.all(`select * from ${name}`));
    }
    expect(all.applications).toContainEqual(expect.objectContaining({ job_id: "palmetto", state: "sent" }));
    expect(JSON.parse(JSON.stringify(all))).toEqual(all);
  });

  test("leaves out the extension's key and the one for USAJOBS, and nothing else from the settings", async () => {
    await saveUsajobsAccess({ ...(await fakeNative()), db }, { email: "ines@example.com", key: "a-key-for-usajobs" });
    const all = await exportAll(db);
    expect(JSON.stringify(all)).not.toContain("secret-key-of-mine");
    expect(JSON.stringify(all)).not.toContain("a-key-for-usajobs");
    expect(all.settings!.map((s) => (s as { key: string }).key).sort()).toEqual(["daily_limit", "never_show"]);
  });

  test("includes a table added later", async () => {
    await db.batch([{ sql: "create table later (word text)" }, insert("later", { word: "kept" })]);
    expect((await exportAll(db)).later).toEqual([{ word: "kept" }]);
  });
});

describe("erasing everything", () => {
  test("leaves the app as new, though applications were approved and sent", async () => {
    expect((await exportAll(db)).application_answers).not.toEqual([]);
    await eraseAll(db);
    expect(await exportAll(db)).toEqual(await exportAll((await fakeNative()).db));
    expect(await db.all("select 1 from settings where key = 'bridge_key'")).toEqual([]);
  });

  test("empties a table added later", async () => {
    await db.batch([{ sql: "create table later (word text)" }, insert("later", { word: "gone" })]);
    await eraseAll(db);
    expect(await db.all("select * from later")).toEqual([]);
  });

  test("erases nothing when it can't erase all of it", async () => {
    await db.batch([
      {
        sql: "create trigger no before delete on places begin select raise(abort, 'Not that one.'); end",
      },
    ]);
    const before = await exportAll(db);
    await expect(eraseAll(db)).rejects.toThrow("Not that one.");
    expect(await exportAll(db)).toEqual(before);
  });

  test("still holds an approved application in place afterwards", async () => {
    await eraseAll(db);
    await fillSample(db);
    await approve(app, "tidewell");
    await expect(db.batch([{ sql: "delete from resume_lines" }])).rejects.toThrow(/approved/);
  });
});

describe("clearing what was erased from the file", () => {
  test("works when nothing else is reading it", async () => {
    await eraseAll(db);
    await expect(clearDeleted(db)).resolves.toBeUndefined();
  });

  test("fails, and says why, when something else is still reading it", async () => {
    const busy: Db = {
      ...db,
      all: async <T>(sql: string) =>
        sql.includes("wal_checkpoint") ? ([{ busy: 1, log: 3, checkpointed: 0 }] as T[]) : db.all<T>(sql),
    };
    await expect(clearDeleted(busy)).rejects.toThrow("Something else is reading the app’s file.");
  });
});

describe("my details", () => {
  const mine = () => db.all("select name, headline, email, phone, place, links from person");
  const details = { name: " Robin Vale ", headline: "Baker", email: "r@example.com", phone: "555", place: "Bath" };

  test("are saved trimmed, with links as web addresses", async () => {
    await savePerson(app, {
      ...details,
      links: [
        { label: "", url: " code.example/robin " },
        { label: "Site", url: "http://robin.example" },
        { label: " ", url: " " },
      ],
    });
    expect(await mine()).toEqual([
      {
        ...details,
        name: "Robin Vale",
        links: JSON.stringify([
          { label: "code.example", url: "https://code.example/robin" },
          { label: "Site", url: "http://robin.example" },
        ]),
      },
    ]);
  });

  test.each([
    [{ label: "Code", url: "" }, "Give the link called “Code” an address, or clear its name."],
    [{ label: "", url: "my website" }, "“my website” isn’t a web address. Write it like github.com/you."],
  ])("refuses %o and keeps what was there", async (link, sentence) => {
    const before = await mine();
    await expect(savePerson(app, { ...details, links: [link] })).rejects.toThrow(sentence);
    expect(await mine()).toEqual(before);
  });
});

describe("my yes, when my details change", () => {
  const applications = () =>
    db.all(
      `select job_id, state, approved_at is null as unapproved from applications
      where job_id in ('palmetto', 'tidewell') order by job_id`,
    );
  const held = (tidewell: "ready" | "approved") => [
    { job_id: "palmetto", state: "sent", unapproved: 0 },
    { job_id: "tidewell", state: tidewell, unapproved: tidewell === "ready" ? 1 : 0 },
  ];

  test.each(["name", "headline", "email", "phone", "place"] as const)(
    "is taken back by a new %s, except on what has gone out",
    async (detail) => {
      await savePerson(app, { ...(await savedPerson(db)), [detail]: "changed@example.com" });
      expect(await applications()).toEqual(held("ready"));
    },
  );

  test("is taken back by a changed link on a form already filled in", async () => {
    await markFilled(app, "tidewell");
    await savePerson(app, { ...(await savedPerson(db)), links: [{ label: "Site", url: "site.example" }] });
    expect(await applications()).toEqual(held("ready"));
  });

  test("stays when I save what was already there", async () => {
    const mine = await savedPerson(db);
    await savePerson(app, { ...mine, name: ` ${mine.name} `, links: [...mine.links, { label: "", url: "" }] });
    expect(await applications()).toEqual(held("approved"));
  });
});

describe("my yes, when the file it goes out as changes", () => {
  const states = () =>
    db.all("select job_id, state from applications where job_id in ('palmetto', 'tidewell') order by job_id");
  const held = (tidewell: string) => [
    { job_id: "palmetto", state: "sent" },
    { job_id: "tidewell", state: tidewell },
  ];

  test("is taken back by another kind of file, also from a form already filled in", async () => {
    await markFilled(app, "tidewell");
    await saveUploadKind(db, "docx");
    expect(await states()).toEqual(held("ready"));
  });

  test("stays when I choose the kind it already was", async () => {
    await saveUploadKind(db, "pdf");
    expect(await states()).toEqual(held("approved"));
  });

  test("is taken back by a country with other paper, and by no other", async () => {
    await savePerson(app, { ...(await savedPerson(db)), place: "" });
    await approve(app, "tidewell");
    await saveCountry(app, "US");
    await saveCountry(app, "CA");
    expect(await states()).toEqual(held("approved"));
    await saveCountry(app, "GB");
    expect(await states()).toEqual(held("ready"));
  });

  test("stays when the town under my name already says which paper", async () => {
    await savePerson(app, { ...(await savedPerson(db)), place: "Leeds, UK" });
    await approve(app, "tidewell");
    await saveCountry(app, "US");
    await saveCountry(app, "FR");
    expect(await states()).toEqual(held("approved"));
  });
});

describe("the daily limit", () => {
  test.each([1, 200])("can be %i", async (limit) => {
    await saveDailyLimit(db, limit);
    expect((await claudeUse(app)).limit).toBe(limit);
  });

  test.each([0, 201, 2.5, Number.NaN])("can't be %s", async (limit) => {
    await expect(saveDailyLimit(db, limit)).rejects.toThrow("Choose a daily limit from 1 to 200.");
    expect((await claudeUse(app)).limit).toBe(40);
  });

  test("is shown with today's count and the last ten questions, newest first", async () => {
    await db.batch([run(0, "2026-12-08"), ...Array.from({ length: 11 }, (_, i) => run(i + 1))]);
    const use = await claudeUse(app);
    expect(use.today).toBe(11);
    expect(use.last).toHaveLength(10);
    expect(use.last[0]).toMatchObject({ purpose: "Question 11", problem: null });
    expect(use.last.at(-1)!.purpose).toBe("Question 2");
  });
});
