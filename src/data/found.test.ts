import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import type { ListedPosting, Posting } from "@/domain/posting";
import { skip } from "./applications";
import { addBoard, stopFollowing, type Board } from "./boards";
import { insert, update, type Param } from "./db";
import { noteDoubts } from "./doubts";
import { clearOut, saveFound, saveListed } from "./found";
import { notSeenSince, saveStillOpen } from "./list-questions";
import { listJobs } from "./jobs";
import { latestLook } from "./looks";
import { hideCompany, saveSearch } from "./searches";
import { addSentYourself } from "./sheet";

let app: FakeNative;
let board: Board;
let today: Date;
beforeEach(async () => {
  today = new Date(2026, 11, 9, 9);
  app = await fakeNative({ now: () => today });
  board = await addBoard(app, { kind: "lever", token: "tidewell", company: "Tidewell" });
  await saveSearch(app, { id: "first", name: "Web", titles: ["web"], places: [], remote: false, minPay: null });
});

const DAY = 86_400_000;
const later = (days: number) => (today = new Date(today.getTime() + days * DAY));

const posting = (sourceId: string, more: Partial<Posting> = {}): Posting => ({
  sourceId,
  url: `https://jobs.example/${sourceId}`,
  title: `Web ${sourceId}`,
  place: "Boston",
  remote: false,
  payMin: null,
  payMax: null,
  text: "Build boats.",
  ...more,
});
const listed = (sourceId: string, company = "Harbor", more: Partial<Posting> = {}): ListedPosting => ({
  ...posting(sourceId, { remote: true, place: "Remote", ...more }),
  company,
});
const onBoard = (...postings: Posting[]) => saveFound(app, board, postings);
const onList = (...postings: ListedPosting[]) => saveListed(app, "himalayas", "web", postings);
const one = async <T = Record<string, unknown>>(sql: string, params: Param[] = []) =>
  (await app.db.all<T>(sql, params))[0];
/** What became of each posting looked at on the latest day, by its title. */
const outcomes = async () =>
  Object.fromEntries((await latestLook(app.db))!.postings.map((p) => [`${p.source} ${p.title}`, p.why ?? "new"]));

describe("what a look found and left out", () => {
  test("accounts for every posting once", async () => {
    await onBoard(posting("a"), posting("b", { title: "Baker" }));
    await onList(
      listed("c"),
      listed("d", "Tidewell, Inc.", { title: "Web a" }),
      listed("e", "Oven", { title: "Baker" }),
    );
    await hideCompany(app, "Acme");
    await onList(listed("f", "Acme"));
    expect(await outcomes()).toEqual({
      "boards Web a": "new",
      "boards Baker": "no_fit",
      "himalayas Web c": "new",
      "himalayas Web a": "same",
      "himalayas Baker": "no_fit",
      "himalayas Web f": "never",
    });
    expect((await latestLook(app.db))!.sources).toEqual([
      expect.objectContaining({ source: "boards", asked: ["Tidewell"], problem: null }),
      expect.objectContaining({ source: "himalayas", asked: ["web"], problem: null }),
    ]);
  });

  test("still calls this morning's jobs new after a second look the same day, and seen the day after", async () => {
    await onBoard(posting("a"));
    await onBoard(posting("a"));
    expect(await outcomes()).toEqual({ "boards Web a": "new" });
    later(1);
    await onBoard(posting("a"), posting("b"));
    expect(await outcomes()).toEqual({ "boards Web a": "seen", "boards Web b": "new" });
    expect(await latestLook(app.db)).toMatchObject({ day: "2026-12-10", before: "2026-12-09" });
  });

  test("moves a job I skip or that closes to what was left out", async () => {
    await onBoard(posting("a"), posting("b"));
    const { id } = (await one<{ id: string }>("select id from jobs where source_id = 'a'"))!;
    await skip(app, id);
    await onBoard(posting("a"));
    expect(await outcomes()).toEqual({ "boards Web a": "seen", "boards Web b": "closed" });
  });

  test("is forgotten in detail after a week", async () => {
    await onBoard(posting("a"));
    later(8);
    await clearOut(app);
    expect((await latestLook(app.db))!.postings).toEqual([]);
  });
});

describe("a company I no longer follow", () => {
  const titles = async () =>
    (await app.db.all<{ title: string }>("select title from jobs order by title")).map((job) => job.title);

  beforeEach(async () => {
    await onBoard(posting("a"));
    await stopFollowing(app, board.id);
    later(1);
  });

  test("gets no new job, and only the ones already here are noted", async () => {
    const found = await onBoard(posting("a"), posting("b"), posting("c", { title: "Baker" }));
    expect(found).toEqual({ added: 0, closed: 0 });
    expect(await titles()).toEqual(["Web a"]);
    expect(await outcomes()).toEqual({ "boards Web a": "seen" });
  });

  test("notes only the jobs already here when it is one never to show", async () => {
    await hideCompany(app, "Tidewell");
    await onBoard(posting("a"), posting("b"));
    expect(await outcomes()).toEqual({ "boards Web a": "never" });
  });

  test("doesn't hide a role I saw close there when a public list has it later", async () => {
    await onBoard();
    later(365);
    expect(await onList(listed("l", "Tidewell", { title: "Web a" }))).toMatchObject({ added: 1 });
  });

  test("doesn't hide a role I saw close there when its new job board has it", async () => {
    await onBoard();
    later(365);
    const moved = await addBoard(app, { kind: "ashby", token: "tidewell", company: "Tidewell" });
    expect(await saveFound(app, moved, [posting("z", { title: "Web a" })])).toMatchObject({ added: 1 });
  });

  test("leaves a job from a public list where it is when its page has it too", async () => {
    await onList(listed("l", "Tidewell", { title: "Web b" }));
    await onBoard(posting("a"), posting("b"));
    expect(await one("select public_list as list, board_id as boardId from jobs where title = 'Web b'")).toEqual({
      list: "himalayas",
      boardId: null,
    });
  });
});

describe("the same job in two places", () => {
  test("is kept from the company's own page, whichever was seen first", async () => {
    await onList(listed("c", "Tidewell Inc", { title: "Web engineer", text: "From the list." }));
    const { id } = (await one<{ id: string }>("select id from jobs"))!;
    await onBoard(
      posting("a", { title: "Web Engineer", text: "From their page.", firstPostedAt: "2026-12-01T00:00:00Z" }),
    );
    expect(
      await app.db.all("select id, public_list, board_id, source_id, url, posting, first_posted_at from jobs"),
    ).toEqual([
      {
        id,
        public_list: null,
        board_id: board.id,
        source_id: "a",
        url: "https://jobs.example/a",
        posting: "From their page.",
        first_posted_at: "2026-12-01T00:00:00Z",
      },
    ]);
    await onList(listed("c", "Tidewell Inc", { title: "Web engineer" }));
    expect(await listJobs(app.db)).toHaveLength(1);
  });

  test("takes its title, place and pay from their page too", async () => {
    await onList(listed("c", "Tidewell", { title: "Web engineer", payMin: 90_000, payMax: 90_000 }));
    await onBoard(posting("a", { title: "Web Engineer", place: "Boston" }));
    const row = () => one("select title, place, remote, pay_min as pay from jobs");
    expect(await row()).toEqual({ title: "Web Engineer", place: "Boston", remote: 0, pay: 90_000 });
  });

  test("isn't one job when a list has it in two places", async () => {
    const at = (id: string, place: string) => listed(id, "Harbor", { title: "Web support", place });
    await onList(
      at("de", "Remote in Germany"),
      at("us", "Remote in the United States"),
      at("us2", "remote in the United States"),
    );
    expect(await listJobs(app.db)).toHaveLength(2);
  });

  test("isn't offered again after I applied outside the app, until half a year later", async () => {
    const mine = { company: "Tidewell", title: "Web engineer", place: "", pay: "", url: "", posting: "" };
    await addSentYourself(app, { ...mine, sentOn: "2026-12-01" });
    expect(await onBoard(posting("a", { title: "Web engineer" }))).toMatchObject({ added: 0 });
    expect(await onList(listed("c", "Tidewell", { title: "Web engineer" }))).toMatchObject({ added: 0 });
    later(200);
    expect(await onList(listed("c", "Tidewell", { title: "Web engineer" }))).toMatchObject({ added: 1 });
  });

  test("keeps the words that were read when it moves, and stays put once I said yes", async () => {
    await onList(listed("c", "Tidewell", { title: "Web engineer", text: "We need ropes." }));
    const { id } = (await one<{ id: string }>("select id from jobs"))!;
    await app.db.batch([
      update("jobs", { read_at: "now" }, { id }),
      insert("asks", { id: "ask", job_id: id, position: 1, text: "Ropes", quote: "ropes" }),
      insert("resumes", { id: "r", job_id: id, created_at: "now" }),
      insert("applications", { job_id: id, resume_id: "r" }),
      update("applications", { state: "approved", approved_at: "now" }, { job_id: id }),
    ]);
    await onBoard(posting("a", { title: "Web engineer" }));
    expect(await one("select public_list, posting from jobs")).toEqual({
      public_list: "himalayas",
      posting: "We need ropes.",
    });
    await app.db.batch([update("applications", { state: "ready", approved_at: null }, { job_id: id })]);
    await onBoard(posting("a", { title: "Web engineer" }));
    expect(await one("select public_list, url, posting from jobs")).toEqual({
      public_list: null,
      url: "https://jobs.example/a",
      posting: "We need ropes.",
    });
  });
});

describe("a job that comes back", () => {
  const returns = () => app.db.all("select at from job_returns");

  test("after three days away is new again and says so", async () => {
    await onBoard(posting("a"));
    later(1);
    await onBoard();
    later(3);
    await onBoard(posting("a"));
    await noteDoubts(app);
    expect(await outcomes()).toEqual({ "boards Web a": "new" });
    expect(await listJobs(app.db)).toMatchObject([
      { doubts: [{ kind: "again", quote: "" }], returns: [today.toISOString()] },
    ]);
  });

  test("after a day away was only missing from the list", async () => {
    await onBoard(posting("a"));
    await onBoard();
    later(1);
    await onBoard(posting("a"));
    expect(await returns()).toEqual([]);
    expect(await outcomes()).toEqual({ "boards Web a": "seen" });
  });

  test("doesn't count when it was me who hid the company", async () => {
    await onBoard(posting("a"));
    await hideCompany(app, "Tidewell");
    await onBoard(posting("a"));
    later(9);
    await app.db.batch([update("settings", { value: "[]" }, { key: "never_show" })]);
    await onBoard(posting("a"));
    expect(await returns()).toEqual([]);
  });

  test("stays skipped when I had skipped it", async () => {
    await onBoard(posting("a"));
    await skip(app, (await one<{ id: string }>("select id from jobs"))!.id);
    await onBoard();
    later(5);
    await onBoard(posting("a"));
    expect(await outcomes()).toEqual({ "boards Web a": "seen" });
  });
});

describe("a job that closed and is back after it was found elsewhere", () => {
  const role = (sourceId: string) => posting(sourceId, { title: "Web engineer" });
  const elsewhere = (sourceId: string, place = "Remote") =>
    listed(sourceId, "Tidewell", { title: "Web engineer", place });
  const mine = { company: "Tidewell", title: "Web engineer", place: "", pay: "", url: "", posting: "" };
  const open = async () =>
    (
      await app.db.all<{ source: string }>(
        "select source_id as source from jobs where closed_at is null and source_id is not null order by source_id",
      )
    ).map((job) => job.source);
  const idOf = async (sourceId: string) =>
    (await one<{ id: string }>("select id from jobs where source_id = ?", [sourceId]))!.id;
  const close = (sourceId: string) =>
    app.db.batch([update("jobs", { closed_at: today.toISOString() }, { source_id: sourceId })]);
  const looked = (key: string) =>
    one("select outcome, job_id as jobId from looked_at where key = ? order by day desc limit 1", [key]);

  /** It was on their page, closed when they stopped listing it, and then a public list had it. */
  const closedThenListed = async () => {
    await onBoard(role("a"));
    await stopFollowing(app, board.id);
    later(1);
    await onBoard();
    await onList(elsewhere("l"));
    later(5);
  };

  test("stays closed on their page while it is open on a public list", async () => {
    await closedThenListed();
    await onBoard(role("a"));
    expect(await open()).toEqual(["l"]);
    expect(await looked(`${board.id}:a`)).toEqual({ outcome: "same", jobId: await idOf("l") });
    expect(await app.db.all("select 1 from job_returns")).toEqual([]);
  });

  test("stays closed on their page while it is open on another page of theirs", async () => {
    await onBoard(role("a"));
    await stopFollowing(app, board.id);
    later(1);
    await onBoard();
    const moved = await addBoard(app, { kind: "ashby", token: "tidewell", company: "Tidewell" });
    await saveFound(app, moved, [role("z")]);
    later(5);
    await onBoard(role("a"));
    expect(await open()).toEqual(["z"]);
    expect(await looked(`${board.id}:a`)).toEqual({ outcome: "same", jobId: await idOf("z") });
  });

  test("stays closed until half a year after I applied elsewhere, then is offered again", async () => {
    await onBoard(role("a"));
    await onBoard();
    await addSentYourself(app, { ...mine, sentOn: "2026-12-09" });
    later(5);
    await onBoard(role("a"));
    expect(await open()).toEqual([]);
    expect(await looked(`${board.id}:a`)).toMatchObject({ outcome: "same" });
    later(200);
    await onBoard(role("a"));
    expect(await open()).toEqual(["a"]);
    expect(await looked(`${board.id}:a`)).toMatchObject({ outcome: "new" });
  });

  test("stays closed after I follow the company again", async () => {
    await closedThenListed();
    await addBoard(app, { kind: "lever", token: "tidewell", company: "Tidewell" });
    await onBoard(role("a"));
    expect(await open()).toEqual(["l"]);
  });

  test("stays closed on a public list while it is open on their page", async () => {
    await onList(elsewhere("l"));
    await close("l");
    await onBoard(role("a"));
    later(5);
    await onList(elsewhere("l"));
    expect(await open()).toEqual(["a"]);
    expect(await looked("l")).toEqual({ outcome: "same", jobId: await idOf("a") });
  });

  test("stays closed on a public list until half a year after I applied elsewhere", async () => {
    await onList(elsewhere("l"));
    await close("l");
    await addSentYourself(app, { ...mine, sentOn: "2026-12-09" });
    later(5);
    await onList(elsewhere("l"));
    expect(await open()).toEqual([]);
    later(200);
    await onList(elsewhere("l"));
    expect(await open()).toEqual(["l"]);
  });

  test("is still two jobs when a public list has it in two places", async () => {
    await onList(elsewhere("de", "Remote in Germany"), elsewhere("us", "Remote in the United States"));
    await close("de");
    await onList(elsewhere("de", "Remote in Germany"));
    expect(await open()).toEqual(["de", "us"]);
  });

  test("is one job when a public list has it again under another id in the same place", async () => {
    await onList(elsewhere("one"));
    await close("one");
    await onList(elsewhere("two"));
    await onList(elsewhere("one"));
    expect(await open()).toEqual(["two"]);
  });

  test("is open once when one answer brings back two closed copies of it", async () => {
    await onList(elsewhere("one"));
    await close("one");
    await onList(elsewhere("two"));
    await close("two");
    await onList(elsewhere("one"), elsewhere("two"));
    expect(await open()).toEqual(["one"]);
  });

  test("opens again and is new after three days away when nothing else stands for it", async () => {
    await closedThenListed();
    await close("l");
    await onBoard(role("a"));
    expect(await open()).toEqual(["a"]);
    expect(await looked(`${board.id}:a`)).toMatchObject({ outcome: "new" });
  });
});

describe("dates", () => {
  test("are kept from the source, filled in later, and never lost", async () => {
    await onBoard(posting("a"));
    const dates = () => one("select first_posted_at as first, updated_at as updated from jobs");
    expect(await dates()).toEqual({ first: null, updated: null });
    await onBoard(posting("a", { firstPostedAt: "2026-09-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" }));
    await onBoard(posting("a"));
    expect(await dates()).toEqual({ first: "2026-09-01T00:00:00Z", updated: "2026-12-01T00:00:00Z" });
  });

  test("close a job on its last day, unless I applied", async () => {
    await onList(listed("c", "Harbor", { closesAt: "2026-12-11T00:00:00.000Z" }));
    expect(await clearOut(app)).toEqual({ closed: 0 });
    later(3);
    expect(await clearOut(app)).toEqual({ closed: 1 });
    expect(await clearOut(app)).toEqual({ closed: 0 });
  });
});

describe("a job on a public list", () => {
  test("isn't closed for missing from one answer, and is looked up instead", async () => {
    await onList(listed("c"), listed("d"));
    later(1);
    const from = today;
    later(0.01);
    await onList(listed("d"));
    const unseen = await notSeenSince(app.db, "himalayas", from, 6);
    expect(unseen.map((job) => job.url)).toEqual(["https://jobs.example/c"]);
    await saveStillOpen(app, unseen[0]!.id, false);
    expect((await listJobs(app.db)).map((job) => job.title)).toEqual(["Web d"]);
  });

  test("has its doubts from the start, in its own words", async () => {
    await onList(listed("c", "Harbor", { text: "Fun team.\nPay $85 for a background check." }));
    expect((await listJobs(app.db))[0]!.doubts).toEqual([{ kind: "pay", quote: "Pay $85 for a background check." }]);
  });
});

describe("the database refuses", () => {
  const jobId = async () => (await one<{ id: string }>("select id from jobs"))!.id;
  const refuses = (statement: { sql: string; params?: Param[] }, why: RegExp) =>
    expect(app.db.batch([statement])).rejects.toThrow(why);

  test("to call Himalayas' date the day it was first posted", async () => {
    await onList(listed("c"));
    const first_posted_at = "2026-12-01T00:00:00Z";
    await refuses(update("jobs", { first_posted_at }, { id: await jobId() }), /not when it was first posted/);
    await refuses(
      insert("jobs", {
        id: "x",
        company: "Harbor",
        title: "Web",
        public_list: "himalayas",
        source_id: "x",
        posting: "",
        found_at: "now",
        first_posted_at,
      }),
      /not when it was first posted/,
    );
  });

  test("a date that isn't one, and one job twice from a list", async () => {
    await onList(listed("c"));
    const id = await jobId();
    for (const column of ["first_posted_at", "updated_at", "closes_at"]) {
      await refuses(update("jobs", { [column]: "last week" }, { id }), /CHECK|first posted/);
    }
    await refuses(
      {
        sql: `insert into jobs (id, company, title, public_list, source_id, posting, found_at)
          select 'x', company, title, public_list, source_id, posting, found_at from jobs`,
      },
      /UNIQUE/,
    );
  });

  test("a doubt the posting doesn't bear out", async () => {
    await onBoard(posting("a"));
    const job_id = await jobId();
    const doubt = (kind: string, quote = "") => insert("doubts", { job_id, kind, quote });
    await refuses(doubt("pay", "Pay us first."), /isn't in the posting/);
    await refuses(doubt("chat"), /isn't in the posting/);
    await refuses(doubt("details", " "), /isn't in the posting/);
    await refuses(doubt("old"), /Nobody said when/);
    await refuses(doubt("again"), /never seen to come back/);
    await refuses(doubt("fraud", "Build boats."), /CHECK/);
    await app.db.batch([doubt("pay", "Build boats.")]);
    await refuses({ sql: "update doubts set quote = 'Something worse'" }, /keeps the words/);
  });

  test("a new job that isn't there, a second outcome, and a posting from no look", async () => {
    await onBoard(posting("b", { title: "Baker" }));
    const row = { day: "2026-12-09", source: "boards", company: "X", title: "Y" };
    await refuses(insert("looked_at", { ...row, key: "k", outcome: "new" }), /one that was kept/);
    await refuses({ sql: "update looked_at set outcome = 'new'" }, /one that was kept/);
    await refuses(insert("looked_at", { ...row, key: "k", outcome: "hidden" }), /CHECK/);
    await refuses(insert("looked_at", { ...row, key: "k", outcome: "no_fit", url: "javascript:alert(1)" }), /CHECK/);
    await refuses(insert("looked_at", { ...row, key: `${board.id}:b`, outcome: "same" }), /UNIQUE/);
    await refuses(insert("looked_at", { ...row, day: "2026-12-08", key: "k", outcome: "no_fit" }), /FOREIGN KEY/);
  });

  test("a search with no name, a wage of nothing, or words that aren't a list", async () => {
    for (const change of [{ name: " " }, { min_pay: 0 }, { titles: "web" }, { places: "{}" }, { remote: 2 }]) {
      await refuses(update("searches", change, { id: "first" }), /CHECK|malformed/);
    }
  });
});
