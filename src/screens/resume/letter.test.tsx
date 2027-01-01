// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { approve, markSent } from "@/data/applications";
import { letterFor, letterToSend, writeLetter } from "@/data/letters";
import { fillSample } from "@/sample/fill";
import { fillLetters } from "@/sample/letters";
import { ResumeScreen } from "./resume-screen";

beforeAll(dialogsOpen);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillLetters(native.db);
});
afterEach(cleanup);

const good = { paragraphs: [{ text: "I cut a timetable’s load time by 60%.", facts: ["timetable"] }] };
const open = (jobId = "tidewell") => show(native, <ResumeScreen jobId={jobId} />);
const button = (name: string) => screen.findByRole<HTMLButtonElement>("button", { name });
const part = (name = "Your cover letter") => screen.findByRole("region", { name });
const letter = (jobId = "tidewell") => letterFor(native.db, jobId);
const box = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "The letter" });

test("has a letter drafted beside the résumé, with the facts it leans on", async () => {
  native.answers = [good];
  const user = open();
  await user.click(await button("Draft it from my facts"));
  await button("Change the letter");
  const shown = (await part()).textContent;
  expect(shown).toContain("I’m applying for the Backend engineer job at Tidewell Energy. I cut a timetable’s");
  expect(shown).toContain("It leans on these facts of yours:Cut the time a sailing timetable");
});

test("says why nothing was drafted, and lets me write it", async () => {
  native.answers = [new Error("Claude Code isn’t here.")];
  const user = open();
  await user.click(await button("Draft it from my facts"));
  expect((await screen.findByRole("alert")).textContent).toBe("Claude Code isn’t here.");
  await user.click(await button("Write it myself"));
  await user.type(await box(), "Hello, I am Ines.");
  await user.click(await button("Save the letter"));
  await button("Change the letter");
  expect(await letterToSend(native.db, "tidewell")).toBe("Hello, I am Ines.");
});

test("keeps what I type while a draft is being written, and drops the draft", async () => {
  let answer = (_: unknown) => {};
  native.askClaude = () => new Promise((done) => (answer = done));
  const user = open();
  await user.click(await button("Draft it from my facts"));
  await user.click(await button("Write it myself"));
  await user.type(await box(), "My own words.");
  await waitFor(async () => expect(await native.db.all("select 1 from claude_runs")).toHaveLength(1));
  answer(good);
  expect((await screen.findByRole("alert")).textContent).toContain("so your words stay");
  expect((await box()).value).toBe("My own words.");
  expect(await letter()).toBeNull();
});

test("still has what I typed and didn’t save after a look at another job", async () => {
  const user = open();
  await user.click(await button("Write it myself"));
  await user.type(await box(), "Half a letter");
  cleanup();
  open("osprey");
  await screen.findByRole("heading", { level: 1 });
  cleanup();
  open();
  expect((await box()).value).toBe("Half a letter");
});

test("asks before a new draft replaces words I wrote, and a blank page leaves them until I save", async () => {
  await writeLetter(native, "tidewell", "My own words.");
  native.answers = [good];
  const user = open();
  await user.click(await button("Start the letter again"));
  const asked = within(screen.getByRole("dialog"));
  expect(asked.getByText(/You wrote this one, and a new draft replaces your words/)).toBeTruthy();
  await user.click(asked.getByRole("button", { name: "Write on a blank page" }));
  expect((await box()).value).toBe("");
  await user.click(await button("Keep it as it was"));
  expect((await letter())?.text).toBe("My own words.");

  await user.click(await button("Start the letter again"));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Draft a new one" }));
  await waitFor(async () => expect((await letter())?.drafted).toBe(1));
});

test("goes without one and keeps its words, until I send it along after all", async () => {
  const user = open("palmetto");
  await user.click(await button("Go without one"));
  await button("Send it along");
  expect((await part()).textContent).toContain("You go without one. Its words are kept here.");
  expect(await letterToSend(native.db, "palmetto")).toBeNull();
  await user.click(await button("Send it along"));
  await button("Go without one");
  expect(await letterToSend(native.db, "palmetto")).toContain("stock app");
});

test("saves the letter as a PDF and for Word, named for me and the employer", async () => {
  const user = open("palmetto");
  await user.click(await button("Download the letter as a PDF"));
  await screen.findByText(/^Saved as .*pdf\.$/);
  await user.click(await button("Download the letter for Word"));
  await screen.findByText(/^Saved as .*docx\.$/);
  expect(native.saved.map(({ name, bytes }) => [name, new TextDecoder().decode(bytes.slice(0, 2))])).toEqual([
    ["Ines Calder, Palmetto Transit, cover letter.pdf", "%P"],
    ["Ines Calder, Palmetto Transit, cover letter.docx", "PK"],
  ]);
});

test("saves the résumé for Word", async () => {
  const user = open();
  await user.click(await button("Download for Word"));
  await screen.findByText("Saved as Ines Calder, Tidewell Energy.docx.");
  expect(new TextDecoder().decode(native.saved[0]!.bytes.slice(0, 2))).toBe("PK");
});

test("after my yes the letter can only be read", async () => {
  await approve(native, "palmetto");
  open("palmetto");
  expect(await screen.findByText("You approved this letter with the résumé.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Change the letter" })).toBeNull();
});

test("says when an application went out without one", async () => {
  await approve(native, "tidewell");
  await markSent(native, "tidewell");
  open();
  expect(await screen.findByText("This application went out without one.")).toBeTruthy();
});
