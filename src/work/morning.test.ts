import { describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { followedBoards, stopFollowing } from "@/data/boards";
import { isGivenUp } from "@/data/failed-reads";
import { latestLook } from "@/data/looks";
import { insert, update } from "@/data/db";
import { finishStart, openPart } from "@/data/start";
import { followBoard } from "./boards";
import { lastMorning, lookNow, morning } from "./morning";
import { readPosting } from "./read-posting";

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

/** A job a list brought in. */
async function addJob(native: FakeNative, id: string, more: Record<string, unknown> = {}) {
  await native.db.batch([
    insert("jobs", {
      id,
      company: "Tidewell",
      title: `Engineer ${id}`,
      posting,
      found_at: `2026-12-0${id.length}T00:00:00Z`,
      public_list: "himalayas",
      source_id: id,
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

/** Sets the first search's titles, which are also what a public list is asked for. */
const searchFor = (native: FakeNative, titles: string[]) =>
  native.db.batch([update("searches", { titles: JSON.stringify(titles) }, { id: "first" })]);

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

  test("not while I am still setting up, then at the first look after", async () => {
    const native = await fakeNative({ now: () => at(9, 7) });
    await openPart(native.db, "work");
    await native.db.batch([update("person", { name: "Ines Calder" }, { id: 1 })]);
    expect(await morning(native)).toBe(false);
    expect(await lastMorning(native.db)).toBeNull();
    await finishStart(native.db);
    expect(await morning(native)).toBe(true);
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

  test("reads the ten newest unread jobs that fit a search", async () => {
    const native = await following();
    const hour = (n: number) => `2026-12-08T${String(n).padStart(2, "0")}:00:00Z`;
    for (let n = 1; n <= 12; n++) await addJob(native, `j${String(n).padStart(2, "0")}`, { found_at: hour(n) });
    await addJob(native, "baker", { title: "Baker", found_at: hour(20) });
    await addJob(native, "shut", { closed_at: hour(21), found_at: hour(21) });
    await addJob(native, "passed", { skipped_at: hour(22), found_at: hour(22) });
    await searchFor(native, ["engineer"]);
    native.answers.push(...Array.from({ length: 10 }, () => asks));
    await morning(native);
    expect(await readJobs(native)).toEqual(["j03", "j04", "j05", "j06", "j07", "j08", "j09", "j10", "j11", "j12"]);
    expect(native.asked).toHaveLength(10);
  });

  test("reads a posting I pasted even when it fits none of my searches", async () => {
    const native = await following();
    await searchFor(native, ["engineer"]);
    await addJob(native, "pasted", { title: "Baker", public_list: null, source_id: null });
    await addJob(native, "listed", { title: "Baker" });
    native.answers.push(asks);
    await morning(native);
    expect(await readJobs(native)).toEqual(["pasted"]);
  });

  test("leaves pay in another currency to me, and holds only the same one against my least pay", async () => {
    const native = await following();
    await native.db.batch([update("searches", { min_pay: 100_000, pay_currency: "GBP" }, { id: "first" })]);
    await addJob(native, "low", { pay_max: 60_000, pay_currency: "GBP" });
    await addJob(native, "euros", { pay_max: 60_000, pay_currency: "EUR" });
    native.answers = [asks, asks];
    await morning(native);
    expect(await readJobs(native)).toEqual(["euros"]);
  });

  test("reads first what names the most of my skills, and leaves what doesn't add up to me", async () => {
    const native = await following();
    await addFact(native);
    await native.db.batch([insert("fact_skills", { fact_id: "f", skill: "Splicing" })]);
    await addJob(native, "a", { posting: `${posting} Splicing too.` });
    await addJob(native, "bb");
    await addJob(native, "ccc", { posting: `${posting}\nPay $85 for a background check.` });
    await limit(native, 1);
    native.answers.push(asks);
    await morning(native);
    expect(await readJobs(native)).toEqual(["a"]);
    await limit(native, 40);
    native.setClock(at(10, 7));
    native.answers.push(asks);
    await morning(native);
    expect(await readJobs(native)).toEqual(["a", "bb"]);
  });

  test("looks at the public list too, and counts it with the rest", async () => {
    const native = await following({ tidewell: () => listing("Engineer") });
    await searchFor(native, ["engineer"]);
    native.readList = async () => ({
      status: 200,
      body: JSON.stringify({
        jobs: [
          {
            guid: "1",
            title: "Sail engineer",
            companyName: "Harbor",
            applicationLink: "https://himalayas.app/companies/harbor/jobs/1",
            description: posting,
          },
        ],
      }),
    });
    native.answers.push(asks, asks);
    await morning(native);
    expect(await lastMorning(native.db)).toMatchObject({ found: 2, read: 2, problems: [] });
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

  test("the public list refusing doesn't stop the rest, and isn't tried again the same day by itself", async () => {
    const native = await following({ tidewell: () => listing("Engineer") });
    await searchFor(native, ["engineer"]);
    let questions = 0;
    native.readList = async () => (questions++, { status: 429, body: "" });
    native.answers.push(asks);
    await morning(native);
    const last = await lastMorning(native.db);
    expect(last).toMatchObject({ found: 1, read: 1 });
    expect(last!.problems).toEqual([expect.stringMatching(/^Himalayas has had enough questions for now/)]);
    native.setClock(at(9, 12));
    expect(await morning(native)).toBe(false);
    expect(questions).toBe(1);
  });

  test("with no company followed, an unreachable list is tried again in an hour", async () => {
    const native = await following();
    await searchFor(native, ["engineer"]);
    native.readList = async () => {
      throw new Error("Couldn't reach Himalayas. Check your connection.");
    };
    await morning(native);
    expect(await lastMorning(native.db)).toMatchObject({
      unreached: true,
      problems: ["Couldn't reach Himalayas. Check your connection."],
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

describe("a company I no longer follow", () => {
  /** Follows Tidewell, looks once, then stops following it. Its page can be changed afterwards. */
  async function unfollowed(...titles: string[]) {
    const page = { list: listing(...titles), reads: 0 };
    const native = await following({ tidewell: () => (page.reads++, page.list) });
    await limit(native, 0);
    await morning(native);
    const [board] = await followedBoards(native.db);
    await stopFollowing(native, board!.id);
    let day = 9;
    const nextMorning = async () => {
      native.setClock(at(++day, 7));
      await morning(native);
      return (await lastMorning(native.db))!;
    };
    return { native, page, nextMorning };
  }

  const openJobs = (native: FakeNative) =>
    column(native, "select title as x from jobs where closed_at is null order by title");

  test("still has its jobs close when they leave its page, and reopen when they come back", async () => {
    const { native, page, nextMorning } = await unfollowed("Engineer", "Rigger");
    page.list = listing("Engineer");
    expect(await nextMorning()).toMatchObject({ found: 0, closed: 1, problems: [] });
    expect(await openJobs(native)).toEqual(["Engineer"]);
    page.list = listing("Engineer", "Rigger", "Sailor");
    expect(await nextMorning()).toMatchObject({ found: 0 });
    expect(await openJobs(native)).toEqual(["Engineer", "Rigger"]);
  });

  test("is looked at for a week more when its last job drops off the page, in case that was a mistake", async () => {
    const { native, page, nextMorning } = await unfollowed("Engineer");
    page.list = listing("Rigger");
    expect(await nextMorning()).toMatchObject({ closed: 1 });
    page.list = listing("Engineer");
    await nextMorning();
    expect(await openJobs(native)).toEqual(["Engineer"]);

    page.list = listing("Rigger");
    for (let mornings = 0; mornings < 8; mornings += 1) await nextMorning();
    const { reads } = page;
    await nextMorning();
    expect(page.reads).toBe(reads);
  });

  test("isn't counted among the companies I follow where it looked", async () => {
    const { native, nextMorning } = await unfollowed("Engineer");
    await nextMorning();
    expect((await latestLook(native.db))!.sources).toMatchObject([{ source: "boards", asked: [] }]);
  });

  test.each([
    ["has closed", { closed_at: "2026-12-09T12:00:00Z" }],
    ["was skipped", { skipped_at: "2026-12-09T12:00:00Z" }],
  ])("isn't checked once its last job %s", async (_, change) => {
    const { native, page, nextMorning } = await unfollowed("Engineer");
    await native.db.batch([update("jobs", change, { company: "Tidewell" })]);
    await nextMorning();
    expect(page.reads).toBe(1);
  });

  test("isn't checked once I have sent its last open job", async () => {
    const { native, page, nextMorning } = await unfollowed("Engineer");
    const [jobId] = await column(native, "select id as x from jobs");
    await native.db.batch([
      insert("resumes", { id: "r", job_id: jobId!, created_at: "now" }),
      insert("applications", { job_id: jobId!, resume_id: "r" }),
      update("applications", { state: "approved", approved_at: "now" }, { job_id: jobId! }),
      update("applications", { state: "sent", sent_at: "now" }, { job_id: jobId! }),
    ]);
    await nextMorning();
    expect(page.reads).toBe(1);
  });

  test("is said as a problem when its jobs can't be saved", async () => {
    const { native, page, nextMorning } = await unfollowed("Engineer");
    const refuse = `create trigger full before update of closed_at on jobs
      begin select raise(abort, 'The disk is full.'); end`;
    await native.db.batch([{ sql: refuse }]);
    page.list = listing();
    expect(await nextMorning()).toMatchObject({ closed: 0, problems: ["Tidewell: The disk is full."] });
  });

  test("isn't said as a problem when it can't be reached", async () => {
    const { native, nextMorning } = await unfollowed("Engineer");
    native.readBoard = async () => {
      throw new Error("Couldn’t reach the job board. Check your connection.");
    };
    const last = await nextMorning();
    expect(last.problems).toEqual([]);
    expect(last.unreached).toBeUndefined();
    expect(await openJobs(native)).toEqual(["Engineer"]);
  });

  test("doesn't keep an unreachable followed company from being tried again", async () => {
    const { native, nextMorning } = await unfollowed("Engineer");
    await followBoard(native, "boards.greenhouse.io/harbor");
    native.readBoard = async (_, token) => {
      if (token === "harbor") throw new Error("Couldn’t reach the job board. Check your connection.");
      return listing("Engineer");
    };
    expect(await nextMorning()).toMatchObject({
      unreached: true,
      problems: ["Harbor: Couldn’t reach the job board. Check your connection."],
    });
  });
});

describe("a posting that can't be read", () => {
  /** An answer with too few asks, which is the posting's fault. */
  const unreadable = () => ({ asks: [] });
  const noAnswer = () => new Error("Claude Code took more than three minutes. Try again.");

  /** One morning, with what Claude answers to each posting in turn. Gives back how many were asked. */
  async function lookOn(native: Awaited<ReturnType<typeof following>>, day: number, ...answers: unknown[]) {
    const before = native.asked.length;
    native.setClock(at(day, 7));
    native.answers.splice(0, native.answers.length, ...answers);
    await morning(native);
    return native.asked.length - before;
  }

  /** These jobs, first in line in the order given. */
  async function addInLine(native: FakeNative, ...ids: string[]) {
    for (const [i, id] of ids.entries()) await addJob(native, id, { found_at: `2026-12-08T0${9 - i}:00:00Z` });
  }

  const blamed = async (native: FakeNative) => {
    const [kept] = await column(native, "select value as x from settings where key = 'failed_reads'");
    return Object.keys(JSON.parse(kept!) as object).sort();
  };

  async function twoBadDays(native: Awaited<ReturnType<typeof following>>) {
    await addInLine(native, "bad");
    await lookOn(native, 9, unreadable());
    await lookOn(native, 10, unreadable());
  }

  test("is counted against it even on a morning when nothing was read", async () => {
    const native = await following();
    await addInLine(native, "a", "b");
    await lookOn(native, 9, unreadable(), { asks: "Ropes" });
    expect(await blamed(native)).toEqual(["a", "b"]);
  });

  test("is set aside after two days, and the next in line takes its place", async () => {
    const native = await following();
    await twoBadDays(native);
    for (let n = 0; n < 10; n++) await addJob(native, `next${n}`);
    expect(await lookOn(native, 11, ...Array.from({ length: 11 }, () => asks))).toBe(10);
    expect(await column(native, "select id as x from jobs where read_at is null")).toEqual(["bad"]);
  });

  test("is read after those that never failed, whatever its skills", async () => {
    const native = await following();
    await addFact(native);
    await native.db.batch([insert("fact_skills", { fact_id: "f", skill: "Splicing" })]);
    await addJob(native, "a", { posting: `${posting} Splicing too.` });
    await lookOn(native, 9, unreadable());
    await addJob(native, "bb");
    await limit(native, 1);
    await lookOn(native, 10, asks);
    expect(await readJobs(native)).toEqual(["bb"]);
  });

  test("gets no blame for an outage that starts after it", async () => {
    const native = await following();
    await addInLine(native, "a", "b", "c", "d", "e");
    await lookOn(native, 9, asks, noAnswer(), asks, noAnswer(), noAnswer());
    expect(await blamed(native)).toEqual(["b"]);
  });

  test("is set aside after two days of no answer at all, while the others are read", async () => {
    const native = await following();
    await addInLine(native, "slow", "b");
    await lookOn(native, 9, noAnswer(), asks);
    await addJob(native, "c");
    await lookOn(native, 10, asks, noAnswer());
    expect(await isGivenUp(native.db, "slow")).toBe(true);
  });

  test("is never given up on for days when nothing could be read", async () => {
    const native = await following();
    await addJob(native, "a");
    for (const day of [9, 10]) await lookOn(native, day, noAnswer());
    expect(await lookOn(native, 11, asks)).toBe(1);
  });

  test("isn't blamed when Claude's own limit ran out, even if a later one was read", async () => {
    const native = await following();
    await addInLine(native, "a", "b");
    await lookOn(native, 9, new Error("Claude Code said: You've hit your limit · resets 3pm"), asks);
    expect(await blamed(native)).toEqual([]);
  });

  test("can still be read by hand once set aside, and is then forgotten", async () => {
    const native = await following();
    await twoBadDays(native);
    expect(await lookOn(native, 11)).toBe(0);
    native.answers.push(asks);
    await readPosting(native, "bad");
    expect(await readJobs(native)).toEqual(["bad"]);
    await lookOn(native, 12);
    expect(await blamed(native)).toEqual([]);
  });
});
