import { beforeEach, describe, expect, test } from "vitest";
import cases from "../../migrations/number-cases.json";
import { fakeNative, type FakeNative } from "@test/native";
import { claimsIn, numbersIn } from "@/domain/numbers";
import { fillSample } from "@/sample/fill";
import { approve, markSent, takeBack } from "./applications";
import { insert, update, type Db } from "./db";
import { allPlaces, saveFact } from "./facts";

/** The promises in migrations/0001_base.sql, attacked. */

let app: FakeNative;
let db: Db;
beforeEach(async () => {
  app = await fakeNative();
  db = app.db;
  await fillSample(db);
});

const one = async (sql: string) => Object.values((await db.all<Record<string, unknown>>(sql))[0] ?? {})[0];
const line = (id: string, fact: string, text: string, position = 50) =>
  insert("resume_lines", { id, resume_id: "tidewell-resume", fact_id: fact, position, text });
const state = () => one("select state from applications where job_id = 'tidewell'");

test.each(cases)("numbers in: $text", ({ text, numbers, claims }) => {
  expect(numbersIn(text)).toEqual(numbers);
  expect(claimsIn(text)).toEqual(claims);
});

describe("a résumé line", () => {
  test("points to a fact that exists", async () => {
    await expect(db.batch([line("x", "made-up", "Won a prize")])).rejects.toThrow(/FOREIGN KEY/);
    await expect(
      db.batch([insert("resume_lines", { id: "x", resume_id: "tidewell-resume", position: 50, text: "Won a prize" })]),
    ).rejects.toThrow(/NOT NULL/);
  });

  test("can't state a number its fact doesn't have, however it's written", async () => {
    await db.batch([line("ok", "timetable", "Made timetables load 60 percent faster")]);
    for (const text of [
      "Cut load time by 65%",
      "Cut load time by 60",
      "Tripled the speed",
      "Cut load time by 60% for 2 million riders",
    ]) {
      await expect(db.batch([line("bad", "timetable", text, 51)]), text).rejects.toThrow(
        /number its fact doesn't have/,
      );
    }
    await expect(db.batch([update("resume_lines", { text: "Cut it by 90%" }, { id: "ok" })])).rejects.toThrow(/number/);
    await expect(db.batch([update("resume_lines", { fact_id: "booking" }, { id: "ok" })])).rejects.toThrow(/number/);
  });
});

describe("how a requirement stands", () => {
  const standing = () => one("select standing from ask_standing where ask_id = 'tidewell-2'");

  test("a link isn't enough while a number has no source, and a source isn't enough without proof", async () => {
    expect(await standing()).toBe("word");
    await db.batch([
      insert("proofs", {
        id: "p",
        fact_id: "timetable",
        kind: "link",
        label: "Graph",
        url: "https://x.example",
        created_at: "now",
      }),
    ]);
    expect(await standing()).toBe("word");
    await db.batch([
      insert("number_sources", {
        fact_id: "timetable",
        number: "60%",
        source: "Load times in our monitoring, before and after",
      }),
    ]);
    expect(await standing()).toBe("proven");
    await db.batch([update("proofs", { opens: 0 }, { id: "p" })]);
    expect(await standing()).toBe("word");
  });

  test("a retired fact answers nothing", async () => {
    await db.batch([update("facts", { retired_at: "now" }, { id: "timetable" })]);
    expect(await standing()).toBe("gap");
  });
});

describe("a line that was left out", () => {
  const leftOut = () => db.all<{ text: string }>("select text from left_out_lines");
  beforeEach(() =>
    db.batch([
      insert("left_out_lines", {
        resume_id: "tidewell-resume",
        fact_id: "timetable",
        position: 50,
        text: "Made it fast",
      }),
    ]),
  );

  test("says what its fact says now, should it come back", async () => {
    await db.batch([update("facts", { text: "Made timetables load at once" }, { id: "timetable" })]);
    expect(await leftOut()).toEqual([{ text: "Made timetables load at once" }]);
  });

  test("is forgotten with its fact, and with its résumé", async () => {
    await db.batch([update("facts", { retired_at: "now" }, { id: "timetable" })]);
    expect(await leftOut()).toEqual([]);
    await db.batch([
      insert("left_out_lines", {
        resume_id: "tidewell-resume",
        fact_id: "booking",
        position: 51,
        text: "Took bookings",
      }),
      { sql: "delete from applications where job_id = 'tidewell'" },
      { sql: "delete from resumes where id = 'tidewell-resume'" },
    ]);
    expect(await leftOut()).toEqual([]);
  });
});

test("a requirement is quoted from its posting", async () => {
  const ask = { id: "z", job_id: "tidewell", position: 9, text: "Rust" };
  await expect(db.batch([insert("asks", { ...ask, quote: "Ten years of Rust" })])).rejects.toThrow(
    /isn't in the posting/,
  );
  await db.batch([insert("asks", { ...ask, quote: "make a slow query fast" })]);
  await expect(db.batch([update("asks", { quote: "Ten years of Rust" }, { id: "z" })])).rejects.toThrow(
    /keeps the words/,
  );
});

describe("nothing goes out before a yes", () => {
  test("an application can't start approved, or skip to filled or sent", async () => {
    for (const next of ["filled", "sent", "interview"]) {
      const jump = update("applications", { state: next, approved_at: "now", sent_at: "now" }, { job_id: "tidewell" });
      await expect(db.batch([jump]), next).rejects.toThrow(/Approve it first/);
    }
    await expect(markSent(app, "tidewell")).rejects.toThrow();
    await db.batch([{ sql: "delete from applications where job_id = 'osprey'" }]);
    const born = insert("applications", {
      job_id: "osprey",
      state: "approved",
      approved_at: "now",
      resume_id: "osprey-resume",
    });
    await expect(db.batch([born])).rejects.toThrow(/starts out waiting/);
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    expect(await state()).toBe("sent");
    await expect(takeBack(app, "tidewell")).rejects.toThrow();
  });

  test("what was approved can't change underneath the approval", async () => {
    await approve(app, "tidewell");
    const changes = [
      line("late", "tides", "Wrote a service in Python"),
      update("resume_lines", { text: "Wrote things" }, { id: "tidewell-resume-tides" }),
      { sql: "delete from resume_lines where resume_id = 'tidewell-resume'" },
      update("application_answers", { answer: "No" }, { job_id: "tidewell", key: "why do you want to work here" }),
      update("applications", { resume_id: "ashgrove-resume" }, { job_id: "tidewell" }),
    ];
    for (const change of changes) await expect(db.batch([change]), change.sql).rejects.toThrow(/approved/);
  });

  test("changing a fact takes the approval back, and never touches what was sent", async () => {
    await approve(app, "tidewell");
    await approve(app, "palmetto");
    await markSent(app, "palmetto");
    const words = "Made timetables load faster.";
    await db.batch([update("facts", { text: words }, { id: "timetable" })]);
    expect(await state()).toBe("ready");
    expect(await one("select text from resume_lines where id = 'tidewell-resume-timetable'")).toBe(words);
    expect(await one("select text from resume_lines where id = 'palmetto-resume-timetable'")).toMatch(/60%/);
  });

  test("taking a fact out takes its lines and the approval with it, except from what was sent", async () => {
    await approve(app, "tidewell");
    await approve(app, "palmetto");
    await markSent(app, "palmetto");
    await db.batch([update("facts", { retired_at: "now" }, { id: "timetable" })]);
    expect(await state()).toBe("ready");
    expect(await db.all("select id from resume_lines where fact_id = 'timetable'")).toEqual([
      { id: "palmetto-resume-timetable" },
    ]);
  });

  test.each([
    ["the employer's name", update("places", { name: "Halden" }, { id: "halden" })],
    ["a date", update("places", { started: "2020-01" }, { id: "halden" })],
    ["a skill added", insert("fact_skills", { fact_id: "timetable", skill: "Go" })],
    ["a skill taken off", { sql: "delete from fact_skills where fact_id = 'timetable'", params: [] }],
    ["my own details", update("person", { phone: "555 0111" }, { id: 1 })],
  ])("changing %s takes a yes back, because the résumé says it, but not once it was sent", async (_what, change) => {
    await approve(app, "tidewell");
    await approve(app, "palmetto");
    await markSent(app, "palmetto");
    await db.batch([change]);
    expect(await state()).toBe("ready");
    expect(await one("select state from applications where job_id = 'palmetto'")).toBe("sent");
  });

  test("saving a fact or a place as it was leaves the yes alone", async () => {
    await approve(app, "tidewell");
    const place = (await allPlaces(db)).find((p) => p.id === "halden")!;
    const fact = place.facts.find((f) => f.id === "timetable")!;
    await saveFact(app, { id: fact.id, placeId: place.id, text: fact.text, skills: fact.skills });
    await db.batch([update("places", { name: place.name }, { id: place.id })]);
    expect(await state()).toBe("approved");
  });

  test.each([{ text: "Made timetables load faster." }, { retired_at: "now" }])(
    "a drafted answer goes with the fact it leaned on: %o",
    async (change) => {
      await db.batch([
        insert("application_answers", {
          job_id: "tidewell",
          key: "why",
          question: "Why you?",
          answer: "I made timetables load 60% faster.",
          fact_ids: '["timetable"]',
          drafted: 1,
        }),
      ]);
      await approve(app, "tidewell");
      await db.batch([update("facts", change, { id: "timetable" })]);
      expect(await state()).toBe("ready");
      expect(await one("select count(*) from application_answers where job_id = 'tidewell' and key = 'why'")).toBe(0);
    },
  );
});

test("a drafted answer states only numbers from the facts it names", async () => {
  const draft = (answer: string, facts: string[]) =>
    db.batch([
      insert("application_answers", {
        job_id: "osprey",
        key: "why",
        question: "Why?",
        answer,
        fact_ids: JSON.stringify(facts),
        drafted: 1,
      }),
    ]);
  await expect(draft("I checked 500 examples", ["helper"])).rejects.toThrow(/number/);
  await expect(draft("I checked 200 examples", [])).rejects.toThrow(/number/);
  await draft("I checked 200 examples", ["helper"]);
});

test("nothing to learn from is kept without being looked up first", async () => {
  const row = { id: "r", skill: "Rust", kind: "book", title: "A book", url: "https://x.example" };
  await expect(db.batch([insert("resources", row)])).rejects.toThrow(/checked_at/);
});

test("one of the person's own rules can't touch an application with a yes, or do a thing twice", async () => {
  const act = (job_id: string, did = "skip") => insert("own_rule_acts", { rule_id: "mine", job_id, did, at: "now" });
  const rule = { id: "mine", when_it: "at_company", about: "x", do_it: "skip", reason: "No", created_at: "now" };
  await db.batch([insert("own_rules", rule)]);
  await approve(app, "tidewell");
  await expect(db.batch([act("tidewell")])).rejects.toThrow(/already said yes/);
  await db.batch([act("osprey")]);
  await expect(db.batch([act("osprey")])).rejects.toThrow(/UNIQUE/);
  await expect(db.batch([act("linden", "approve")])).rejects.toThrow(/CHECK/);
});
