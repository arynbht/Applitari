import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { stopFollowing } from "@/data/boards";
import { update } from "@/data/db";
import { jobById } from "@/data/jobs";
import { saveEverySearch, savedSearches, saveSearch } from "@/data/searches";
import type { Posting } from "@/domain/posting";
import { checkBoard, followBoard } from "./boards";

type Listed = { id: string; name: string } & Record<string, unknown>;

const listed = (id: number, more: Record<string, unknown> = {}): Listed => ({
  id: String(id),
  name: `Web engineer ${id}`,
  company: { identifier: "TidewellEnergy", name: "Tidewell Energy" },
  releasedDate: "2026-12-01T09:00:00.000Z",
  location: { city: "Umeå", region: "AC", country: "se", remote: false, fullLocation: "Umeå, Sweden" },
  ...more,
});
const whole = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  postingUrl: `https://jobs.smartrecruiters.com/TidewellEnergy/${id}-web-engineer`,
  jobAd: {
    sections: {
      companyDescription: { title: "Who we are", text: "<p>We sail.</p>" },
      jobDescription: { title: "The job", text: "<ul><li>Ropes</li><li>Type<b>Script</b></li></ul>" },
      qualifications: { title: "You have", text: "" },
      videos: { urls: [] },
    },
  },
  ...more,
});

let app: FakeNative;
let today: Date;
let jobs: Listed[];
/** What its own address says of one job. Nothing stands for an ordinary answer. */
let say: (id: string) => { status: number; body: string } | undefined;
/** What its list says from one job on. Nothing stands for an ordinary page. */
let sayPage: (from: number) => object | undefined;
let pages: number[];
let asked: string[];

beforeEach(async () => {
  today = new Date("2026-12-09T15:00:00Z");
  jobs = [listed(1)];
  say = () => undefined;
  sayPage = () => undefined;
  pages = [];
  asked = [];
  app = await fakeNative({
    now: () => today,
    async readBoard(kind, token, from = 0) {
      expect([kind, token]).toEqual(["smartrecruiters", "TidewellEnergy"]);
      pages.push(from);
      const page = { offset: from, limit: 100, totalFound: jobs.length, content: jobs.slice(from, from + 100) };
      return JSON.stringify(sayPage(from) ?? page);
    },
    async readBoardJob(kind, token, job) {
      expect([kind, token]).toEqual(["smartrecruiters", "TidewellEnergy"]);
      asked.push(job);
      return say(job) ?? { status: 200, body: JSON.stringify(whole(job)) };
    },
  });
});

const follow = () => followBoard(app, "https://careers.smartrecruiters.com/TidewellEnergy");
const nextDay = () => (today = new Date(today.getTime() + 24 * 60 * 60 * 1000));
const saved = () =>
  app.db.all<Record<string, unknown>>(
    "select source_id as id, closed_at is not null as closed from jobs order by cast(source_id as integer)",
  );
const problem = async () => (await app.db.all<{ problem: string | null }>("select problem from boards"))[0]!.problem;
const searchFor = async (more: Partial<Posting> & { titles?: string[]; minPay?: number | null }) =>
  saveSearch(app, { ...(await savedSearches(app.db))[0]!, ...more });

test("a new job comes with its words, its place, its day and its own address", async () => {
  expect(await checkBoard(app, await follow())).toEqual({ added: 1, closed: 0, waiting: 0 });
  const [row] = await app.db.all<{ id: string }>("select id from jobs");
  expect(await jobById(app.db, row!.id)).toMatchObject({
    company: "Tidewell Energy",
    title: "Web engineer 1",
    place: "Umeå, Sweden",
    url: "https://jobs.smartrecruiters.com/TidewellEnergy/1-web-engineer",
    firstPostedAt: "2026-12-01T09:00:00.000Z",
    posting: "Who we are\nWe sail.\n\nThe job\nRopes\nTypeScript",
  });
  expect(await app.db.all("select company, problem from boards")).toEqual([
    { company: "Tidewell Energy", problem: null },
  ]);
});

describe("asks as little as it can", () => {
  test("only for the words of a job that is new and fits", async () => {
    jobs = [listed(1), listed(2, { name: "Baker" }), listed(3)];
    await searchFor({ titles: ["engineer"] });
    const board = await follow();
    await checkBoard(app, board);
    expect(asked).toEqual(["1", "3"]);
    nextDay();
    jobs.push(listed(4));
    await checkBoard(app, board);
    expect(asked).toEqual(["1", "3", "4"]);
  });

  test("twenty at a look, and the next look goes on with the others", async () => {
    jobs = Array.from({ length: 23 }, (_, i) => listed(i + 1));
    const board = await follow();
    expect(await checkBoard(app, board)).toMatchObject({ added: 20, waiting: 3 });
    expect(await checkBoard(app, board)).toMatchObject({ added: 3, waiting: 0 });
    expect(asked).toHaveLength(23);
  });

  test("for nothing but the list at a company that isn't followed or never to be shown", async () => {
    const board = await follow();
    await checkBoard(app, board);
    jobs.push(listed(2));
    await stopFollowing(app, board.id);
    await checkBoard(app, board);
    await follow();
    await saveEverySearch(app, { neverShow: ["Tidewell"], country: "" });
    await checkBoard(app, { ...board, company: "Tidewell Energy" });
    expect(asked).toEqual(["1"]);
  });

  test("one whose pay turned out too low doesn't keep the others waiting", async () => {
    await searchFor({ titles: ["engineer"], minPay: 90000 });
    jobs = Array.from({ length: 21 }, (_, i) => listed(i + 1));
    const low = { min: 30000, max: 40000, currency: "USD", period: "YEARLY" };
    say = (id) => (id === "21" ? undefined : { status: 200, body: JSON.stringify(whole(id, { compensation: low })) });
    const board = await follow();
    expect(await checkBoard(app, board)).toMatchObject({ added: 0, waiting: 1 });
    expect(await checkBoard(app, board)).toMatchObject({ added: 1 });
  });
});

describe("a list in pages", () => {
  test("is read to its end, and a job that left closes", async () => {
    jobs = Array.from({ length: 250 }, (_, i) => listed(i + 1, { name: i === 240 ? "Sailor" : "Baker" }));
    await searchFor({ titles: ["sailor"] });
    const board = await follow();
    await checkBoard(app, board);
    expect(pages).toEqual([0, 100, 200]);
    jobs = jobs.filter((job) => job.name === "Baker");
    expect(await checkBoard(app, board)).toMatchObject({ closed: 1 });
  });

  test("too long to read whole closes only what its own address says is gone", async () => {
    const board = await follow();
    jobs = [listed(1), listed(2), listed(3)];
    await checkBoard(app, board);
    asked = [];
    pages = [];
    jobs = Array.from({ length: 2100 }, (_, i) => listed(i + 100, { name: "Baker" }));
    await searchFor({ titles: ["engineer"] });
    say = (id) => (id === "2" ? { status: 404, body: "" } : undefined);
    expect(await checkBoard(app, board)).toMatchObject({ closed: 1 });
    expect(pages).toHaveLength(20);
    expect(asked.toSorted()).toEqual(["1", "2", "3"]);
    expect(await saved()).toEqual([
      { id: "1", closed: 0 },
      { id: "2", closed: 1 },
      { id: "3", closed: 0 },
    ]);
  });
});

describe("closes no job that may still be open", () => {
  const three = async () => {
    const board = await follow();
    jobs = [listed(1), listed(2), listed(3)];
    await checkBoard(app, board);
    asked = [];
    return board;
  };
  const open = async () => (await saved()).filter((job) => !job.closed).map((job) => job.id);

  test("when a page comes back empty before the end", async () => {
    const board = await three();
    jobs = Array.from({ length: 150 }, (_, i) => listed(i + 100, { name: "Baker" }));
    sayPage = (from) => (from > 0 ? { totalFound: 150, content: [] } : undefined);
    await searchFor({ titles: ["engineer"] });
    expect(await checkBoard(app, board)).toMatchObject({ closed: 0 });
    expect(await open()).toEqual(["1", "2", "3"]);
  });

  test("when one left while the pages were read, and another slipped between them", async () => {
    const board = await three();
    jobs = [...Array.from({ length: 100 }, (_, i) => listed(i + 100, { name: "Baker" })), ...jobs];
    sayPage = (from) => {
      if (from === 0) jobs.shift();
      return undefined;
    };
    await searchFor({ titles: ["engineer"] });
    expect(await checkBoard(app, board)).toMatchObject({ closed: 0 });
    expect(asked).toEqual(["1"]);
  });

  test("when the whole list is empty, unless the job's own address says it is gone", async () => {
    const board = await three();
    jobs = [];
    say = (id) =>
      ({ "1": { status: 404, body: "" }, "2": { status: 200, body: JSON.stringify(whole("2", { active: false })) } })[
        id
      ];
    expect(await checkBoard(app, board)).toMatchObject({ closed: 2 });
    expect(await open()).toEqual(["3"]);
    expect(await problem()).toMatch(/^SmartRecruiters lists no jobs under that name now\./);
  });

  test("and asks nothing more once it has had enough", async () => {
    const board = await three();
    jobs = Array.from({ length: 2100 }, (_, i) => listed(i + 100));
    say = () => ({ status: 429, body: "" });
    await checkBoard(app, board);
    expect(asked).toEqual(["100"]);
    expect(await open()).toEqual(["1", "2", "3"]);
  });
});

describe("when something is wrong", () => {
  test("a connection that drops halfway keeps what was read before it", async () => {
    jobs = [listed(1), listed(2), listed(3)];
    say = (id) => {
      if (id === "2") throw new Error("Couldn't reach the job board. Check your connection.");
      return undefined;
    };
    expect(await checkBoard(app, await follow())).toMatchObject({ added: 1, waiting: 2 });
    expect(await saved()).toEqual([{ id: "1", closed: 0 }]);
  });

  test("a job taken down meanwhile isn't kept", async () => {
    say = (id) => ({ status: 200, body: JSON.stringify(whole(id, { active: false })) });
    expect(await checkBoard(app, await follow())).toMatchObject({ added: 0, waiting: 0 });
  });

  test("a job that fits only since I changed my search meanwhile waits for its words", async () => {
    jobs = [listed(1), listed(2, { name: "Baker" })];
    await searchFor({ titles: ["engineer"] });
    app.readBoardJob = async (_kind, _token, job) => {
      await searchFor({ titles: ["baker"] });
      return { status: 200, body: JSON.stringify(whole(job)) };
    };
    const board = await follow();
    await checkBoard(app, board);
    expect(await saved()).toEqual([]);
    await checkBoard(app, board);
    expect(await app.db.all("select title, posting <> '' as words from jobs")).toEqual([{ title: "Baker", words: 1 }]);
  });

  test("a name nobody has is said, since it answers with an empty list", async () => {
    jobs = [];
    expect(await checkBoard(app, await follow())).toMatchObject({ added: 0 });
    expect(await problem()).toMatch(/^SmartRecruiters lists no jobs under that name now\./);
  });

  test("it stops when it has had enough, and keeps what it got", async () => {
    jobs = [listed(1), listed(2), listed(3)];
    say = (id) => (id === "2" ? { status: 429, body: "" } : undefined);
    expect(await checkBoard(app, await follow())).toMatchObject({ added: 1, waiting: 2 });
    expect(asked).toEqual(["1", "2"]);
  });

  test("one job that can't be read, or is gone meanwhile, doesn't hold up the others", async () => {
    jobs = [listed(1), listed(2), listed(3)];
    say = (id) => ({ "1": { status: 200, body: "{}" }, "2": { status: 404, body: "" } })[id];
    expect(await checkBoard(app, await follow())).toMatchObject({ added: 1, waiting: 1 });
    expect(await saved()).toEqual([{ id: "3", closed: 0 }]);
  });

  test("in another shape it says so, and closes nothing", async () => {
    const board = await follow();
    await checkBoard(app, board);
    jobs = [{ id: "9", name: " " }];
    await expect(checkBoard(app, board)).rejects.toThrow("SmartRecruiters sent something Applitari can’t read.");
    expect(await saved()).toEqual([{ id: "1", closed: 0 }]);
    jobs = [listed(2)];
    say = () => ({ status: 200, body: "<html>" });
    // The list itself was fine, so what it says of the other jobs still counts.
    expect(await checkBoard(app, board)).toMatchObject({ added: 0, closed: 1 });
    expect(await problem()).toBe("SmartRecruiters sent something Applitari can’t read.");
  });
});

describe("what it says about a job", () => {
  const only = async () => (await app.db.all<Record<string, unknown>>("select * from jobs"))[0]!;
  const look = async (job: Record<string, unknown>, more: Record<string, unknown> = {}) => {
    jobs = [listed(1, job)];
    say = (id) => ({ status: 200, body: JSON.stringify(whole(id, more)) });
    await checkBoard(app, await follow());
    return only();
  };

  test.each([
    [
      { min: 520000, max: null, currency: "SEK", period: "YEARLY" },
      { pay_min: 520000, pay_max: null },
    ],
    [
      { max: 2450, currency: "EUR", period: "MONTHLY" },
      { pay_min: null, pay_said: "€2,450 a month" },
    ],
    [{ min: 25, currency: "PLN", period: "HOURLY" }, { pay_said: "PLN 25 an hour" }],
    [
      { min: 25, max: 30, currency: "EUR" },
      { pay_min: null, pay_max: null, pay_said: "" },
    ],
  ])("reads pay of %j", async (compensation, pay) => {
    expect(await look({}, { compensation })).toMatchObject(pay);
  });

  test("a remote job is one, and a place without its whole name is put together", async () => {
    const location = { city: "Malmö", country: "se", remote: true };
    expect(await look({ location })).toMatchObject({ remote: 1, place: "Malmö, SE" });
  });

  test("an address that leads elsewhere gives way to its own", async () => {
    expect(await look({}, { postingUrl: "https://elsewhere.example/1" })).toMatchObject({
      url: "https://jobs.smartrecruiters.com/TidewellEnergy/1",
    });
  });
});

test("a job found on a public list before moves to the company's page with its words", async () => {
  const board = await follow();
  await checkBoard(app, board);
  await app.db.batch([
    update(
      "jobs",
      { board_id: null, public_list: "himalayas", first_posted_at: null, source_id: "x", posting: "Short." },
      { title: "Web engineer 1" },
    ),
  ]);
  await checkBoard(app, board);
  expect(await app.db.all("select source_id as id, public_list as list, posting from jobs")).toEqual([
    { id: "1", list: null, posting: "Who we are\nWe sail.\n\nThe job\nRopes\nTypeScript" },
  ]);
});
