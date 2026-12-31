// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve, markSent } from "@/data/applications";
import { sentJobs } from "@/data/sent";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { JobsScreen } from "./jobs-screen";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
});
afterEach(cleanup);

function InApp() {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <JobsScreen id={null} />
    </AppContext>
  );
}

const show = () => {
  const user = userEvent.setup();
  render(<InApp />);
  return user;
};

async function send(jobId: string, daysAgo = 0) {
  const then = () => new Date(native.now().getTime() - daysAgo * 86_400_000);
  await approve(native, jobId);
  await markSent({ ...native, now: then }, jobId);
}

const part = async () => within(await screen.findByRole("region", { name: "Sent" }));
const rows = async () => within(await (await part()).findByRole("list")).getAllByRole("listitem");
const state = async () => (await sentJobs(native.db, native.now()))[0];
const good = { answer: "I’m still keen. I cut a timetable’s load time by 60%.", facts: ["timetable"] };

test("says so when nothing has gone out", async () => {
  show();
  expect(await (await part()).findByText(/Nothing has been sent yet/)).toBeTruthy();
});

test("shows a row for each, and offers a follow-up only on quiet ones", async () => {
  await send("tidewell", 12);
  await send("palmetto", 1);
  show();
  const [palmetto, tidewell] = await rows();
  expect(palmetto!.textContent).toContain("Palmetto Transit");
  expect(palmetto!.textContent).toContain("Sent one day ago.");
  expect(within(palmetto!).queryByRole("button", { name: /Draft a follow-up/ })).toBeNull();
  expect(tidewell!.textContent).toContain("Sent twelve days ago.");
  expect(within(tidewell!).getByRole("button", { name: "Draft a follow-up: Tidewell Energy" })).toBeTruthy();
});

test.each([
  ["Got an interview", "interview", "Interview."],
  ["Got an offer", "offer", "Offer."],
  ["Turned down", "rejected", "Turned down."],
])("records a reply with one click on %s", async (button, reply, said) => {
  await send("tidewell", 12);
  const user = show();
  await user.click(await (await part()).findByRole("button", { name: `${button}: Tidewell Energy` }));
  await waitFor(async () => expect((await rows())[0]!.textContent).toContain(said));
  expect((await state())?.state).toBe(reply);
  expect((await part()).queryByRole("button", { name: /Draft a follow-up/ })).toBeNull();
});

test("drafts a follow-up to copy, and keeps it when the window is closed", async () => {
  await send("tidewell", 12);
  native.answers = [good];
  const user = show();
  const draft = await (await part()).findByRole("button", { name: "Draft a follow-up: Tidewell Energy" });
  await user.click(draft);
  const dialog = () => within(screen.getByRole("dialog"));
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

test("says why a follow-up couldn't be drafted", async () => {
  await send("tidewell", 12);
  native.answers = [new Error("Claude didn’t answer. Try again.")];
  const user = show();
  await user.click(await (await part()).findByRole("button", { name: "Draft a follow-up: Tidewell Energy" }));
  const dialog = within(screen.getByRole("dialog"));
  expect((await dialog.findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
});

test("stops calling it quiet once I say I followed up", async () => {
  await send("tidewell", 12);
  const user = show();
  await user.click(await (await part()).findByRole("button", { name: "I followed up: Tidewell Energy" }));
  await waitFor(async () => expect((await rows())[0]!.textContent).toContain("You followed up."));
  expect((await part()).queryByRole("button", { name: /follow-up|followed up/ })).toBeNull();
});

test("says how many replied once five were sent, as counts", async () => {
  for (const id of ["tidewell", "ashgrove", "corbin", "palmetto", "linden"]) await send(id);
  const user = show();
  const sent = await part();
  await user.click(await sent.findByRole("button", { name: "Got an interview: Tidewell Energy" }));
  expect(await sent.findByText(/^One of five sent got a reply\./)).toBeTruthy();
  expect(sent.getByText(/three or more asks proven/).textContent).not.toContain("%");
});
