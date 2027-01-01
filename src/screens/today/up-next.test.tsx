// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { addInterview } from "@/data/interviews";
import { saveRule } from "@/data/own-rules";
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
