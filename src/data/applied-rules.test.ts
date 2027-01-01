import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { answerExtension } from "@/work/bridge";
import { EXTENSION_VERSION as version } from "@/work/extension-version";
import { addAnswer, prepareAnswers } from "./answers";
import { approve, markFilled, markSent, skip, takeBack } from "./applications";
import { insert, update, type Db } from "./db";
import { makeResume } from "./resumes";
import { eraseAll } from "./settings";
import { addSentYourself } from "./sheet";

/** The promises in migrations/0002_applied.sql, attacked. */

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
  await fillSample(db);
});

const URL_OF_MINE = "https://jobs.example.com/mine";
const mine = () =>
  addSentYourself(app, {
    company: "Vexley Tools",
    title: "Engineer",
    place: "",
    pay: "",
    url: URL_OF_MINE,
    sentOn: "2026-12-01",
    posting: "",
  });
const rowOf = async (id: string) =>
  (await db.all<Record<string, unknown>>("select * from applications where job_id = ?", [id]))[0]!;

describe("one I sent myself", () => {
  test("starts as sent, and nothing else can start past waiting for a yes", async () => {
    expect(await rowOf(await mine())).toMatchObject({ state: "sent", outside: 1, approved_at: null, resume_id: null });
    await db.batch([
      insert("jobs", { id: "new", company: "New", title: "New", posting: "", found_at: "now" }),
      insert("resumes", { id: "new-resume", job_id: "new", created_at: "now" }),
    ]);
    const base = { job_id: "new", sent_at: "now", approved_at: "now", resume_id: "new-resume" };
    for (const row of [
      { ...base, state: "sent" },
      { ...base, state: "heard" },
      { ...base, state: "approved" },
      { job_id: "new", sent_at: "now", state: "interview", outside: 1 },
    ]) {
      await expect(db.batch([insert("applications", row)]), JSON.stringify(row)).rejects.toThrow(/starts out waiting/);
    }
    const bad = [
      { job_id: "new", outside: 1 },
      { ...base, state: "sent", outside: 1 },
      { job_id: "new", state: "sent", outside: 1 },
    ];
    for (const row of bad) await expect(db.batch([insert("applications", row)]), JSON.stringify(row)).rejects.toThrow();
  });

  test.each(["ready", "approved", "filled"])("can never become %s", async (state) => {
    const id = await mine();
    for (const more of [{}, { approved_at: "now" }, { approved_at: "now", resume_id: "tidewell-resume" }]) {
      await expect(db.batch([update("applications", { state, ...more }, { job_id: id })])).rejects.toThrow();
      await expect(
        db.batch([update("applications", { state, outside: 0, ...more }, { job_id: id })]),
      ).rejects.toThrow();
    }
    expect(await rowOf(id)).toMatchObject({ state: "sent", outside: 1 });
  });

  test("can't be passed off as made here, or the other way round", async () => {
    const id = await mine();
    await expect(db.batch([update("applications", { outside: 0 }, { job_id: id })])).rejects.toThrow(/can't change/);
    const sneak = { outside: 1, state: "sent", sent_at: "now" };
    await expect(db.batch([update("applications", sneak, { job_id: "tidewell" })])).rejects.toThrow();
    await approve(app, "tidewell");
    await expect(db.batch([update("applications", sneak, { job_id: "tidewell" })])).rejects.toThrow(/can't change/);
  });

  test("is left alone by everything that works on applications made here", async () => {
    const id = await mine();
    const before = await rowOf(id);
    await approve(app, id);
    await markFilled(app, id);
    await expect(takeBack(app, id)).rejects.toThrow();
    await expect(makeResume(app, id)).rejects.toThrow(/sent this one yourself/);
    await prepareAnswers(app, id);
    await expect(addAnswer(app, id, "When can you start?", "May")).rejects.toThrow(/already approved/);
    await skip(app, id);
    expect(await rowOf(id)).toEqual(before);
    expect(await db.all("select 1 from resumes where job_id = ?", [id])).toEqual([]);
    expect(await db.all("select 1 from application_answers where job_id = ?", [id])).toEqual([]);
  });

  test("is never touched by the browser extension", async () => {
    const id = await mine();
    const before = await rowOf(id);
    const makePdf = async () => new Uint8Array();
    expect(await answerExtension(app, makePdf, { version, type: "page", url: URL_OF_MINE })).toEqual({
      state: "sent",
      company: "Vexley Tools",
    });
    for (const type of ["filled", "sent"]) {
      await expect(answerExtension(app, makePdf, { version, type, jobId: id })).rejects.toThrow(/isn’t approved/);
    }
    expect(await rowOf(id)).toEqual(before);
  });
});

describe("what they said", () => {
  const send = async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
  };
  const change = (row: Record<string, string | null>) =>
    db.batch([update("applications", row, { job_id: "tidewell" })]);

  test("can't be written down before it went out", async () => {
    for (const state of ["heard", "interview", "offer", "rejected"]) {
      await expect(change({ state, sent_at: "now", approved_at: "now" })).rejects.toThrow(/Approve it first/);
    }
    await expect(change({ heard_at: "now", answered_at: "now" })).rejects.toThrow(/CHECK/);
    await expect(change({ let_go_at: "now" })).rejects.toThrow(/CHECK/);
  });

  test("can go back to nothing heard, but never to before the yes, and never sent a second time", async () => {
    await send();
    await change({ state: "heard", answered_at: "2026-12-09", heard_at: "2026-12-09" });
    await expect(change({ state: "ready", approved_at: null })).rejects.toThrow(/Approve it first/);
    await expect(change({ state: "approved" })).rejects.toThrow(/Approve it first/);
    await expect(markSent({ ...app, now: () => new Date("2026-12-20T10:00:00Z") }, "tidewell")).rejects.toThrow();
    await change({ state: "sent", answered_at: null, heard_at: null });
    expect((await rowOf("tidewell")).state).toBe("sent");
  });

  test("has a first and a last day that agree, and none while nothing was heard", async () => {
    await send();
    await expect(change({ heard_at: "2026-12-09" })).rejects.toThrow(/CHECK/);
    await expect(change({ state: "heard", heard_at: "2026-12-09" })).rejects.toThrow(/CHECK/);
    await expect(change({ state: "heard", answered_at: "2026-12-10", heard_at: "2026-12-09" })).rejects.toThrow(
      /CHECK/,
    );
    await change({ let_go_at: "now" });
    await expect(change({ state: "interview" })).rejects.toThrow(/CHECK/);
  });
});

test("an address for signing in is https, and carries no name or password", async () => {
  for (const column of ["sign_in_url", "status_url"]) {
    const save = (value: string) => db.batch([update("applications", { [column]: value }, { job_id: "tidewell" })]);
    for (const bad of [
      "http://a.example",
      "javascript:alert(1)",
      "https://me:secret@a.example/",
      "https://me@a.example",
    ]) {
      await expect(save(bad), bad).rejects.toThrow(/CHECK/);
    }
    await save("https://a.example/@me?next=b@c");
    await save("");
  }
});

test("there is nowhere to keep a password", async () => {
  const names = await db.all<{ name: string }>(
    `select lower(c.name) as name from sqlite_schema t join pragma_table_info(t.name) c where t.type = 'table'`,
  );
  expect(names.filter(({ name }) => /pass|pwd|secret|pin/.test(name))).toEqual([]);
});

describe("interviews", () => {
  const interview = (row: Record<string, string | number | null>) =>
    db.batch([
      insert("interviews", { id: "i", job_id: "tidewell", day: "2026-12-14", at: null, created_at: "now", ...row }),
    ]);

  test("come only after an application went out", async () => {
    await expect(interview({})).rejects.toThrow(/hasn't gone out/);
    await approve(app, "tidewell");
    await expect(interview({})).rejects.toThrow(/hasn't gone out/);
    await markSent(app, "tidewell");
    await interview({});
  });

  test("have a real day and time", async () => {
    const id = await mine();
    const wrong: Record<string, string | number>[] = [
      { day: "2026-02-30" },
      { day: "soon" },
      { day: "" },
      { at: "25:00" },
      { at: "10 am" },
      { minutes: 0 },
      { how: "a private chat" },
    ];
    for (const bad of wrong) {
      await expect(interview({ job_id: id, ...bad }), JSON.stringify(bad)).rejects.toThrow(/CHECK/);
    }
    await interview({ job_id: id, at: "23:59", minutes: 45, how: "video" });
  });
});

describe("interview questions and notes", () => {
  beforeEach(async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
  });
  const question = (row: Record<string, string | null>) =>
    db.batch([
      insert("interview_questions", {
        id: "q",
        job_id: "tidewell",
        kind: "expected",
        ask_id: "tidewell-2",
        question: "How?",
        written_by: "claude",
        created_at: "now",
        ...row,
      }),
    ]);
  const notes = (start: unknown) => JSON.stringify({ start });

  test("belong to an ask of that posting", async () => {
    await expect(question({ ask_id: "ashgrove-1" })).rejects.toThrow(/another job/);
    await question({});
    await expect(db.batch([update("interview_questions", { ask_id: "ashgrove-1" }, { id: "q" })])).rejects.toThrow(
      /another job/,
    );
  });

  test("state no number their facts don't, and lean on facts I have", async () => {
    const facts = '["timetable"]';
    for (const [said, fact_ids] of [
      ["You made it 75% faster", facts],
      ["You did it for\n200 people", facts],
      [{ hidden: "\n200 people" }, facts],
      [["Ninety boats"], facts],
      ["You made it 60% faster", '["booking"]'],
      ["You made it faster", '["made-up"]'],
      ["You made it faster", "[]"],
    ] as const) {
      await expect(question({ notes: notes(said), fact_ids }), JSON.stringify(said)).rejects.toThrow();
    }
    await question({ notes: notes("You made it 60% faster"), fact_ids: facts });
    await expect(
      db.batch([update("interview_questions", { notes: notes("90% faster") }, { id: "q" })]),
    ).rejects.toThrow(/your facts don't/);
  });

  test.each([{ text: "Made timetables load faster." }, { retired_at: "now" }])(
    "lose their notes when the fact changes, and keep my plan: %o",
    async (change) => {
      await question({
        notes: notes("You made it 60% faster"),
        fact_ids: '["timetable"]',
        plan: "Talk about the boats.",
        said_at: "then",
      });
      await db.batch([update("facts", change, { id: "timetable" })]);
      expect(await db.all("select notes, fact_ids, plan, said_at from interview_questions")).toEqual([
        { notes: "{}", fact_ids: "[]", plan: "Talk about the boats.", said_at: "then" },
      ]);
    },
  );

  test("keep my plan when the posting is read again", async () => {
    await question({ plan: "Talk about the boats." });
    await db.batch([{ sql: "delete from asks where job_id = 'tidewell'" }]);
    expect(await db.all("select ask_id, plan from interview_questions")).toEqual([
      { ask_id: null, plan: "Talk about the boats." },
    ]);
  });
});

test("erasing everything still empties every table", async () => {
  const id = await mine();
  await db.batch([
    insert("interviews", { id: "i", job_id: id, day: "2026-12-14", created_at: "now" }),
    insert("interview_questions", {
      id: "q",
      job_id: id,
      kind: "asked",
      interview_id: "i",
      question: "Why?",
      written_by: "you",
      created_at: "now",
    }),
  ]);
  await eraseAll(db);
  for (const table of ["jobs", "applications", "interviews", "interview_questions"]) {
    expect(await db.all(`select 1 from ${table}`), table).toEqual([]);
  }
});
