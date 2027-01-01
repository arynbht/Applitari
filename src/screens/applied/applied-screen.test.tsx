// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show as showIn } from "@test/screen";
import { approve, markFilled, markSent } from "@/data/applications";
import { letterToSend } from "@/data/letters";
import { sentJobs } from "@/data/sent";
import { addSentYourself } from "@/data/sheet";
import { fillSample, fillSent } from "@/sample/fill";
import { fillLetters } from "@/sample/letters";
import { AppliedScreen } from "./applied-screen";

beforeAll(dialogsOpen);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
});
afterEach(cleanup);

const show = () => showIn(native, <AppliedScreen />);

async function send(jobId: string, daysAgo = 0) {
  const then = () => new Date(native.now().getTime() - daysAgo * 86_400_000);
  await approve(native, jobId);
  await markSent({ ...native, now: then }, jobId);
}

const rows = async () => within(await screen.findByRole("list", { name: "Sent" })).getAllByRole("listitem");
const rowOf = async (company: string) => (await rows()).find((row) => row.textContent.includes(company))!;
const state = async () => (await sentJobs(native.db, native.now()))[0];
const title = async () => (await screen.findByRole("heading", { level: 1 })).textContent.trim();
const press = (name: string | RegExp) => screen.findByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const good = { answer: "I’m still keen. I cut a timetable’s load time by 60%.", facts: ["timetable"] };

test("says so when nothing has gone out", async () => {
  show();
  await waitFor(async () => expect(await title()).toBe("Nothing has been sent yet."));
});

test("shows a row for each, the quiet one first, and offers a follow-up only on that", async () => {
  await send("tidewell", 12);
  await send("palmetto", 1);
  show();
  const [tidewell, palmetto] = await rows();
  expect(palmetto!.textContent).toContain("Palmetto Transit");
  expect(palmetto!.textContent).toContain("1 day");
  expect(palmetto!.textContent).toContain("No answer yet. That’s normal until December 18.");
  expect(within(palmetto!).queryByRole("button", { name: /Write a follow-up/ })).toBeNull();
  expect(tidewell!.textContent).toContain("No answer in twelve days.");
  expect(within(tidewell!).getByRole("button", { name: "Write a follow-up: Tidewell Energy" })).toBeTruthy();
});

test.each([
  ["They want to talk", "interview", "They want to talk. When is it?"],
  ["They wrote back, nothing decided", "heard", "They wrote back on December 9."],
  ["They made an offer", "offer", "They made an offer on December 9."],
  ["They said no", "rejected", "They said no on December 9."],
])("writes down an answer: %s", async (choice, reply, said) => {
  await send("tidewell", 12);
  const user = show();
  await user.click(await press("They answered: Tidewell Energy"));
  await user.click(dialog().getByRole("radio", { name: choice }));
  await user.click(dialog().getByRole("button", { name: "Write it down" }));
  await waitFor(async () => expect((await rows())[0]!.textContent).toContain(said));
  expect((await state())?.state).toBe(reply);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: /Write a follow-up/ })).toBeNull();
});

test("writes down when they want to talk, and leads to getting ready", async () => {
  await send("tidewell", 12);
  const user = show();
  await user.click(await press("They answered: Tidewell Energy"));
  await user.type(dialog().getByLabelText("Day of the interview"), "2026-12-16");
  await user.type(dialog().getByLabelText("Time"), "13:30");
  await user.type(dialog().getByLabelText("Minutes"), "45");
  await user.selectOptions(dialog().getByLabelText("How"), "Video");
  await user.click(dialog().getByRole("button", { name: "Write it down" }));
  const prepare = await screen.findByRole("link", { name: "Prepare: Tidewell Energy" });
  expect(prepare.getAttribute("href")).toBe("#/interview/tidewell");
  expect((await rows())[0]!.textContent).toContain("Interview on Wednesday, December 16 at 1:30 pm");
});

test("drafts a follow-up to copy, and keeps it when the window is closed", async () => {
  await send("tidewell", 12);
  native.answers = [good];
  const user = show();
  const draft = await press("Write a follow-up: Tidewell Energy");
  await user.click(draft);
  const box = await dialog().findByRole<HTMLTextAreaElement>("textbox", { name: "Your follow-up" });
  expect(box.value).toBe(good.answer);
  expect(dialog().getByText(/Cut the time a sailing timetable takes to load/)).toBeTruthy();
  await user.click(dialog().getByRole("button", { name: "Copy it" }));
  expect(await dialog().findByText("Copied.")).toBeTruthy();
  expect(await navigator.clipboard.readText()).toBe(good.answer);
  await user.click(dialog().getByRole("button", { name: "Close" }));
  await user.click(draft);
  expect(dialog().getByRole<HTMLTextAreaElement>("textbox", { name: "Your follow-up" }).value).toBe(good.answer);
  expect(native.asked).toHaveLength(1);
  expect(native.opened).toEqual([]);
});

test("says why a follow-up couldn't be drafted, and I can still say I wrote my own", async () => {
  await send("tidewell", 12);
  native.answers = [new Error("Claude didn’t answer. Try again.")];
  const user = show();
  await user.click(await press("Write a follow-up: Tidewell Energy"));
  expect((await dialog().findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
  expect(dialog().getByRole("button", { name: "I followed up: Tidewell Energy" })).toBeTruthy();
});

test("stops calling it quiet once I say I followed up, and then I can let it go", async () => {
  await send("tidewell", 12);
  native.answers = [good];
  const user = show();
  await user.click(await press("Write a follow-up: Tidewell Energy"));
  await user.click(await dialog().findByRole("button", { name: "I followed up: Tidewell Energy" }));
  await waitFor(async () => expect((await rows())[0]!.textContent).toContain("You followed up on December 9."));
  expect(screen.queryByRole("button", { name: /follow-up|followed up/ })).toBeNull();
  await user.click(await press("Let it go: Tidewell Energy"));
  await waitFor(async () => expect((await rows())[0]!.textContent).toContain("You let it go on December 9."));
  await user.click(await press("Keep waiting: Tidewell Energy"));
  expect(await press("Let it go: Tidewell Energy")).toBeTruthy();
});

test("says how many replied once five were sent, as counts", async () => {
  for (const id of ["tidewell", "ashgrove", "corbin", "palmetto", "linden"]) await send(id);
  const user = show();
  await user.click(await press("They answered: Tidewell Energy"));
  await user.click(dialog().getByRole("radio", { name: "They said no" }));
  await user.click(dialog().getByRole("button", { name: "Write it down" }));
  expect(await screen.findByText(/^One of five sent got a reply\./)).toBeTruthy();
  expect(screen.getByText(/three or more asks proven/).textContent).not.toContain("%");
});

test("a filled form asks whether I sent it, and only my answer moves it", async () => {
  await approve(native, "tidewell");
  await markFilled(native, "tidewell");
  const user = show();
  const form = within(await screen.findByRole("list", { name: "Not sent yet" }));
  expect(form.getByText(/Did you send it\?/)).toBeTruthy();
  expect(await sentJobs(native.db, native.now())).toEqual([]);
  await user.click(form.getByRole("button", { name: "I sent it: Tidewell Energy" }));
  expect((await rowOf("Tidewell Energy")).textContent).toContain("Today");
  expect((await state())?.state).toBe("sent");
});

test("the sample's headline, filters and numbers agree", async () => {
  await fillSent(native.db);
  const user = show();
  await waitFor(async () => expect(await title()).toBe("Four of eight haven’t answered. Two want to talk."));
  const shown = within(screen.getByRole("group", { name: "Show" })).getAllByRole("button");
  expect(shown.map((b) => b.textContent)).toEqual([
    "Everything 9",
    "Waiting 4",
    "Interviews 2",
    "Offers 0",
    "Said no 2",
    "Not sent yet 1",
  ]);
  await user.click(shown[2]!);
  expect(await rows()).toHaveLength(2);
  await user.click(shown[3]!);
  expect(screen.queryByRole("list", { name: "Sent" })).toBeNull();
  expect(screen.getByText("None right now.")).toBeTruthy();
});

test("choosing one shows what they have from me and what they asked for", async () => {
  await fillSent(native.db);
  const user = show();
  await user.click(await press(/^Fennick Health/));
  const theirs = within(await screen.findByRole("region", { name: "What Fennick Health has from you" }));
  expect(theirs.getByRole("link", { name: "See it" }).getAttribute("href")).toBe("#/resume/fennick");
  await user.click(await theirs.findByRole("button", { name: "See them" }));
  expect(dialog().getByText(/\$140,000/)).toBeTruthy();
  const asked = screen.getByRole("region", { name: "What they asked for" });
  await waitFor(() => expect(asked.textContent).toContain("FHIR health recordsNot yet"));
});

test("one I sent myself says its résumé isn't kept here", async () => {
  const typed = { company: "Vexley Tools", title: "Engineer", place: "", pay: "", url: "", posting: "" };
  await addSentYourself(native, { ...typed, sentOn: "2026-12-08" });
  show();
  const theirs = await screen.findByRole("region", { name: "What Vexley Tools has from you" });
  expect(theirs.textContent).toContain("aren’t kept here");
  expect(within(theirs).queryByRole("link")).toBeNull();
});

test("shows the cover letter as it was sent, and says so when there was none", async () => {
  await fillLetters(native.db);
  const sent = await letterToSend(native.db, "palmetto");
  await send("palmetto");
  const user = show();
  await user.click(await press("Read the letter"));
  await waitFor(() => expect(dialog().getByText(/^Hello,/).textContent).toBe(sent));
  cleanup();

  await native.db.batch([{ sql: "delete from jobs where id = 'palmetto'" }]);
  await send("tidewell");
  show();
  expect(await screen.findByText("No cover letter")).toBeTruthy();
});
