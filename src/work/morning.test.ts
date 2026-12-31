import { describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { insert, update } from "@/data/db";
import { followBoard } from "./boards";
import { lastMorning, lookNow, morning } from "./morning";

/** A time on the person's own clock. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

const posting = "We need Ropes and Knots.";
const asks = {
  asks: ["Ropes", "Knots"].map((word) => ({ text: word, quote: word, skill: word, must: true, factId: null })),
};
const listing = (...titles: string[]) =>
  JSON.stringify({
    jobs: titles.map((title) => ({
      id: title,
      title,
      absolute_url: `https://boards.greenhouse.io/tidewell/jobs/${title}`,
      content: posting,
    })),
  });

/** An app following these Greenhouse boards, with a clock the test can move. */
async function following(boards: Record<string, () => string> = {}) {
  let clock = at(9, 7);
  const native = await fakeNative({ now: () => clock, readBoard: async (_, token) => boards[token]!() });
  for (const token of Object.keys(boards)) await followBoard(native, `boards.greenhouse.io/${token}`);
  return Object.assign(native, { setClock: (to: Date) => (clock = to) });
}

async function addJob(native: FakeNative, id: string, more: Record<string, unknown> = {}) {
  await native.db.batch([
    insert("jobs", {
      id,
      company: "Tidewell",
      title: `Engineer ${id}`,
      posting,
      found_at: `2026-12-0${id.length}T00:00:00Z`,
      ...more,
    }),
  ]);
}

async function addFact(native: FakeNative) {
  await native.db.batch([
    insert("places", { id: "p", kind: "work", name: "Harbor", created_at: "2026-01-01" }),
    insert("facts", { id: "f", place_id: "p", text: "Tied the ropes", created_at: "2026-01-01" }),
  ]);
}

/** A job already read, with `answered` of its two asks answered by the person's fact. */
async function addRead(native: FakeNative, id: string, answered = 0) {
  await addJob(native, id, { read_at: "2026-12-08T00:00:00Z" });
  await native.db.batch(
    ["Ropes", "Knots"].flatMap((word, i) => [
      insert("asks", { id: `${id}-${i}`, job_id: id, position: i + 1, text: word, quote: word }),
      ...(i < answered ? [insert("matches", { ask_id: `${id}-${i}`, fact_id: "f", chosen_by: "you" })] : []),
    ]),
  );
}

const limit = (native: FakeNative, most: number) =>
  native.db.batch([update("settings", { value: String(most) }, { key: "daily_limit" })]);

const column = async (native: FakeNative, sql: string) => (await native.db.all<{ x: string }>(sql)).map((row) => row.x);
const readJobs = (native: FakeNative) =>
  column(native, "select id as x from jobs where read_at is not null order by id");
const resumes = (native: FakeNative) => column(native, "select job_id as x from resumes order by job_id");

describe("when the morning runs", () => {
  test("not before six", async () => {
    const native = await following();
    native.setClock(at(9, 5, 59));
    expect(await morning(native)).toBe(false);
    expect(await lastMorning(native.db)).toBeNull();
  });

  test("once a day, at the first look after six", async () => {
    let looks = 0;
    const native = await following({ tidewell: () => (looks++, listing()) });
    const lookedBy = async (time: Date) => {
      native.setClock(time);
      await morning(native);
      return looks;
    };
    expect(await lookedBy(at(9, 6))).toBe(1);
    expect(await lookedBy(at(9, 23))).toBe(1);
    expect(await lookedBy(at(10, 5))).toBe(1);
    expect(await lookedBy(at(10, 9))).toBe(2);
  });

  test("also after I asked it to look in the night", async () => {
    let looks = 0;
    const native = await following({ tidewell: () => (looks++, listing()) });
    native.setClock(at(9, 1));
    await lookNow(native);
    native.setClock(at(9, 6));
    await morning(native);
    expect(looks).toBe(2);
  });

  test("again within the day when no board could be reached, an hour later, and says why once", async () => {
    let online = false;
    let looks = 0;
    const board = () => {
      looks++;
      if (!online) throw new Error("Couldn’t reach the job board. Check your connection.");
      return listing();
    };
    const native = await following({ tidewell: board, harbor: board });
    await morning(native);
    expect((await lastMorning(native.db))?.problems).toHaveLength(1);
    native.setClock(at(9, 7, 30));
    expect(await morning(native)).toBe(false);
    online = true;
    native.setClock(at(9, 8));
    expect(await morning(native)).toBe(true);
    expect(await lastMorning(native.db)).toMatchObject({ problems: [] });
    native.setClock(at(9, 12));
    expect(await morning(native)).toBe(false);
    expect(looks).toBe(4);
  });

  test("never twice at once", async () => {
    let looks = 0;
    const native = await following({ tidewell: () => (looks++, listing()) });
    await Promise.all([morning(native), morning(native), lookNow(native)]);
    expect(looks).toBe(1);
  });
});

describe("what the morning does", () => {
  test("checks every board, reads what it found and prepares it, and keeps count", async () => {
    const native = await following({ tidewell: () => listing("Engineer"), harbor: () => listing("Rigger") });
    await addFact(native);
    native.answers.push(asks, asks);
    await morning(native);
    expect(await lastMorning(native.db)).toEqual({
      when: at(9, 7).toISOString(),
      found: 2,
      closed: 0,
      read: 2,
      prepared: 2,
      problems: [],
    });
    expect(await column(native, "select state as x from applications")).toEqual(["ready", "ready"]);
    expect(await column(native, "select id as x from jobs where skipped_at is not null")).toEqual([]);
  });

  test("says when something changed after each piece of work", async () => {
    const native = await following({ tidewell: () => listing("Engineer") });
    await addFact(native);
    native.answers.push(asks);
    let times = 0;
    await morning(native, () => times++);
    expect(times).toBe(3);
  });

  test("leaves alone a posting I skipped while it was reading the others", async () => {
    const native = await following();
    await addJob(native, "a");
    await addJob(native, "bb");
    native.answers.push(asks, asks);
    await morning(native, () => void native.db.batch([update("jobs", { skipped_at: "now" }, { id: "a" })]));
    expect(await readJobs(native)).toEqual(["bb"]);
    expect(native.answers).toHaveLength(1);
  });

  test("counts the jobs that closed", async () => {
    let list = listing("Engineer");
    const native = await following({ tidewell: () => list });
    native.answers.push(asks);
    await morning(native);
    list = listing();
    native.setClock(at(10, 7));
    await morning(native);
    expect(await lastMorning(native.db)).toMatchObject({ found: 0, closed: 1 });
  });

  test("brings my saved answers into the applications it prepares", async () => {
    const native = await following();
    await addFact(native);
    await addRead(native, "a");
    await native.db.batch([
      insert("saved_answers", { key: "why", question: "Why?", answer: "Because.", updated_at: "2026-01-01" }),
    ]);
    await morning(native);
    expect(await column(native, "select answer as x from application_answers")).toEqual(["Because."]);
  });

  test("reads the ten newest unread jobs that fit my rules", async () => {
    const native = await following();
    const hour = (n: number) => `2026-12-08T${String(n).padStart(2, "0")}:00:00Z`;
    for (let n = 1; n <= 12; n++) await addJob(native, `j${String(n).padStart(2, "0")}`, { found_at: hour(n) });
    await addJob(native, "baker", { title: "Baker", found_at: hour(20) });
    await addJob(native, "shut", { closed_at: hour(21), found_at: hour(21) });
    await addJob(native, "passed", { skipped_at: hour(22), found_at: hour(22) });
    const value = JSON.stringify({ titles: ["engineer"], places: [], remote: true, minPay: null, avoid: [] });
    await native.db.batch([update("settings", { value }, { key: "rules" })]);
    native.answers.push(...Array.from({ length: 10 }, () => asks));
    await morning(native);
    expect(await readJobs(native)).toEqual(["j03", "j04", "j05", "j06", "j07", "j08", "j09", "j10", "j11", "j12"]);
    expect(native.asked).toHaveLength(10);
  });

  test("prepares the five best that have no résumé", async () => {
    const native = await following();
    await addFact(native);
    for (const id of ["a", "b", "c", "d"]) await addRead(native, id);
    for (const id of ["e", "f", "g"]) await addRead(native, id, 2);
    await morning(native);
    expect(await resumes(native)).toEqual(["a", "b", "e", "f", "g"]);
    native.setClock(at(10, 7));
    await morning(native);
    expect(await resumes(native)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    expect(await lastMorning(native.db)).toMatchObject({ prepared: 2 });
  });

  test("prepares nothing while I have no facts to put in a résumé", async () => {
    const native = await following();
    await addRead(native, "a");
    await morning(native);
    expect(await resumes(native)).toEqual([]);
  });
});

describe("when something goes wrong", () => {
  test("one board or posting failing doesn't stop the rest, and each problem is a sentence", async () => {
    const native = await following();
    await followBoard(native, "boards.greenhouse.io/broken");
    await followBoard(native, "boards.greenhouse.io/tidewell");
    native.readBoard = async (_, token) => {
      if (token === "broken") throw new Error("There is no job board by that name.");
      return listing("Engineer", "Rigger");
    };
    await addFact(native);
    native.answers.push(new Error("Claude Code took more than three minutes. Try again."), asks);
    await morning(native);
    expect(await lastMorning(native.db)).toMatchObject({
      found: 2,
      read: 1,
      prepared: 1,
      problems: [
        "Broken: There is no job board by that name.",
        "Tidewell: Claude Code took more than three minutes. Try again.",
      ],
    });
  });

  test("says the same trouble with reading once", async () => {
    const native = await following();
    await addJob(native, "a");
    await addJob(native, "bb");
    const missing = new Error("Claude Code isn't on this computer. Install it and sign in, then try again.");
    native.answers.push(missing, missing);
    await morning(native);
    expect((await lastMorning(native.db))!.problems).toEqual([`Tidewell: ${missing.message}`]);
  });

  test("stops reading quietly at the daily limit, and carries on tomorrow", async () => {
    const native = await following();
    await addFact(native);
    await addJob(native, "a");
    await addJob(native, "bb");
    await limit(native, 1);
    native.answers.push(asks, asks);
    await morning(native);
    expect(await lastMorning(native.db)).toMatchObject({ read: 1, prepared: 1, problems: [] });
    expect(await readJobs(native)).toEqual(["bb"]);
    native.setClock(at(10, 7));
    await morning(native);
    expect(await readJobs(native)).toEqual(["a", "bb"]);
  });
});
