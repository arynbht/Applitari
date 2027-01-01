import { describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { update } from "@/data/db";
import { savedSearches, saveSearch } from "@/data/searches";
import { checkBoard, followBoard, readPostings } from "./boards";

type Kind = Parameters<typeof readPostings>[0];

const NOW = new Date("2026-12-09T15:00:00Z");
const content = "<h2>The job</h2><p>Sail &amp; code.</p><ul>\n<li>Ropes</li>\n<li>Type<b>Script</b></li>\n</ul>";
const escaped = (html: string) => html.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const greenhouse = (...jobs: unknown[]) => JSON.stringify({ jobs });
const gh = (id: number, title = "Engineer") => ({
  id,
  title,
  absolute_url: `https://boards.greenhouse.io/tidewell/jobs/${id}`,
  location: { name: "Boston" },
  content: escaped(content),
});

const lever = {
  id: "abc",
  text: "Engineer",
  hostedUrl: "https://jobs.lever.co/tidewell/abc",
  categories: { location: "Boston" },
  workplaceType: "remote",
  descriptionPlain: "We sail.\r\nCome along.",
  lists: [{ text: "You have", content: "<li>Ropes</li><li>Knots&nbsp;&amp; splices</li>" }],
  additionalPlain: "Apply soon.",
  salaryRange: { min: 100000, max: 130000, currency: "USD", interval: "per-year-salary" },
};

const ashby = {
  id: "xyz",
  title: "Engineer",
  jobUrl: "https://jobs.ashbyhq.com/tidewell/xyz",
  location: "Portland",
  isRemote: true,
  isListed: true,
  descriptionPlain: "We sail.",
  compensation: {
    summaryComponents: [
      { compensationType: "EquityPercentage", minValue: 1, maxValue: 2, interval: "NONE" },
      { compensationType: "Salary", minValue: 90000, maxValue: 95000.5, interval: "1 YEAR", currencyCode: "USD" },
    ],
  },
};

describe("a board's list", () => {
  test("from Greenhouse reads as plain text with a line for each item", () => {
    expect(readPostings("greenhouse", greenhouse(gh(1)), NOW)).toEqual([
      {
        sourceId: "1",
        url: "https://boards.greenhouse.io/tidewell/jobs/1",
        title: "Engineer",
        place: "Boston",
        remote: false,
        payMin: null,
        payMax: null,
        text: "The job\n\nSail & code.\n\nRopes\nTypeScript",
      },
    ]);
  });

  test("drops scripts and styles and decodes what is written as a code", () => {
    const html = "<style>p{}</style><p>Caf&#233; &#x2014; 5&nbsp;days<br>a week</p><script>alert(1)</script>";
    const [job] = readPostings("greenhouse", greenhouse({ ...gh(1), content: escaped(html) }), NOW);
    expect(job!.text).toBe("Café — 5 days\na week");
  });

  test("keeps a table's cells apart and reads named letters", () => {
    const html = "<table><tr><td>Pay</td><td>&euro;100</td></tr></table>Caf&eacute; &Eacute;cole &constructor;";
    const [job] = readPostings("greenhouse", greenhouse({ ...gh(1), content: escaped(html) }), NOW);
    expect(job!.text).toBe("Pay €100\n\nCafé École &constructor;");
  });

  test("reads a posting full of broken tags without stopping the app", () => {
    const from = performance.now();
    readPostings("greenhouse", greenhouse({ ...gh(1), content: "<a".repeat(200_000) }), NOW);
    expect(performance.now() - from).toBeLessThan(1500);
  });

  test("from Lever keeps its lists and yearly pay", () => {
    expect(readPostings("lever", JSON.stringify([lever]), NOW)).toEqual([
      {
        sourceId: "abc",
        url: "https://jobs.lever.co/tidewell/abc",
        title: "Engineer",
        place: "Boston",
        remote: true,
        payMin: 100000,
        payMax: 130000,
        payCurrency: "USD",
        text: "We sail.\nCome along.\n\nYou have\nRopes\nKnots & splices\n\nApply soon.",
      },
    ]);
  });

  test("from Ashby keeps the salary and leaves out what isn't listed", () => {
    const hidden = { ...ashby, id: "no", isListed: false };
    expect(readPostings("ashby", JSON.stringify({ jobs: [ashby, hidden] }), NOW)).toEqual([
      {
        sourceId: "xyz",
        url: "https://jobs.ashbyhq.com/tidewell/xyz",
        title: "Engineer",
        place: "Portland",
        remote: true,
        payMin: 90000,
        payMax: 95001,
        payCurrency: "USD",
        text: "We sail.",
      },
    ]);
  });

  describe("with dates", () => {
    const read = (kind: Kind, json: unknown) => readPostings(kind, JSON.stringify(json), NOW)[0];

    test("keeps the ones each board gives", () => {
      const both = { ...gh(1), first_published: "2026-10-01T09:00:00-04:00", updated_at: "2026-12-01T09:00:00Z" };
      expect(read("greenhouse", { jobs: [both] })).toMatchObject({
        firstPostedAt: "2026-10-01T13:00:00.000Z",
        updatedAt: "2026-12-01T09:00:00.000Z",
      });
      expect(read("lever", [{ ...lever, createdAt: Date.UTC(2026, 9, 1) }])).toMatchObject({
        firstPostedAt: "2026-10-01T00:00:00.000Z",
      });
      expect(read("ashby", { jobs: [{ ...ashby, publishedAt: "2026-10-01T00:00:00Z" }] })).toMatchObject({
        firstPostedAt: "2026-10-01T00:00:00.000Z",
      });
    });

    test.each([[undefined], [null], ["last week"], ["0001-01-01"], ["2031-01-01"], [{ at: 1 }]])(
      "leaves out one that is %j, and keeps the job",
      (date) => {
        expect(read("greenhouse", { jobs: [{ ...gh(1), first_published: date, updated_at: date }] })).toMatchObject({
          sourceId: "1",
          firstPostedAt: undefined,
          updatedAt: undefined,
        });
        expect(read("lever", [{ ...lever, createdAt: date }])!.firstPostedAt).toBeUndefined();
        expect(read("ashby", { jobs: [{ ...ashby, publishedAt: date }] })!.firstPostedAt).toBeUndefined();
      },
    );
  });

  test("keeps a year's pay in the currency it is in", () => {
    const inEuros = { ...lever, salaryRange: { ...lever.salaryRange, currency: "EUR" } };
    expect(readPostings("lever", JSON.stringify([inEuros]), NOW)[0]).toMatchObject({
      payMin: 100000,
      payMax: 130000,
      payCurrency: "EUR",
    });
  });

  test.each([
    ["by the hour", { interval: "per-hour-wage" }],
    ["in no currency anyone knows", { currency: "euros" }],
  ])("gives no pay from Lever when it is %s", (_, change) => {
    const other = { ...lever, salaryRange: { ...lever.salaryRange, ...change } };
    expect(readPostings("lever", JSON.stringify([other]), NOW)[0]).toMatchObject({ payMin: null, payMax: null });
  });

  test.each<[string, number, number, string | undefined]>([
    ["1 HOUR", 20, 25.5, "£20 to £25.50 an hour"],
    ["1 MONTH", 3000, 3000, "£3k a month"],
    ["NONE", 3000, 3000, undefined],
  ])("says Ashby's pay for %s in words", (interval, minValue, maxValue, paySaid) => {
    const salary = { compensationType: "Salary", interval, currencyCode: "GBP", minValue, maxValue };
    const job = { ...ashby, compensation: { summaryComponents: [salary] } };
    expect(readPostings("ashby", JSON.stringify({ jobs: [job] }), NOW)[0]).toEqual(
      expect.objectContaining({ payMin: null, payMax: null, ...(paySaid && { paySaid }) }),
    );
  });

  test("leaves out an entry with no id, title or https address", () => {
    const bad = [
      { ...gh(2), id: undefined },
      { ...gh(3), title: " " },
      { ...gh(4), absolute_url: "http://jobs.example/4" },
      null,
    ];
    expect(readPostings("greenhouse", greenhouse(gh(1), ...bad), NOW).map((p) => p.sourceId)).toEqual(["1"]);
  });

  test.each<[Kind, string]>([
    ["greenhouse", "<html>"],
    ["greenhouse", "[]"],
    ["lever", '{"ok":false}'],
    ["ashby", '{"jobs":1}'],
    ["ashby", '{"jobs":[{"name":"renamed"}]}'],
  ])("in another shape says so (%s %s)", (kind, json) => {
    expect(() => readPostings(kind, json, NOW)).toThrow("The job board sent a list Applitari can’t read.");
  });
});

describe("following a board", () => {
  test.each([
    ["https://boards.greenhouse.io/tidewell", "greenhouse"],
    ["https://job-boards.greenhouse.io/tidewell/jobs/1", "greenhouse"],
    [" jobs.lever.co/tidewell ", "lever"],
    ["https://jobs.ashbyhq.com/tidewell?utm=x", "ashby"],
    ["https://careers.smartrecruiters.com/tidewell", "smartrecruiters"],
    ["https://jobs.smartrecruiters.com/tidewell/744000012345678-engineer", "smartrecruiters"],
    [
      "https://jobs.smartrecruiters.com/oneclick-ui/company/tidewell/publication/1a2b?dcr_ci=tidewell",
      "smartrecruiters",
    ],
  ])("works out the board from %s", async (address, kind) => {
    const app = await fakeNative();
    expect(await followBoard(app, address)).toMatchObject({ kind, token: "tidewell", company: "Tidewell" });
    expect(await app.db.all("select kind, token from boards")).toEqual([{ kind, token: "tidewell" }]);
  });

  test.each([
    "https://tidewell.example/careers",
    "https://jobs.lever.co/",
    "https://job-boards.eu.greenhouse.io/tidewell",
    "https://boards.greenhouse.io/embed/job_board?for=tidewell",
    "https://jobs.ashbyhq.com/Tide%20Well",
    "tidewell",
    "",
  ])("says which links work for %j", async (address) => {
    const app = await fakeNative();
    await expect(followBoard(app, address)).rejects.toThrow(
      "Paste a careers link from boards.greenhouse.io, job-boards.greenhouse.io, jobs.lever.co, jobs.ashbyhq.com, jobs.smartrecruiters.com or careers.smartrecruiters.com.",
    );
  });
});

describe("checking a board", () => {
  async function following(reply: () => string) {
    const asked: string[] = [];
    const app = await fakeNative({
      async readBoard(kind, token) {
        asked.push(`${kind}/${token}`);
        return reply();
      },
    });
    const board = await followBoard(app, "https://boards.greenhouse.io/tidewell");
    return { app, board, asked };
  }
  const onlyTitles = async (app: FakeNative, titles: string[]) => {
    const [first] = await savedSearches(app.db);
    await saveSearch(app, { ...first!, titles });
  };
  const state = (app: FakeNative) => app.db.all("select checked_at as checkedAt, problem from boards");
  const jobs = (app: FakeNative) => app.db.all("select title, closed_at as closedAt from jobs order by title");

  test("keeps what fits my searches and notes when it looked", async () => {
    const { app, board, asked } = await following(() => greenhouse(gh(1), gh(2, "Baker")));
    await onlyTitles(app, ["engineer"]);
    expect(await checkBoard(app, board)).toEqual({ added: 1, closed: 0, waiting: 0 });
    expect(asked).toEqual(["greenhouse/tidewell"]);
    expect(await jobs(app)).toEqual([{ title: "Engineer", closedAt: null }]);
    expect(await state(app)).toEqual([{ checkedAt: "2026-12-09T15:00:00.000Z", problem: null }]);
  });

  test("doesn't close a job still listed just because my searches changed", async () => {
    const { app, board } = await following(() => greenhouse(gh(1)));
    await checkBoard(app, board);
    await onlyTitles(app, ["baker"]);
    expect(await checkBoard(app, board)).toEqual({ added: 0, closed: 0, waiting: 0 });
    expect(await jobs(app)).toEqual([{ title: "Engineer", closedAt: null }]);
  });

  test("closes the jobs of a company I asked never to see", async () => {
    const { app, board } = await following(() => greenhouse(gh(1)));
    await checkBoard(app, board);
    await app.db.batch([update("settings", { value: JSON.stringify([board.company]) }, { key: "never_show" })]);
    expect(await checkBoard(app, board)).toEqual({ added: 0, closed: 1, waiting: 0 });
  });

  test("notes what went wrong, closes nothing, and clears it next time", async () => {
    let reply = () => greenhouse(gh(1));
    const { app, board } = await following(() => reply());
    await checkBoard(app, board);
    reply = () => {
      throw new Error("There is no job board by that name.");
    };
    await expect(checkBoard(app, board)).rejects.toThrow("There is no job board by that name.");
    reply = () => "{}";
    await expect(checkBoard(app, board)).rejects.toThrow("can’t read");
    expect(await jobs(app)).toEqual([{ title: "Engineer", closedAt: null }]);
    expect(await state(app)).toEqual([
      { checkedAt: "2026-12-09T15:00:00.000Z", problem: "The job board sent a list Applitari can’t read." },
    ]);
    reply = () => greenhouse();
    expect(await checkBoard(app, board)).toEqual({ added: 0, closed: 1, waiting: 0 });
    expect(await state(app)).toEqual([{ checkedAt: "2026-12-09T15:00:00.000Z", problem: null }]);
  });
});
