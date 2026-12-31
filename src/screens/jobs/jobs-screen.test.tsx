// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { addBoard, savedRules } from "@/data/boards";
import { insert, update } from "@/data/db";
import { listJobs } from "@/data/jobs";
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

describe("pasting a posting", () => {
  async function paste(user: User) {
    await user.click(await screen.findByRole("button", { name: "Paste a posting" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: "Company" }), "Larkspur");
    await user.type(dialog.getByRole("textbox", { name: "Job title" }), "Backend engineer");
    await user.type(dialog.getByRole("textbox", { name: "Link" }), "larkspur.example/jobs/1");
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
    expect(saved).toMatchObject({ company: "Larkspur", url: "https://larkspur.example/jobs/1" });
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
    await waitFor(async () => expect((await rowOf("Quillon")).textContent).toContain("Not read yet"));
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

  test("stops following one and keeps its jobs", async () => {
    const board = await follow();
    await unread({ board_id: board.id, source_id: "1" });
    const user = show();
    const part = await companies();
    await user.click(await part.findByRole("button", { name: "Stop following Quillon" }));
    await waitFor(() => expect(part.queryByRole("button", { name: /Quillon/ })).toBeNull());
    expect(await rowOf("Quillon")).toBeTruthy();
  });
});

describe("what I'll consider", () => {
  const form = async () => within(await screen.findByRole("form", { name: "What you’ll consider" }));

  test("keeps my rules", async () => {
    const user = show();
    const rules = await form();
    await user.type(rules.getByRole("textbox", { name: "Job titles" }), "engineer\n\n developer ");
    await user.type(rules.getByRole("textbox", { name: "Places" }), "Portland, Maine");
    await user.selectOptions(rules.getByRole("combobox", { name: "Remote jobs" }), "no");
    await user.type(rules.getByRole("textbox", { name: "Least pay a year" }), "120,000");
    await user.type(rules.getByRole("textbox", { name: "Companies to avoid" }), "Acme, Inc.");
    await user.click(rules.getByRole("button", { name: "Save" }));
    expect(await rules.findByText("Saved.")).toBeTruthy();
    expect(await savedRules(native.db)).toEqual({
      titles: ["engineer", "developer"],
      places: ["Portland, Maine"],
      remote: false,
      minPay: 120000,
      avoid: ["Acme, Inc."],
    });

    cleanup();
    show();
    const again = await form();
    expect(again.getByRole<HTMLTextAreaElement>("textbox", { name: "Job titles" }).value).toBe("engineer\ndeveloper");
    expect(again.getByRole<HTMLInputElement>("textbox", { name: "Least pay a year" }).value).toBe("120,000");
    expect(again.getByRole<HTMLSelectElement>("combobox", { name: "Remote jobs" }).value).toBe("no");
  });

  test("refuses pay that isn't a yearly amount, and changes nothing", async () => {
    const user = show();
    const rules = await form();
    await user.type(rules.getByRole("textbox", { name: "Least pay a year" }), "lots");
    await user.click(rules.getByRole("button", { name: "Save" }));
    expect((await rules.findByRole("alert")).textContent).toBe(
      "Write the least pay as a yearly amount, such as 120,000.",
    );
    expect((await savedRules(native.db)).minPay).toBeNull();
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
