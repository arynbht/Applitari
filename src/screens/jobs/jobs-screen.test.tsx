// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve } from "@/data/applications";
import { addBoard, followedBoards } from "@/data/boards";
import { insert, update } from "@/data/db";
import { listJobs } from "@/data/jobs";
import { writeFor } from "@/domain/country";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { JobsScreen } from "./jobs-screen";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector("button")?.focus();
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

type User = ReturnType<typeof userEvent.setup>;

const headline = () => screen.getByRole("heading", { level: 1 }).textContent.trim();
const jobRows = async () => within(await screen.findByRole("list", { name: "Open jobs" })).getAllByRole("listitem");
const rowOf = async (company: string) => (await jobRows()).find((row) => row.textContent.includes(company))!;
const close = (id: string) => native.db.batch([update("jobs", { closed_at: "now" }, { id })]);
const unread = (more: Record<string, string>) =>
  native.db.batch([
    insert("jobs", { id: "new", company: "Quillon", title: "Engineer", posting: "Run it.", found_at: "z", ...more }),
  ]);

const posting = "You write Go every day.\nYou run what you write.";
const reading = {
  asks: [
    { text: "Go", quote: "You write Go every day.", skill: "Go", must: true, factId: null },
    { text: "Running services", quote: "You run what you write.", skill: "", must: true, factId: null },
  ],
};

describe("the list of open jobs", () => {
  test("says how many are open and how many are ready for me", async () => {
    show();
    expect(await jobRows()).toHaveLength(11);
    expect(headline()).toBe("Eleven open jobs. All are ready for you.");
  });

  test("shows the first forty of a long list, then all of them", async () => {
    await native.db.batch(
      Array.from({ length: 60 }, (_, i) =>
        insert("jobs", { id: `many-${i}`, company: "Quillon", title: "Engineer", posting: "Run it.", found_at: "z" }),
      ),
    );
    const user = show();
    expect(await jobRows()).toHaveLength(40);
    await user.click(screen.getByRole("button", { name: "Show all 71 jobs" }));
    expect(await jobRows()).toHaveLength(71);
  });

  test("keeps a closed job with my yes on it, and doesn't count it as open", async () => {
    await approve(native, "tidewell");
    await close("tidewell");
    show();
    expect(await jobRows()).toHaveLength(11);
    expect(headline()).toBe("Ten open jobs. All are ready for you.");
  });

  test("leaves out closed jobs, and doesn't call a skipped one ready", async () => {
    await close("tidewell");
    await native.db.batch([update("jobs", { skipped_at: "now" }, { id: "palmetto" })]);
    show();
    expect(await jobRows()).toHaveLength(10);
    expect(headline()).toBe("Ten open jobs. Nine are ready for you.");
    expect(within(await rowOf("Palmetto Transit")).getByText("Skipped")).toBeTruthy();
  });

  test("shows each job's company, title, place, pay, standing and state, and links to it", async () => {
    show();
    const row = await rowOf("Palmetto Transit");
    const link = within(row).getByRole("link");
    expect(link.getAttribute("href")).toBe("#/jobs/palmetto");
    expect(link.textContent).toContain("Full-stack developer");
    expect(link.textContent).toContain("Remote in the US. $120k to $145k");
    expect(link.textContent).toContain("Three proven, one on your word, one not yet.");
    expect(link.textContent).toContain("Ready for you");
    expect(within(row).getByTitle("3 proven, 1 on your word, 1 not yet").children).toHaveLength(5);
  });

  test("says what to do when there are none", async () => {
    await native.db.batch([{ sql: "update jobs set closed_at = 'now'" }]);
    show();
    expect(await screen.findByText(/Paste a posting you found/)).toBeTruthy();
    expect(headline()).toBe("No open jobs yet.");
    expect(screen.getByRole("button", { name: "Paste a posting" })).toBeTruthy();
  });
});

describe("a window on the jobs page", () => {
  test.each([
    ["Paste a posting", "Company"],
    [/^Add a search/, "Name"],
  ])("%s starts in its first field", async (opener, field) => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: opener }));
    const box = within(screen.getByRole("dialog")).getByRole("textbox", { name: field });
    expect(document.activeElement).toBe(box);
  });
});

describe("the official job sites", () => {
  afterEach(() => void writeFor("US"));
  const names = async () =>
    within(await screen.findByRole("region", { name: "Official job sites" }))
      .getAllByRole("link")
      .map((link) => link.textContent);

  test("are those of my country, open in the browser, and the others are one press away", async () => {
    const user = show();
    expect(await names()).toEqual(["State job banks", "USA.gov"]);
    await user.click(screen.getByRole("link", { name: "State job banks" }));
    expect(native.opened).toEqual(["https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx"]);
    await user.click(screen.getByRole("button", { name: "Show other countries" }));
    expect(await names()).toHaveLength(8);
  });

  test("are all of them where none is known", async () => {
    writeFor("JP");
    show();
    expect(await names()).toHaveLength(8);
  });

  test("for Ireland are its own and Europe's", async () => {
    writeFor("IE");
    show();
    expect(await names()).toEqual(["JobsIreland", "EURES"]);
  });
});

describe("pasting a posting", () => {
  async function paste(user: User) {
    await user.click(await screen.findByRole("button", { name: "Paste a posting" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: "Company" }), "Larkspur");
    await user.type(dialog.getByRole("textbox", { name: "Job title" }), "Backend engineer");
    await user.type(dialog.getByRole("textbox", { name: "Link" }), "larkspur.example/jobs/1");
    await user.type(dialog.getByRole("textbox", { name: "Place" }), "Remote in Canada");
    await user.type(dialog.getByRole("textbox", { name: "The posting" }), posting);
    await user.click(dialog.getByRole("button", { name: "Save and read it" }));
  }

  test("saves it and reads what it asks for", async () => {
    native.answers.push(reading);
    const user = show();
    await paste(user);
    await waitFor(async () => expect((await rowOf("Larkspur")).textContent).toContain("two not yet."));
    expect(screen.queryByRole("dialog")).toBeNull();
    const [saved] = await listJobs(native.db);
    expect(saved).toMatchObject({ place: "Remote in Canada", remote: 1 });
    expect(saved).toMatchObject({ company: "Larkspur", url: "https://larkspur.example/jobs/1" });
  });

  test("shows it even when the search I have open doesn't fit it", async () => {
    await native.db.batch([update("searches", { places: '["Bath"]', remote: 0 }, { id: "first" })]);
    const user = show();
    await screen.findByRole("list", { name: "Open jobs" }).catch(() => null);
    const tabs = screen.getAllByRole("tab");
    await user.click(tabs[1]!);
    expect(tabs[1]!.getAttribute("aria-selected")).toBe("true");
    native.answers.push(reading);
    await paste(user);
    expect((await rowOf("Larkspur")).textContent).toContain("Backend engineer");
  });

  test("keeps the job when reading fails, and reads it again when asked", async () => {
    native.answers.push(new Error("Claude didn’t answer. Try again."));
    const user = show();
    await paste(user);
    const again = await screen.findByRole("button", { name: "Read it again: Larkspur" });
    const row = await rowOf("Larkspur");
    expect((await within(row).findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
    native.answers.push(reading);
    await user.click(again);
    await waitFor(async () => expect((await rowOf("Larkspur")).textContent).toContain("two not yet."));
    expect(screen.queryByRole("button", { name: /Read it again/ })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("says why it can't be saved, and keeps what I typed", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Paste a posting" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: "Company" }), "Larkspur");
    await user.click(dialog.getByRole("button", { name: "Save and read it" }));
    expect((await dialog.findByRole("alert")).textContent).toBe("Say what the job is called.");
    expect(dialog.getByRole<HTMLInputElement>("textbox", { name: "Company" }).value).toBe("Larkspur");
    expect(native.asked).toHaveLength(0);
  });

  test("still has what I typed after I close it by mistake", async () => {
    const user = show();
    const company = () =>
      within(screen.getByRole("dialog")).getByRole<HTMLInputElement>("textbox", { name: "Company" });
    await user.click(await screen.findByRole("button", { name: "Paste a posting" }));
    await user.type(company(), "Larkspur");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Paste a posting" }));
    expect(company().value).toBe("Larkspur");
  });

  test("offers to read one nobody has tried to read, and doesn't say again", async () => {
    await unread({});
    show();
    expect(await screen.findByRole("button", { name: "Read it: Quillon" })).toBeTruthy();
  });

  test("offers to read a job a company listed that nobody has read", async () => {
    await unread({ source_id: "7" });
    show();
    expect(await screen.findByRole("button", { name: "Read it: Quillon" })).toBeTruthy();
    expect((await rowOf("Quillon")).textContent).toContain("Not read yet");
  });
});

describe("companies I follow", () => {
  const companies = async () => within(await screen.findByRole("region", { name: "Companies you follow" }));
  const follow = () => addBoard(native, { kind: "lever", token: "quillon", company: "Quillon" });

  test("follows the company a careers link leads to", async () => {
    const user = show();
    const part = await companies();
    const box = part.getByRole<HTMLInputElement>("textbox", { name: "Careers link" });
    await user.type(box, "jobs.lever.co/quillon-labs");
    await user.click(part.getByRole("button", { name: "Follow" }));
    expect(await part.findByText("Quillon Labs")).toBeTruthy();
    expect(part.getByText("Not checked yet.")).toBeTruthy();
    expect(box.value).toBe("");
  });

  test("says which links work when it can't follow one", async () => {
    const user = show();
    const part = await companies();
    await user.type(part.getByRole("textbox", { name: "Careers link" }), "quillon.example");
    await user.click(part.getByRole("button", { name: "Follow" }));
    expect((await part.findByRole("alert")).textContent).toMatch(/^Paste a careers link from/);
  });

  test("checks now, and says what was found and when", async () => {
    await follow();
    native.readBoard = async () =>
      JSON.stringify([{ id: "1", text: "Engineer", hostedUrl: "https://jobs.lever.co/quillon/1" }]);
    const user = show();
    const part = await companies();
    await user.click(await part.findByRole("button", { name: "Check now: Quillon" }));
    expect(await part.findByText("One new job.")).toBeTruthy();
    expect(await part.findByText(/^Last checked Dec 9/)).toBeTruthy();
    const found = within(await screen.findByRole("list", { name: "New jobs" }));
    expect(found.getByRole("listitem").textContent).toContain("Not read yet");
    expect(headline()).toBe("One new job.");
  });

  test("shows what went wrong with a check, once", async () => {
    await follow();
    native.readBoard = async () => {
      throw new Error("The job board didn’t answer.");
    };
    const user = show();
    const part = await companies();
    await user.click(await part.findByRole("button", { name: "Check now: Quillon" }));
    expect((await part.findByRole("alert")).textContent).toBe("The job board didn’t answer.");
    expect(part.getAllByText("The job board didn’t answer.")).toHaveLength(1);
  });

  test("reads every new job of one, and says how far it is", async () => {
    const board = await follow();
    await unread({ board_id: board.id, source_id: "1" });
    await unread({ id: "newer", board_id: board.id, source_id: "2" });
    native.askClaude = async () => ({ asks: [] });
    const user = show();
    const part = await companies();
    await user.click(await part.findByRole("button", { name: "Read all two: Quillon" }));
    expect(await part.findByText("0 of 2 read. 2 couldn’t be read.")).toBeTruthy();
  });

  test("stops following one and keeps its jobs", async () => {
    const board = await follow();
    await unread({ board_id: board.id, source_id: "1" });
    const user = show();
    const part = await companies();
    await user.click(await part.findByRole("button", { name: "Stop following Quillon" }));
    await waitFor(() => expect(part.queryByRole("button", { name: "Stop following Quillon" })).toBeNull());
    expect(await rowOf("Quillon")).toBeTruthy();
  });

  test("keeps the place of one I stop following, so a second press doesn't reach the next, and takes it back", async () => {
    for (const company of ["Quillon", "Osprey", "Zephyr"])
      await addBoard(native, { kind: "lever", token: company.toLowerCase(), company });
    const user = show();
    const part = await companies();
    await part.findByRole("button", { name: "Stop following Quillon" });
    const names = () => part.getAllByRole("listitem").map((row) => row.textContent);
    const before = names();
    const at = before.findIndex((row) => row.startsWith("Quillon"));
    await user.click(part.getByRole("button", { name: "Stop following Quillon" }));
    const line = await part.findByText("You stopped following Quillon.");
    await waitFor(() => expect(document.activeElement).toBe(line));
    expect(names().map((row, i) => (i === at ? "" : row))).toEqual(before.map((row, i) => (i === at ? "" : row)));
    expect(names()[at]).toContain("You stopped following Quillon.");
    expect((await followedBoards(native.db)).map((b) => b.company)).not.toContain("Quillon");

    await user.click(part.getByRole("button", { name: "Follow it again: Quillon" }));
    expect(await part.findByRole("button", { name: "Stop following Quillon" })).toBeTruthy();
    expect(names()).toEqual(before);
    expect((await followedBoards(native.db)).map((b) => b.company)).toContain("Quillon");
  });
});

describe("one job", () => {
  test("has a headline and a way back", async () => {
    show("tidewell");
    await waitFor(() => expect(headline()).toBe("Backend engineer at Tidewell Energy."));
    expect(screen.getByRole("link", { name: "Back to all jobs" }).getAttribute("href")).toBe("#/jobs");
  });

  test("says so when it isn't there", async () => {
    show("gone");
    await waitFor(() => expect(headline()).toBe("That job isn’t here."));
    expect(screen.getByRole("link", { name: "Back to all jobs" })).toBeTruthy();
  });
});
