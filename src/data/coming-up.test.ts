import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import type { InterviewTime } from "@/domain/applied";
import { fillSample, fillSent } from "@/sample/fill";
import { interviewsUpNext, noteThanks, sayHowItWent } from "./coming-up";
import { insert } from "./db";
import { addInterview, changeInterview, preparation } from "./interviews";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
});

const next = async () => (await interviewsUpNext(app)).map(({ kind, interview }) => [kind, interview.company]);
const time = (day: string, more: Partial<InterviewTime> = {}): InterviewTime => ({
  day,
  at: "10:00",
  minutes: null,
  how: "",
  ...more,
});

test("finds the week's interview with who it is with and where to join", async () => {
  const [first, ...others] = await interviewsUpNext(app);
  expect(others).toEqual([]);
  expect(first).toMatchObject({
    kind: "coming",
    interview: { company: "Fennick Health", withWhom: "Dara Finch", link: "https://meet.example/fennick" },
  });
});

test("asks how it went, then about a thank-you, and then no more", async () => {
  await addInterview(app, "penrose", time("2026-12-08"));
  expect(await next()).toEqual([
    ["how", "Penrose Ferries"],
    ["coming", "Fennick Health"],
  ]);
  const id = (await interviewsUpNext(app))[0]!.interview.id;
  await sayHowItWent(app, id, "well");
  expect((await next())[0]).toEqual(["thank", "Penrose Ferries"]);
  await noteThanks(app, id, "sent");
  expect(await next()).toEqual([["coming", "Fennick Health"]]);
});

test("one that moved hasn't happened yet, so it asks again after the new day", async () => {
  await addInterview(app, "penrose", time("2026-12-08", { withWhom: "Ada" }));
  const id = (await preparation(app.db, "penrose"))!.interviews[0]!.id;
  await sayHowItWent(app, id, "unsure");
  await changeInterview(app, id, time("2026-12-11"));
  expect(await next()).toContainEqual(["coming", "Penrose Ferries"]);
  // What the change didn't say stays as it was.
  expect((await preparation(app.db, "penrose"))!.interviews[0]).toMatchObject({ withWhom: "Ada", thanked: null });
  app.now = () => new Date("2026-12-12T15:00:00Z");
  expect(await next()).toContainEqual(["how", "Penrose Ferries"]);
});

test("keeps a link only when it is a web address, and always as https", async () => {
  await expect(addInterview(app, "penrose", time("2026-12-10", { link: "javascript:alert(1)" }))).rejects.toThrow(
    "Use a web address that starts with https://.",
  );
  await expect(addInterview(app, "penrose", time("2026-12-10", { place: "a".repeat(301) }))).rejects.toThrow(
    "Keep the place to 300 letters.",
  );
  await addInterview(app, "penrose", time("2026-12-10", { link: "meet.example/ropes", place: " Pier 4 " }));
  expect((await preparation(app.db, "penrose"))!.interviews[0]).toMatchObject({
    link: "https://meet.example/ropes",
    place: "Pier 4",
  });
  const bad = { id: "x", job_id: "penrose", day: "2026-12-10", how: "", created_at: "now", link: "http://a.example" };
  await expect(app.db.batch([insert("interviews", bad)])).rejects.toThrow();
});
