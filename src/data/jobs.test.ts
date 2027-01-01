import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve, markFilled, markSent, skip } from "./applications";
import { update } from "./db";
import { addPasted, chooseFact, jobById, listJobs } from "./jobs";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const pasted = {
  company: " Larkspur ",
  title: "Backend engineer",
  place: "Remote",
  url: "larkspur.example/jobs/1",
  posting: "You write Go.\nYou run it too.",
};

const askOf = async (jobId: string, askId: string) => (await jobById(app.db, jobId))!.asks.find((a) => a.id === askId)!;
const matchOf = (askId: string) =>
  app.db.all<{ factId: string; chosenBy: string }>(
    "select fact_id as factId, chosen_by as chosenBy from matches where ask_id = ?",
    [askId],
  );

describe("a job", () => {
  test("loses its approval when it is skipped", async () => {
    await approve(app, "tidewell");
    await skip(app, "tidewell");
    expect(await jobById(app.db, "tidewell")).toMatchObject({ skipped: 1, state: "ready" });
  });

  test("shows its posting, what it asks for in order, and how the application stands", async () => {
    const job = (await jobById(app.db, "tidewell"))!;
    expect(job.posting).toContain("What we ask for:");
    expect(job.state).toBe("ready");
    expect(job.asks.map((a) => a.id)).toEqual(job.asks.map((_, i) => `tidewell-${i}`));
    expect(job.asks[0]).toMatchObject({ jobId: "tidewell", standing: expect.any(String) as string });
    expect(job.posting).toContain(job.asks[0]!.quote);
  });

  test("that isn't there is nothing", async () => {
    expect(await jobById(app.db, "no-such-job")).toBeNull();
  });
});

describe("the list of jobs", () => {
  test("has every job, newest first, with how many asks stand each way", async () => {
    const before = await listJobs(app.db);
    const id = await addPasted(app, pasted);
    const jobs = await listJobs(app.db);
    expect(jobs).toHaveLength(before.length + 1);
    expect(jobs[0]).toMatchObject({ id, state: null, counts: { proven: 0, word: 0, gap: 0 } });
    const tidewell = jobs.find((j) => j.id === "tidewell")!;
    const asks = (await jobById(app.db, "tidewell"))!.asks;
    for (const standing of ["proven", "word", "gap"] as const) {
      expect(tidewell.counts[standing]).toBe(asks.filter((a) => a.standing === standing).length);
    }
  });
});

describe("a pasted posting", () => {
  test("is saved as written, waiting to be read", async () => {
    const id = await addPasted(app, pasted);
    expect(await jobById(app.db, id)).toMatchObject({
      company: "Larkspur",
      url: "https://larkspur.example/jobs/1",
      posting: pasted.posting,
      asks: [],
    });
  });

  test("keeps whether it was remote, so the morning judges it as it is", async () => {
    const remote = async (place: string) => {
      const id = await addPasted(app, { ...pasted, place });
      return (await app.db.all<{ remote: number }>("select remote from jobs where id = ?", [id]))[0]!.remote;
    };
    expect(await remote("Remote in Canada")).toBe(1);
    expect(await remote("Leeds")).toBe(0);
    expect(await remote("Leeds, not remote")).toBe(0);
  });

  test.each([
    ["", ""],
    ["http://larkspur.example", "https://larkspur.example"],
    ["HTTPS://larkspur.example", "https://larkspur.example"],
  ])("keeps the address %j as %j", async (url, saved) => {
    const id = await addPasted(app, { ...pasted, url });
    expect((await jobById(app.db, id))!.url).toBe(saved);
  });

  test.each([
    [{ company: " " }, "Say which company it is."],
    [{ title: "" }, "Say what the job is called."],
    [{ posting: "  " }, "Paste the posting."],
    [{ posting: "a".repeat(60_001) }, "That is too long for a posting."],
    [{ url: "javascript:alert(1)" }, "Use a web address that starts with https://."],
  ])("is refused in one sentence when it has %o", async (wrong, sentence) => {
    const before = await listJobs(app.db);
    await expect(addPasted(app, { ...pasted, ...wrong })).rejects.toThrow(sentence);
    expect(await listJobs(app.db)).toEqual(before);
  });
});

describe("what the list says about a job", () => {
  test("leaves out closed jobs", async () => {
    await app.db.batch([update("jobs", { closed_at: "now" }, { id: "tidewell" })]);
    expect((await listJobs(app.db)).map((j) => j.id)).not.toContain("tidewell");
  });

  test.each(["approved", "filled"])("keeps a job that closed after it was %s, and says it closed", async (state) => {
    await approve(app, "tidewell");
    if (state === "filled") await markFilled(app, "tidewell");
    await app.db.batch([update("jobs", { closed_at: "now" }, { id: "tidewell" })]);
    expect((await listJobs(app.db)).find((j) => j.id === "tidewell")).toMatchObject({ state, closed: 1 });
  });

  test("leaves out a closed job that was sent", async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    await app.db.batch([update("jobs", { closed_at: "now" }, { id: "tidewell" })]);
    expect((await listJobs(app.db)).map((j) => j.id)).not.toContain("tidewell");
  });

  test("gives each ask's standing in the posting's order, and whether it was read, skipped or listed", async () => {
    const tidewell = (await listJobs(app.db)).find((j) => j.id === "tidewell")!;
    const asks = (await jobById(app.db, "tidewell"))!.asks;
    expect(tidewell.standings).toEqual(asks.map((a) => a.standing));
    expect(tidewell).toMatchObject({ read: 1, skipped: 0, listed: 1 });
    const id = await addPasted(app, pasted);
    expect((await listJobs(app.db)).find((j) => j.id === id)).toMatchObject({ read: 0, listed: 0 });
  });
});

describe("choosing the fact that answers an ask", () => {
  test("records that the person chose", async () => {
    await chooseFact(app, "tidewell-0", "rocket");
    expect(await matchOf("tidewell-0")).toEqual([{ factId: "rocket", chosenBy: "you" }]);
    expect(await askOf("tidewell", "tidewell-0")).toMatchObject({ factId: "rocket" });
  });

  test("can be that none does", async () => {
    await chooseFact(app, "tidewell-0", null);
    expect(await matchOf("tidewell-0")).toEqual([]);
    expect(await askOf("tidewell", "tidewell-0")).toMatchObject({ factId: null, standing: "gap" });
  });

  test("refuses a fact that was taken out, and an ask that is gone", async () => {
    await app.db.batch([{ sql: "update facts set retired_at = 'now' where id = 'rocket'" }]);
    await expect(chooseFact(app, "tidewell-0", "rocket")).rejects.toThrow("That fact isn’t in your proof any more.");
    await expect(chooseFact(app, "tidewell-0", "made-up")).rejects.toThrow("That fact isn’t in your proof any more.");
    await expect(chooseFact(app, "gone", null)).rejects.toThrow("That requirement has changed. Open the job again.");
  });
});
