// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { followedBoards, stopFollowing } from "@/data/boards";
import { update } from "@/data/db";
import { everySearch, savedSearches } from "@/data/searches";
import { fillSample, fillSent, SAMPLE_NOW } from "@/sample/fill";
import { fillSearches } from "@/sample/searches";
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
  native = await fakeNative({ now: () => new Date(SAMPLE_NOW) });
  await fillSample(native.db);
  await fillSent(native.db);
  await fillSearches(native.db);
  window.location.hash = "";
});
afterEach(cleanup);

function InApp({ id }: { id: string | null }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <JobsScreen id={id} />
    </AppContext>
  );
}

const show = (id: string | null = null) => {
  render(<InApp id={id} />);
  return userEvent.setup();
};
const headline = () => screen.getByRole("heading", { level: 1 }).textContent.trim();
const newJobs = async () => within(await screen.findByRole("list", { name: "New jobs" }));
const doubtful = async () => within(await screen.findByRole("list", { name: /don’t add up/ }));
const part = async (name: RegExp) => within(await screen.findByRole("region", { name }));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const tab = (name: RegExp) => screen.findByRole("tab", { name });

describe("what is new", () => {
  test("is said first, with how many ask for nothing I'm missing", async () => {
    show();
    await newJobs();
    expect(headline()).toBe("Seven new jobs since yesterday. Two ask for nothing you’re missing.");
    expect(
      screen.getByText(
        "Those are Tansley Clinics and Pellam Instruments. Two others don’t add up, and each one says why.",
      ),
    ).toBeTruthy();
  });

  test("shows each ask as proven, my word or not yet, in that order", async () => {
    show();
    await newJobs();
    const asks = within(screen.getByRole("list", { name: "What Kestrel Grid asks for" })).getAllByRole("listitem");
    expect(asks.map((ask) => ask.textContent)).toEqual([
      "Python or TypeScript. Proven",
      "Make slow queries fast. Your word",
      "APIs on a major cloud. Your word",
      "Keep two systems in step. Your word",
      "Terraform. Not yet",
    ]);
  });

  test("names Himalayas where a job came from, and its link goes to the job's page there", async () => {
    const user = show();
    await user.click((await newJobs()).getByRole("link", { name: "On Himalayas" }));
    expect(native.opened).toEqual(["https://jobs.example/kestrel"]);
  });

  test("is split by search, by mouse or by arrow key", async () => {
    const user = show();
    await user.click(await tab(/^Near Portland, 2 new/));
    expect((await newJobs()).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Pellam Instruments",
      "Alder and Finch",
    ]);
    expect(headline()).toBe("Two new jobs since yesterday. One asks for nothing you’re missing.");
    await user.keyboard("{ArrowLeft}");
    expect((await tab(/^Backend and data, 4 new/)).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(await tab(/^Backend and data/));
    expect(headline()).toBe("Four new jobs since yesterday.");
  });

  test("makes a résumé from here, and brings my saved answers", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Make the résumé for Tansley Clinics" }));
    await waitFor(() => expect(window.location.hash).toBe("#/resume/tansley"));
    expect(await native.db.all("select state from applications where job_id = 'tansley'")).toEqual([
      { state: "ready" },
    ]);
  });

  test("skips one, and brings it back", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Skip Tansley Clinics" }));
    expect(await screen.findByText("You skipped Tansley Clinics.")).toBeTruthy();
    await waitFor(() => expect(headline()).toMatch(/^Six new jobs/));
    await user.click(button("Bring it back"));
    await waitFor(() => expect(headline()).toMatch(/^Seven new jobs/));
  });

  test("says when nobody has read one yet, and never calls it a fit", async () => {
    await native.db.batch([
      { sql: "delete from asks where job_id = 'tansley'" },
      update("jobs", { read_at: null }, { id: "tansley" }),
    ]);
    const asked = (quote: string) => ({ text: quote, quote, skill: "", must: true, factId: null });
    native.answers.push({ asks: [asked("Pages a screen reader can use"), asked("Automated tests")] });
    const user = show();
    expect(await screen.findByText("Not read yet, so what it asks for isn’t known.")).toBeTruthy();
    expect(headline()).toBe("Seven new jobs since yesterday. One asks for nothing you’re missing.");
    expect(screen.getByText(/One hasn’t been read yet/)).toBeTruthy();
    await user.click(button("Read it: Tansley Clinics"));
    expect(await screen.findByRole("list", { name: "What Tansley Clinics asks for" })).toBeTruthy();
  });

  test("keeps the other open jobs one press away", async () => {
    const user = show();
    await newJobs();
    expect(screen.queryByRole("list", { name: "Open jobs" })).toBeNull();
    await user.click(button("Show them"));
    const open = within(screen.getByRole("list", { name: "Open jobs" }));
    expect(open.getByRole("link", { name: /Tidewell Energy/ })).toBeTruthy();
    expect(open.queryByRole("link", { name: /Tansley/ })).toBeNull();
  });

  test("says so when a look brought nothing, and shows what is still open", async () => {
    await native.db.batch([{ sql: "delete from looked_at where outcome = 'new'" }]);
    show();
    expect(await screen.findByRole("list", { name: "Open jobs" })).toBeTruthy();
    expect(headline()).toBe("No new jobs since yesterday.");
  });
});

describe("jobs that don't add up", () => {
  test("say why, and never call anyone a name", async () => {
    show();
    const rows = (await doubtful()).getAllByRole("list").map((list) =>
      within(list)
        .getAllByRole("listitem")
        .map((why) => why.textContent),
    );
    expect(rows).toEqual([
      ["Asks you to pay $85 for a background check", "Wants to move to a private chat"],
      ["First posted 74 days ago", "Put up again on October 27 and November 24"],
    ]);
    expect(document.body.textContent).not.toMatch(/scam|fraud|fake/i);
  });

  test("can be hidden with their company, for good", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Hide Ferrowby Staffing" }));
    expect(await screen.findByText(/^Ferrowby Staffing won’t be shown again/)).toBeTruthy();
    expect((await everySearch(native.db)).neverShow).toEqual(['"Ferrowby Staffing"']);
    await waitFor(() => expect(headline()).toMatch(/^Six new jobs/));
  });

  test("offer Skip, not hiding, when only the dates are odd", async () => {
    show();
    const row = await doubtful();
    expect(row.getByRole("button", { name: "Skip Cawdor Systems" })).toBeTruthy();
    expect(row.queryByRole("button", { name: "Hide Cawdor Systems" })).toBeNull();
    expect(row.getByRole("link", { name: "Read it: Cawdor Systems" }).getAttribute("href")).toBe("#/jobs/cawdor");
  });

  test("show the posting's own words on their page, with its dates called what they are", async () => {
    const user = show("ferrowby");
    const why = await part(/doesn’t add up/);
    expect(why.getByText("You will need to pay $85 for a background check before your first day.")).toBeTruthy();
    const field = screen.getByRole("heading", { level: 1 }).parentElement!.textContent;
    expect(field).toContain("Updated December 8.");
    expect(field).not.toMatch(/posted/i);
    await user.click(button("Open it on Himalayas"));
    expect(native.opened).toEqual(["https://jobs.example/ferrowby"]);
  });
});

describe("where it looked and what it left out", () => {
  test("names only what was looked at, and the counts add up", async () => {
    show();
    const looked = await part(/^Where it looked/);
    expect(looked.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Companies you follow11 companies, their own pages29",
      "HimalayasA public list of remote jobs. Asked for web, backend, frontend and three more titles17",
    ]);
    const left = await part(/^What it left out/);
    expect(left.getByText("It found 46 jobs and shows you seven.")).toBeTruthy();
    expect(left.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Didn’t fit any of your searches24",
      "Were the same job in a second place9",
      "You had already seen or skipped6",
    ]);
  });

  test("doesn't count a company I stopped following today under those I follow", async () => {
    const boards = await followedBoards(native.db);
    await stopFollowing(native, boards[0]!.id);
    show();
    expect(
      (await part(/^Where it looked/)).getByText("10 companies, their own pages, and one you no longer follow"),
    ).toBeTruthy();
    cleanup();
    for (const { id } of boards) await stopFollowing(native, id);
    show();
    expect(
      (await part(/^Where it looked/)).getByText("None now. It looked at eleven you no longer follow"),
    ).toBeTruthy();
  });

  test("lists all 39 with where each was", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "See the 39" }));
    expect(dialog().getAllByRole("listitem")).toHaveLength(39);
    await user.click(dialog().getByRole("link", { name: "Buyer at Fennimore Books" }));
    expect(native.opened).toHaveLength(1);
    expect(dialog().getAllByRole("link", { name: /Tidewell Energy/ })[0]).toBeTruthy();
  });

  test("shows what a list said when it wouldn't answer", async () => {
    const problem = "Himalayas has had enough questions for now, so Applitari stopped asking.";
    await native.db.batch([update("looks", { problem }, { source: "himalayas" })]);
    show();
    expect((await part(/^Where it looked/)).getByText(problem)).toBeTruthy();
  });

  test("before any look, says where it will look, and looks when I ask", async () => {
    await native.db.batch([{ sql: "delete from looks" }, { sql: "delete from boards" }]);
    native.answers.push(new Error("Not today."));
    const user = show();
    const looks = await part(/^Where it looks$/);
    expect(screen.queryByRole("region", { name: "What it left out" })).toBeNull();
    await user.click(looks.getByRole("button", { name: "Look now" }));
    const looked = await part(/^Where it looked/);
    expect(looked.getAllByRole("listitem")).toHaveLength(1);
  });
});

describe("my searches", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>, name: string, words: string) => {
    const box = dialog().getByRole("textbox", { name });
    await user.clear(box);
    await user.type(box, words);
  };

  test("can be added, and the new one is open at once", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: /^Add a search/ }));
    await fill(user, "Name", "Boats");
    await fill(user, "Job titles", "embedded\n\n firmware ");
    await user.selectOptions(dialog().getByRole("combobox", { name: "Where" }), "both");
    await fill(user, "Places", "Portsmouth");
    await fill(user, "Least pay a year", "$90,000");
    await user.click(dialog().getByRole("button", { name: "Add it" }));
    expect((await tab(/^Boats, 1 new/)).getAttribute("aria-selected")).toBe("true");
    expect((await savedSearches(native.db)).at(-1)).toMatchObject({
      name: "Boats",
      titles: ["embedded", "firmware"],
      places: ["Portsmouth"],
      remote: true,
      minPay: 90000,
    });
    expect((await part(/^Your searches/)).getByText("Remote or Portsmouth, from $90k")).toBeTruthy();
  });

  test("can be changed and removed, but not the last one", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Change Near Portland" }));
    await user.selectOptions(dialog().getByRole("combobox", { name: "Where" }), "anywhere");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(async () => expect((await savedSearches(native.db))[2]).toMatchObject({ places: [], remote: false }));
    for (const name of ["Near Portland", "Backend and data"]) {
      await user.click(await screen.findByRole("button", { name: `Change ${name}` }));
      await user.click(dialog().getByRole("button", { name: "Remove this search" }));
      await waitFor(() => expect(screen.queryByRole("button", { name: `Change ${name}` })).toBeNull());
    }
    await user.click(button("Change Web and accessibility"));
    expect(dialog().queryByRole("button", { name: "Remove this search" })).toBeNull();
  });

  test.each([
    ["Least pay a year", "lots", "Write the least pay as a yearly amount, such as $120,000."],
    ["Name", " ", "Give the search a name, such as “Backend jobs near home”."],
    ["Places", " ", "Write at least one place, or choose another answer under Where."],
  ])("say what is wrong with %s, and change nothing", async (box, words, sentence) => {
    const before = await savedSearches(native.db);
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Change Near Portland" }));
    await fill(user, box, words);
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(sentence);
    expect(await savedSearches(native.db)).toEqual(before);
  });

  test("lead to pasting one job instead", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: /^Add a search/ }));
    await user.click(dialog().getByRole("button", { name: "Paste one job instead" }));
    expect(screen.getByRole("dialog", { name: "Paste a posting" })).toBeTruthy();
  });

  test("share the companies never to show and my country", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Companies and country" }));
    await user.type(await dialog().findByRole("textbox", { name: "Companies never to show" }), "Kestrel Grid");
    await user.selectOptions(dialog().getByRole("combobox", { name: "The country you work from" }), "Canada");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await waitFor(async () =>
      expect(await everySearch(native.db)).toEqual({ neverShow: ["Kestrel Grid"], country: "CA" }),
    );
    await waitFor(() => expect(headline()).toMatch(/^Six new jobs/));
  });
});
