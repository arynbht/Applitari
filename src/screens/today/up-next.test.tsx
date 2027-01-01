// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { insert } from "@/data/db";
import { addInterview } from "@/data/interviews";
import { saveRule } from "@/data/own-rules";
import { finishStart } from "@/data/start";
import { fillSample, fillSent } from "@/sample/fill";
import { runOwnRules } from "@/work/own-rules";
import { TodayScreen } from "./today-screen";

beforeAll(dialogsOpen);
afterEach(cleanup);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillSent(native.db);
});

const lines = async () => within(await screen.findByRole("list", { name: "Coming up" }));

test("shows the week's interview above the jobs, with one press to prepare", async () => {
  const user = show(native, <TodayScreen />);
  const up = await lines();
  expect(up.getByRole("listitem").textContent).toContain("Fennick Health on Monday at 10 am");
  expect(up.getByRole("listitem").textContent).toContain("With Dara Finch, 45 minutes by video");
  expect(up.getByRole("link", { name: "Prepare for Fennick Health" }).getAttribute("href")).toBe("#/interview/fennick");
  await user.click(up.getByRole("button", { name: "Join Fennick Health" }));
  expect(native.opened).toEqual(["https://meet.example/fennick"]);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/asks for/);
});

test("asks how it went, then opens a thank-you in my own mail program", async () => {
  await addInterview(native, "fennick", { day: "2026-12-08", at: "10:00", minutes: 30, how: "phone" });
  await native.db.batch([{ sql: "delete from interviews where job_id = 'fennick' and day = '2026-12-14'" }]);
  const user = show(native, <TodayScreen />);
  const up = await lines();
  expect(up.getByText("How did it go with Fennick Health?")).toBeTruthy();
  await user.click(up.getByRole("button", { name: "Well" }));
  await user.click(await screen.findByRole("button", { name: "Write a thank-you" }));

  const letter = within(await screen.findByRole("dialog", { name: "Thank Fennick Health" }));
  expect((await letter.findByLabelText<HTMLInputElement>("To")).value).toBe("hiring@fennick.example");
  await user.click(letter.getByRole("button", { name: "Open it in your mail program" }));
  await waitFor(() => expect(native.opened).toHaveLength(1));
  expect(native.opened[0]).toMatch(/^mailto:hiring@fennick\.example\?subject=Thank%20you/);
  expect(decodeURIComponent(native.opened[0]!)).toContain("Ines Calder");

  await user.click(letter.getByRole("button", { name: "I sent it" }));
  await waitFor(() => expect(screen.queryByRole("list", { name: "Coming up" })).toBeNull());
});

test("keeps the others behind one button, and a follow-up my rule asked for among them", async () => {
  await saveRule(native, { when: "no_answer", about: "", days: 10, deed: "follow_up", reason: "" }, null);
  await runOwnRules(native);
  const user = show(native, <TodayScreen />);
  expect((await lines()).getAllByRole("listitem")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: /^\w+ more$/ }));
  const all = (await lines()).getAllByRole("listitem");
  expect(all.length).toBeGreaterThan(1);
  await user.click(within(all[1]!).getByRole("button", { name: /^Don’t remind me of/ }));
  await waitFor(async () => expect((await lines()).getAllByRole("listitem")).toHaveLength(all.length - 1));
});

test("shows what is coming up while something in the first start is still left to do", async () => {
  native = await fakeNative();
  await finishStart(native.db);
  await native.db.batch([
    insert("jobs", { id: "out", company: "Outwell", title: "Baker", posting: "", found_at: "2026-12-01T00:00:00Z" }),
    insert("applications", { job_id: "out", state: "sent", sent_at: "2026-12-01T00:00:00Z", outside: 1 }),
  ]);
  await addInterview(native, "out", { day: "2026-12-09", at: "16:00", minutes: 30, how: "phone" });
  show(native, <TodayScreen />);
  expect((await lines()).getByRole("listitem").textContent).toContain("Outwell");
  expect(screen.getByText("Still to set up")).toBeTruthy();
});

describe("a thank-you drafted for me", () => {
  const draft = { answer: "Thank you for your time. I built the stock app.", facts: ["stock"] };
  const IN_A_LETTER = `Hello Dara Finch,\n\n${draft.answer}\n\nInes Calder`;
  const DRAFT_IT = "Have Claude draft it from a fact of yours";

  async function open() {
    await addInterview(native, "fennick", {
      day: "2026-12-08",
      at: "10:00",
      minutes: 30,
      how: "phone",
      withWhom: "Dara Finch",
    });
    await native.db.batch([{ sql: "delete from interviews where job_id = 'fennick' and day = '2026-12-14'" }]);
    const user = show(native, <TodayScreen />);
    await user.click((await lines()).getByRole("button", { name: "Well" }));
    await user.click(await screen.findByRole("button", { name: "Write a thank-you" }));
    const box = await screen.findByLabelText<HTMLTextAreaElement>("Your thank-you");
    const press = (name: string) => user.click(screen.getByRole("button", { name }));
    return { user, box, press };
  }

  test("takes the place of the words it started with, without asking", async () => {
    native.answers = [draft];
    const { box, press } = await open();
    await press(DRAFT_IT);
    await waitFor(() => expect(box.value).toBe(IN_A_LETTER));
  });

  test("asks before it replaces words I wrote", async () => {
    native.answers = [draft];
    const { user, box, press } = await open();
    await user.clear(box);
    await user.type(box, "My own words.");
    await press(DRAFT_IT);
    expect(screen.getByText("You wrote this one, and a new draft replaces your words.")).toBeTruthy();
    await press("Keep these words");
    expect(box.value).toBe("My own words.");
    expect(native.asked).toEqual([]);

    await press(DRAFT_IT);
    await press("Draft a new one");
    await waitFor(() => expect(box.value).toBe(IN_A_LETTER));
    expect(screen.queryByText("You wrote this one, and a new draft replaces your words.")).toBeNull();
  });

  test("is dropped when I started typing meanwhile", async () => {
    let answer = (_: unknown) => {};
    native.askClaude = () => new Promise((done) => (answer = done));
    const { user, box, press } = await open();
    await press(DRAFT_IT);
    await user.clear(box);
    await user.type(box, "My own words.");
    await waitFor(async () => expect(await native.db.all("select 1 from claude_runs")).not.toEqual([]));
    answer(draft);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "You started writing while it was being drafted, so your words stay.",
    );
    expect(box.value).toBe("My own words.");
  });
});
