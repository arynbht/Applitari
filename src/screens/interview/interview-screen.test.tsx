// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show as showIn } from "@test/screen";
import { addInterview, preparation } from "@/data/interviews";
import { addSentYourself } from "@/data/sheet";
import { fillSample, fillSent } from "@/sample/fill";
import { InterviewScreen } from "./interview-screen";

beforeAll(dialogsOpen);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillSent(native.db);
});
afterEach(cleanup);

const show = (jobId: string) => showIn(native, <InterviewScreen jobId={jobId} />);
const press = (name: string | RegExp) => screen.findByRole("button", { name });
const title = async () => (await screen.findByRole("heading", { level: 1 })).textContent.trim();
const dialog = () => within(screen.getByRole("dialog"));
const rows = async () =>
  within(await screen.findByRole("list", { name: "What they may ask" })).getAllByRole("listitem");

test("says when it is, how many answers are ready, and what stands behind each", async () => {
  show("fennick");
  await waitFor(async () => expect(await title()).toBe("Fennick Health is on Monday. Two of five answers are ready."));
  expect(screen.getByText(/^December 14 at 10 am, 45 minutes by video\. Web engineer\./)).toBeTruthy();
  const all = (await rows()).map((row) => row.textContent);
  expect(all[0]).toMatch(/ProvenSaid yesterday$/);
  expect(all[2]).toMatch(/Say it out loud.*Proven$/);
  expect(all[3]).toMatch(/Where does 60% come from\?.*Your word$/);
  expect(all[4]).toMatch(/Plan what to say.*Say no plainly.*Not yet$/);
});

test("saying one aloud makes it ready, and nothing is recorded", async () => {
  const user = show("fennick");
  await user.click(await press(/^Say it out loud Tell us about a service/));
  expect(dialog().getByRole("timer").textContent).toBe("0:00");
  expect(dialog().getByText(/nothing is recorded/)).toBeTruthy();
  expect(dialog().getByText(/free tide and weather page/)).toBeTruthy();
  await user.click(dialog().getByRole("button", { name: "I said it" }));
  await waitFor(async () => expect(await title()).toContain("Three of five answers are ready."));
  expect((await rows())[2]!.textContent).toContain("Said today");
});

test("a plan for a gap is kept, still says Not yet, and can then be said aloud", async () => {
  const user = show("fennick");
  await user.click(await press(/^Plan what to say Have you worked/));
  await user.type(dialog().getByLabelText("What you will say"), "Not yet. I would start with their guide.");
  await user.click(dialog().getByRole("button", { name: "Keep it" }));
  await waitFor(async () => expect((await rows())[4]!.textContent).toContain("I would start with their guide."));
  expect((await rows())[4]!.textContent).toContain("Not yet");
  expect(await press(/^Say it out loud Have you worked/)).toBeTruthy();
});

test("without Claude the questions are plain, and still there when it fails", async () => {
  native.answers = [new Error("Claude didn’t answer."), new Error("Claude didn’t answer.")];
  const user = show("penrose");
  const plain = "What have you done that shows “Python services”?";
  expect((await rows())[1]!.textContent).toContain(plain);
  await user.click(await press("Have Claude word these"));
  expect((await screen.findByRole("alert")).textContent).toBe("Claude didn’t answer.");
  expect((await rows())[1]!.textContent).toContain(plain);
});

test("says so when what Claude wrote failed the check", async () => {
  const wrong = {
    ask: "penrose-1",
    question: "Why?",
    fact: "tides",
    start: "You had 900 users.",
    then: "",
    missing: "",
  };
  native.answers = [{ questions: [wrong], toAsk: [] }];
  const user = show("penrose");
  await user.click(await press("Have Claude word these"));
  expect(await screen.findByText(/so the plain questions stay/)).toBeTruthy();
  expect(document.body.textContent).not.toContain("900");
});

test("my own questions to ask them can be added and removed", async () => {
  const user = show("fennick");
  await user.click(await press("Add your own"));
  await user.type(screen.getByLabelText("Your question"), "Who is on call?");
  await user.click(await press("Add it"));
  await user.click(await press("Remove: Who is on call?"));
  await waitFor(() => expect(screen.queryByText("Who is on call?")).toBeNull());
});

test("what they really asked can be written down only once it is over, and feeds the next one", async () => {
  show("fennick");
  await rows();
  expect(screen.queryByRole("button", { name: "Write down what they really asked" })).toBeNull();
  cleanup();
  const user = show("brae");
  await user.click(await press("Write down what they really asked"));
  await user.type(dialog().getByLabelText("Their questions"), "Why boats?\nWhat broke last?");
  await user.click(dialog().getByRole("button", { name: "Keep them" }));
  await waitFor(async () => expect((await preparation(native.db, "fennick"))!.asked).toHaveLength(4));
  cleanup();
  show("fennick");
  const before = await screen.findByRole("region", { name: "Asked before" });
  expect(before.textContent).toContain("Brae Water, December 3What broke last?");
});

test("the time can be changed, and an interview that was called off goes", async () => {
  const user = show("fennick");
  await user.click(await press("Change December 14 at 10 am"));
  await user.clear(dialog().getByLabelText("Day of the interview"));
  await user.type(dialog().getByLabelText("Day of the interview"), "2026-12-10");
  await user.click(dialog().getByRole("button", { name: "Keep it" }));
  await waitFor(async () => expect(await title()).toContain("Fennick Health is tomorrow."));
  await user.click(await press("Change December 10 at 10 am"));
  await user.click(dialog().getByRole("button", { name: "It was called off" }));
  await waitFor(async () => expect(await title()).toContain("Getting ready for Fennick Health."));
});

test("one I sent myself without its posting asks for that first", async () => {
  const typed = { company: "Vexley Tools", title: "Engineer", place: "", pay: "", url: "", posting: "" };
  const id = await addSentYourself(native, { ...typed, sentOn: "2026-12-01" });
  await addInterview(native, id, { day: "2026-12-11", at: null, minutes: null, how: "" });
  const user = show(id);
  await waitFor(async () => expect(await title()).toBe("Vexley Tools is on Friday."));
  await user.click(await press("Add their posting"));
  await user.type(await dialog().findByLabelText("Paste the posting"), "We need Python.");
  await user.click(dialog().getByRole("button", { name: "Keep it" }));
  expect(await press("Read their posting")).toBeTruthy();
});

test("a job that never went out has nothing to get ready for", async () => {
  show("tidewell");
  await waitFor(async () => expect(await title()).toBe("There is no application out for that job."));
});
