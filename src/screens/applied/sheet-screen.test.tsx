// @vitest-environment happy-dom
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show as showIn } from "@test/screen";
import { sentJobs } from "@/data/sent";
import { fillSample, fillSent } from "@/sample/fill";
import { SheetScreen } from "./sheet-screen";

beforeAll(dialogsOpen);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillSent(native.db);
});
afterEach(cleanup);

const show = () => showIn(native, <SheetScreen />);
const press = (name: string | RegExp) => screen.findByRole("button", { name });
const one = async (id: string) => (await sentJobs(native.db, native.now())).find((job) => job.jobId === id)!;
const names = async () => (await screen.findAllByRole("rowheader")).map((head) => head.querySelector("b")!.textContent);
const wideAs = (width: number) =>
  (window as unknown as { happyDOM: { setViewport: (size: { width: number }) => void } }).happyDOM.setViewport({
    width,
  });
const dialog = () => within(screen.getByRole("dialog"));

describe("changing a cell where it is", () => {
  test("Enter keeps it and goes back to the cell", async () => {
    const user = show();
    await user.click(await press(/what’s next for Larkspur/));
    const box = screen.getByRole<HTMLInputElement>("textbox", { name: "What’s next" });
    expect([box.value, document.activeElement]).toEqual(["Let it go on Dec 14", box]);
    await user.clear(box);
    await user.type(box, "Ask Dana{Enter}");
    const cell = await press(/^Ask Dana.*what’s next for Larkspur/);
    await waitFor(() => expect(document.activeElement).toBe(cell));
    expect((await one("larkspur")).nextWritten).toBe("Ask Dana");
  });

  test("Escape puts it back", async () => {
    const user = show();
    await user.click(await press(/what’s next for Larkspur/));
    await user.keyboard("Nonsense{Escape}");
    const cell = await press(/^Let it go on Dec 14/);
    await waitFor(() => expect(document.activeElement).toBe(cell));
    expect((await one("larkspur")).nextWritten).toBe("");
  });

  test("Tab keeps it and moves on to the next cell", async () => {
    const user = show();
    const cell = await press(/what’s next for Larkspur/);
    act(() => cell.focus());
    await user.keyboard("{Enter}");
    await user.clear(screen.getByRole("textbox", { name: "What’s next" }));
    await user.keyboard("Ask Dana");
    await user.tab();
    await waitFor(async () => expect((await one("larkspur")).nextWritten).toBe("Ask Dana"));
    expect(document.activeElement).toBe(await press(/pay and place for Larkspur/));
  });

  test("opening and leaving a cell changes nothing", async () => {
    const user = show();
    await user.click(await press(/what’s next for Larkspur/));
    await user.keyboard("{Enter}");
    await press(/^Let it go on Dec 14/);
    expect((await one("larkspur")).nextWritten).toBe("");
  });

  test("what can't be kept stays open and says why", async () => {
    const user = show();
    await user.click(await press(/login for Penrose/));
    const box = screen.getByRole("textbox", { name: "Sign-in page" });
    await user.type(box, "javascript:alert(1){Enter}");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(box.getAttribute("aria-invalid")).toBe("true");
    await user.clear(box);
    await user.type(box, "jobs.penrose.example");
    await user.tab();
    await user.keyboard("ines{Enter}");
    await press(/^jobs\.penrose\.example/);
    expect(await one("penrose")).toMatchObject({ signInUrl: "https://jobs.penrose.example", signInAs: "ines" });
  });

  test("a status is chosen from the ones there are", async () => {
    const user = show();
    await user.click(await press(/status for Osier/));
    const list = screen.getByRole("combobox", { name: "Status" });
    expect(
      within(list)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No answer", "Heard back", "Interview", "Offer", "No"]);
    await user.selectOptions(list, "Offer");
    await user.keyboard("{Enter}");
    await press(/^Offer.*status for Osier/);
    expect((await one("osier")).state).toBe("offer");
  });
});

test("there is no box for a password anywhere", async () => {
  const user = show();
  await user.click(await press(/login for Fennick/));
  const boxes = screen.getAllByRole("textbox").map((box) => box.getAttribute("aria-label"));
  expect(boxes).toEqual(["Sign-in page", "Email or username"]);
  expect(document.querySelector("input[type=password]")).toBeNull();
});

test("opens the sign-in and copies the name used there", async () => {
  const user = show();
  await user.click(await press("Open the sign-in for Fennick Health"));
  expect(native.opened).toEqual(["https://jobs.fennick.example"]);
  await user.click(await press("Copy ines.calder@example.com for Fennick Health"));
  expect(await navigator.clipboard.readText()).toBe("ines.calder@example.com");
});

test("sorts by a column, and says which way", async () => {
  const user = show();
  expect((await names())[0]).toBe("Penrose Ferries");
  await user.click(await press("Company and role"));
  expect((await names())[0]).toBe("Brae Water");
  const head = screen.getByRole("columnheader", { name: /Company and role/ });
  expect(head.getAttribute("aria-sort")).toBe("ascending");
  expect(head.textContent).toContain("A to Z");
  await user.click(await press("Company and role"));
  expect((await names())[0]).toBe("Quill and Harbor");
});

test("shows only one status", async () => {
  const user = show();
  await user.click(await press("No answer 3"));
  expect(await names()).toEqual(["Merrowdale Schools", "Osier Library Trust", "Larkspur Maps"]);
  await user.click(await press("Offer 0"));
  expect(screen.getByText("None right now.")).toBeTruthy();
});

test("columns can be hidden and shown, and that is remembered", async () => {
  const user = show();
  await user.click(await press("Show notes"));
  expect(await screen.findByRole("columnheader", { name: "Notes" })).toBeTruthy();
  await user.click(await press("Columns, 11 of 13"));
  await user.click(dialog().getByRole("checkbox", { name: "Login" }));
  await waitFor(() => expect(screen.queryByRole("columnheader", { name: /^Login/ })).toBeNull());
  cleanup();
  show();
  expect(await press("Columns, 10 of 13")).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Notes" })).toBeTruthy();
  expect(await press("Show login")).toBeTruthy();
});

test("downloads a file with every row and column, whatever is shown", async () => {
  const user = show();
  await user.click(await press("Offer 0"));
  await user.click(await press("Download as a spreadsheet"));
  expect(await screen.findByText("Saved as applications-2026-12-09.csv.")).toBeTruthy();
  const [file] = native.saved;
  expect([...file!.bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const text = new TextDecoder().decode(file!.bytes);
  expect(text).toContain('"Answers you gave"');
  expect(text).toContain('"Fennick Health"');
});

test("adds one I sent myself", async () => {
  const user = show();
  await user.click(await press("Add one you sent yourself"));
  await user.type(dialog().getByLabelText("Company"), "Vexley Tools");
  await user.type(dialog().getByLabelText("Role"), "Engineer");
  await user.click(dialog().getByRole("button", { name: "Add it" }));
  await waitFor(async () => expect(await names()).toContain("Vexley Tools"));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Nine applications sent\./);
});

describe("a posting", () => {
  test("opens on their site while it is up", async () => {
    const user = show();
    await user.click(await press("Open: Fennick Health posting"));
    await waitFor(() => expect(native.opened).toHaveLength(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("shows the copy when theirs doesn't open, and only I say it was taken down", async () => {
    native.look = async () => ({ opens: false, title: "" });
    const user = show();
    await user.click(await press("Open: Fennick Health posting"));
    expect(await dialog().findByText(/Fennick Health is hiring/)).toBeTruthy();
    expect(native.opened).toEqual([]);
    expect((await one("fennick")).closed).toBe(0);
    await user.click(dialog().getByRole("button", { name: "They took it down" }));
    await waitFor(async () => expect((await one("fennick")).closed).toBe(1));
  });

  test("that was taken down is a saved copy", async () => {
    const user = show();
    await user.click(await press("Saved copy: Osier Library Trust posting"));
    expect(await dialog().findByText(/Osier Library Trust is hiring/)).toBeTruthy();
  });
});

test("on a phone each one opens to everything about it, and can be changed there", async () => {
  const wide = window.innerWidth;
  wideAs(412);
  try {
    const user = show();
    expect(screen.queryByRole("table")).toBeNull();
    const item = await press(/^Fennick Health/);
    expect(item.getAttribute("aria-expanded")).toBe("false");
    await user.click(item);
    await user.click(await press(/contact for Fennick/));
    await user.clear(screen.getByRole("textbox", { name: "Contact" }));
    await user.keyboard("Dana{Enter}");
    await press(/^Dana.*contact for Fennick/);
    expect((await one("fennick")).contact).toBe("Dana");
  } finally {
    wideAs(wide);
  }
});
