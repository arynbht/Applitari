import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { approve, markSent } from "./applications";
import { resumeFor } from "./resumes";
import { noteFollowUp, recordReply, sentJobs, whatWorks } from "./sent";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const DAY = 86_400_000;

async function send(jobId: string, daysAgo = 0) {
  const then = () => new Date(app.now().getTime() - daysAgo * DAY);
  await approve(app, jobId);
  await markSent({ ...app, now: then }, jobId);
}

const sent = () => sentJobs(app.db, app.now());
const events = () => app.db.all("select job_id, what from application_events where what = 'followed_up'");

describe("what went out", () => {
  test("lists only applications that went out, the latest first, with the days since", async () => {
    await send("tidewell", 12);
    await send("palmetto", 2);
    await approve(app, "corbin");
    expect(await sent()).toEqual([
      expect.objectContaining({ jobId: "palmetto", company: "Palmetto Transit", state: "sent", days: 2, quiet: false }),
      expect.objectContaining({ jobId: "tidewell", title: "Backend engineer", state: "sent", days: 12, quiet: true }),
    ]);
  });

  test("keeps the résumé as it went out, whatever I change about myself later", async () => {
    await send("tidewell", 2);
    const before = await resumeFor(app.db, "tidewell");
    await app.db.batch([{ sql: "update person set email = 'new@example.com'" }]);
    await app.db.batch([{ sql: "update places set role = 'Chief of everything'" }]);
    expect(await resumeFor(app.db, "tidewell")).toEqual(before);
    expect((await resumeFor(app.db, "palmetto"))!.person.email).toBe("new@example.com");
  });

  test.each([
    [9, false],
    [10, true],
  ])("after %i days without a word, quiet is %s", async (days, quiet) => {
    await send("tidewell", days);
    expect((await sent())[0]).toMatchObject({ days, quiet });
  });

  test("is no longer quiet once I have followed up", async () => {
    await send("tidewell", 12);
    await noteFollowUp(app, "tidewell");
    expect((await sent())[0]).toMatchObject({ followedUp: true, quiet: false });
    expect(await events()).toEqual([{ job_id: "tidewell", what: "followed_up" }]);
  });

  test("notes no follow-up for an application that never went out", async () => {
    await noteFollowUp(app, "tidewell");
    expect(await events()).toEqual([]);
  });

  test.each(["interview", "offer", "rejected"] as const)("keeps a reply of %s", async (reply) => {
    await send("tidewell", 12);
    await recordReply(app, "tidewell", reply);
    expect((await sent())[0]).toMatchObject({ state: reply, quiet: false });
  });

  test("takes a later reply over an earlier one", async () => {
    await send("tidewell");
    await recordReply(app, "tidewell", "interview");
    await recordReply(app, "tidewell", "offer");
    expect((await sent())[0]?.state).toBe("offer");
  });

  test("takes no reply before the application went out", async () => {
    await expect(recordReply(app, "tidewell", "interview")).rejects.toThrow("Approve it first.");
  });
});

describe("what works", () => {
  const FIVE = ["tidewell", "ashgrove", "corbin", "palmetto", "linden"];
  const provenAsks = async (jobId: string) =>
    (await app.db.all("select 1 from ask_standing where job_id = ? and standing = 'proven'", [jobId])).length;

  test("says nothing until five were sent", async () => {
    for (const id of FIVE.slice(0, 4)) await send(id);
    expect(await whatWorks(app.db)).toBeNull();
  });

  test("counts replies overall, and apart for jobs with three or more asks proven", async () => {
    for (const id of FIVE) await send(id);
    await recordReply(app, "tidewell", "interview");
    await recordReply(app, "linden", "rejected");
    const strong: string[] = [];
    for (const id of FIVE) if ((await provenAsks(id)) >= 3) strong.push(id);
    expect(strong.length).toBeGreaterThan(0);
    expect(strong.length).toBeLessThan(FIVE.length);
    const replied = (ids: string[]) => ids.filter((id) => id === "tidewell" || id === "linden").length;
    const rest = FIVE.filter((id) => !strong.includes(id));
    expect(await whatWorks(app.db)).toEqual({
      all: { sent: 5, replied: 2 },
      strong: { sent: strong.length, replied: replied(strong) },
      rest: { sent: rest.length, replied: replied(rest) },
    });
  });
});
