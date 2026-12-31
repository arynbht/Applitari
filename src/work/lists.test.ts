import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { listJobs } from "@/data/jobs";
import { latestLook } from "@/data/looks";
import { removeSearch, saveEverySearch, saveSearch } from "@/data/searches";
import type { ListQuestion } from "@/native/native";
import { checkLists } from "./lists";

const HOUR = 60 * 60 * 1000;

let app: FakeNative;
let today: Date;
let asked: ListQuestion[];
/** What the list says to each question. */
let reply: (question: ListQuestion) => { status: number; body: string };

beforeEach(async () => {
  today = new Date(2026, 11, 9, 7);
  asked = [];
  reply = () => ({ status: 200, body: '{"jobs":[]}' });
  app = await fakeNative({
    now: () => today,
    async readList(list, question) {
      expect(list).toBe("himalayas");
      asked.push(question);
      return reply(question);
    },
  });
});

const later = (hours: number) => (today = new Date(today.getTime() + hours * HOUR));
const search = (name: string, titles: string[], more = {}) =>
  saveSearch(app, { id: null, name, titles, places: [], remote: true, minPay: null, ...more });
const words = () => asked.map((question) => (question.kind === "search" ? question.words : question.job));
const jobs = (...names: string[]) => ({
  status: 200,
  body: JSON.stringify({
    jobs: names.map((name) => ({
      guid: name,
      title: `Web ${name}`,
      companyName: "Harbor",
      applicationLink: `https://himalayas.app/companies/harbor/jobs/${name}?utm_source=api`,
      locationRestrictions: [],
    })),
  }),
});
const look = async () => (await checkLists(app))[0]!;
const himalayas = async () => (await latestLook(app.db))?.sources.find((s) => s.source === "himalayas");

describe("what a list is asked", () => {
  test("nothing, while no search names a title", async () => {
    expect(await look()).toMatchObject({ tried: false, problem: null });
    expect(asked).toEqual([]);
    expect(await latestLook(app.db)).toBeNull();
  });

  test("the titles of each search in turn, once each, and only for searches a remote job can fit", async () => {
    await search("Web", ["web", "Frontend"]);
    await search("Data", ["data", "WEB"]);
    await search("Near home", ["carpenter"], { places: ["Portland"], remote: false });
    await saveEverySearch(app, { neverShow: ["Secret Employer"], country: "US" });
    await look();
    expect(words()).toEqual(["web", "data", "Frontend"]);
    // Nothing else about the person goes along.
    expect(asked[0]).toEqual({ kind: "search", words: "web", country: "US" });
    expect(await himalayas()).toMatchObject({ asked: ["web", "data", "Frontend"], problem: null });
  });

  test("six titles at a look, the rest first at the next, and none again within the hour", async () => {
    await search("Many", ["a", "b", "c", "d", "e", "f", "g", "h"]);
    await look();
    expect(words()).toEqual(["a", "b", "c", "d", "e", "f"]);
    later(0.5);
    await look();
    expect(words().slice(6)).toEqual(["g", "h"]);
    await look();
    expect(asked).toHaveLength(8);
    later(24);
    await look();
    expect(words().slice(8)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  test("one question at a time", async () => {
    let open = 0;
    app.readList = async () => {
      expect(++open).toBe(1);
      await Promise.resolve();
      open--;
      return jobs();
    };
    await search("Web", ["web", "frontend"]);
    await look();
  });
});

describe("a list that refuses", () => {
  beforeEach(() => search("Web", ["web", "frontend"]));

  test("one title doesn't hold up the others, now or the next morning", async () => {
    await search("Odd", ["odd", "nurse"]);
    reply = (question) => (question.kind === "search" && question.words === "odd" ? { status: 500, body: "" } : jobs());
    expect((await look()).problem).toMatch("error (500)");
    expect(words()).toEqual(["web", "odd", "frontend", "nurse"]);
    later(0.1);
    await look();
    expect(words().slice(4)).toEqual(["odd"]);
  });

  test("because it had enough is left alone for an hour, and I'm told", async () => {
    reply = () => ({ status: 429, body: "" });
    const { problem, reached } = await look();
    expect(problem).toMatch(/^Himalayas has had enough questions for now, so Applitari stopped asking\./);
    expect(reached).toBe(true);
    expect(asked).toHaveLength(1);
    expect(await himalayas()).toMatchObject({ problem });
    reply = () => jobs("a");
    later(0.9);
    expect(await look()).toMatchObject({ tried: false });
    expect(asked).toHaveLength(1);
    later(0.2);
    expect(await look()).toMatchObject({ added: 1, problem: null });
    expect(await himalayas()).toMatchObject({ problem: null });
  });

  test("keeps what it answered before", async () => {
    reply = () => (asked.length === 1 ? jobs("a") : { status: 503, body: "" });
    expect(await look()).toMatchObject({
      added: 1,
      problem: "Himalayas answered with an error (503). It may work later.",
    });
    expect(await listJobs(app.db)).toHaveLength(1);
  });

  test("with something unreadable, or no connection, is a sentence", async () => {
    reply = () => ({ status: 200, body: "<html>" });
    expect(await look()).toMatchObject({ reached: true, problem: "Himalayas sent a list Applitari can’t read." });
    reply = () => {
      throw new Error("Couldn't reach Himalayas. Check your connection.");
    };
    expect(await look()).toMatchObject({ reached: false, problem: "Couldn't reach Himalayas. Check your connection." });
  });
});

describe("jobs it doesn't name any more", () => {
  beforeEach(async () => {
    await search("Web", ["web"]);
    await removeSearch(app, "first");
    reply = () => jobs("a", "b");
    await look();
    asked = [];
    later(24);
  });

  test.each([404, 410])("are looked up and close when the answer is %i", async (status) => {
    reply = (question) => (question.kind === "search" ? jobs("a") : { status, body: "" });
    expect(await look()).toMatchObject({ added: 0, closed: 1 });
    expect(asked[1]).toEqual({ kind: "job", company: "harbor", job: "b" });
    expect((await listJobs(app.db)).map((job) => job.title)).toEqual(["Web a"]);
  });

  test("stay when they are still open, and when it stops answering", async () => {
    reply = (question) => (question.kind === "search" ? jobs("a") : { status: 200, body: "{}" });
    expect(await look()).toMatchObject({ closed: 0, problem: null });
    later(24);
    reply = (question) => (question.kind === "search" ? jobs("a") : { status: 429, body: "" });
    expect(await look()).toMatchObject({ closed: 0 });
    expect(await listJobs(app.db)).toHaveLength(2);
  });
});
