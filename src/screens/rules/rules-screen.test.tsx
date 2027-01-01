// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { ownRules, saveRule } from "@/data/own-rules";
import { jobById } from "@/data/jobs";
import { removeSearch, saveSearch } from "@/data/searches";
import { fillSample, fillSent } from "@/sample/fill";
import { JobPage } from "@/screens/jobs/job-page";
import { RulesScreen } from "./rules-screen";

beforeAll(dialogsOpen);
afterEach(cleanup);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillSent(native.db);
});

const headline = async (said: string) =>
  waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent.trim()).toBe(said));
const SAID = "When a job is at Tidewell Energy, skip it, because: Too far.";

test("puts a rule together from lists, says how many jobs it fits, and runs it", async () => {
  const user = show(native, <RulesScreen />);
  await headline("No rules of your own yet.");
  await user.click(screen.getByRole("button", { name: "Add a rule" }));
  const dialog = within(screen.getByRole("dialog", { name: "Add a rule" }));
  await user.selectOptions(dialog.getByLabelText("When"), "A job is at a company I choose");
  await user.click(dialog.getByRole("button", { name: "Add the rule" }));
  expect((await dialog.findByRole("alert")).textContent).toBe("Say which company.");
  await user.type(dialog.getByLabelText("The company"), "Tidewell Energy");
  await user.type(dialog.getByLabelText("Why"), "Too far");
  expect(await dialog.findByText("Right now that is one job.")).toBeTruthy();
  await user.click(dialog.getByRole("button", { name: "Add the rule" }));

  expect(await screen.findByText(SAID)).toBeTruthy();
  await headline("One rule of your own.");
  await user.click(screen.getByRole("button", { name: "Run them now" }));
  expect(await screen.findByText("One thing done.")).toBeTruthy();
  expect((await jobById(native.db, "tidewell"))!.skipped).toBe(1);

  const acts = within(await screen.findByRole("list", { name: `What it did lately: ${SAID}` }));
  expect(acts.getByRole("listitem").textContent).toContain("Skipped Tidewell Energy.");
  await user.click(acts.getByRole("button", { name: "Bring it back: Tidewell Energy" }));
  await waitFor(() => expect(acts.getByRole("listitem").textContent).toContain("Taken back."));
  expect((await jobById(native.db, "tidewell"))!.skipped).toBe(0);
});

test("never offers to approve, fill in or send", async () => {
  const user = show(native, <RulesScreen />);
  await user.click(await screen.findByRole("button", { name: "Add a rule" }));
  const offered = within(screen.getByLabelText("Do")).getAllByRole("option");
  expect(offered.map((option) => option.textContent)).toEqual([
    "Read it",
    "Make the résumé",
    "Draft the answers",
    "Put it first on Today",
    "Skip it",
  ]);
  await user.selectOptions(screen.getByLabelText("When"), "An application had no answer for some days");
  expect(within(screen.getByLabelText("Do")).getAllByRole("option")).toHaveLength(1);
  expect(screen.getByLabelText<HTMLSelectElement>("How many days").value).toBe("10");
});

test("can be turned off, changed and removed", async () => {
  const draft = { when: "names_word", about: "nights", days: null, deed: "skip", reason: "No nights" } as const;
  await saveRule(native, draft, null);
  const user = show(native, <RulesScreen />);
  await user.click(await screen.findByRole("button", { name: /^Turn off/ }));
  await headline("One rule of your own, none turned on.");
  expect(screen.queryByRole("button", { name: "Run them now" })).toBeNull();
  await user.click(screen.getByRole("button", { name: /^Change/ }));
  const word = screen.getByLabelText<HTMLInputElement>("The word");
  expect(word.value).toBe("nights");
  await user.clear(word);
  await user.type(word, "weekends");
  await user.click(screen.getByRole("button", { name: "Save the rule" }));
  expect(await screen.findByText(/names “weekends”/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /^Remove/ }));
  await headline("No rules of your own yet.");
  expect(await ownRules(native.db)).toEqual([]);
});

test("says so when its search is gone", async () => {
  const id = await saveSearch(native, { id: null, name: "x", titles: [], places: [], remote: true, minPay: null });
  await saveRule(native, { when: "new_in_search", about: id, days: null, deed: "read", reason: "" }, null);
  await removeSearch(native, id);
  show(native, <RulesScreen />);
  expect(await screen.findByText(/Its search is gone, so it does nothing/)).toBeTruthy();
});

test("a job it skipped says why", async () => {
  await saveRule(
    native,
    { when: "at_company", about: "Tidewell Energy", days: null, deed: "skip", reason: "Too far." },
    null,
  );
  const user = show(
    native,
    <>
      <RulesScreen />
      <JobPage id="tidewell" />
    </>,
  );
  await user.click(await screen.findByRole("button", { name: "Run them now" }));
  expect(await screen.findByText(/Your rule skipped it: Too far\./)).toBeTruthy();
});
