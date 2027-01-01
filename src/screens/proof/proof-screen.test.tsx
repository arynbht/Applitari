// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { useCallback, useState, type ReactNode } from "react";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { ProofScreen } from "./proof-screen";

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
});
afterEach(cleanup);

function InApp({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return <AppContext value={{ native, version, changed }}>{children}</AppContext>;
}

const show = (importer?: ReactNode) => {
  render(
    <InApp>
      <ProofScreen importer={importer} />
    </InApp>,
  );
  return userEvent.setup();
};

const headline = () => screen.getByRole("heading", { level: 1 }).textContent.trim();
const bar = async (words: RegExp) => (await screen.findByText(words)).closest("li")!;
const dialog = () => within(screen.getByRole("dialog"));

describe("with what I have done", () => {
  beforeEach(() => fillSample(native.db));

  test("says how many facts I have and how many are proven", async () => {
    show();
    await bar(/stock app/);
    expect(headline()).toBe("You have ten facts. Four are proven.");
  });

  test("puts my role and dates under each place", async () => {
    show();
    expect(await screen.findByRole("heading", { name: "Halden Ferries" })).toBeTruthy();
    expect(screen.getByText("Software engineer. Jun 2023 to now")).toBeTruthy();
  });

  test("links a proven fact to its proof, and opens it in my browser", async () => {
    const user = show();
    const proven = within(await bar(/stock app/));
    expect(proven.getByText("Proven")).toBeTruthy();
    expect(proven.queryByRole("button", { name: "Add proof" })).toBeNull();
    await user.click(proven.getByRole("link", { name: "The shop’s own write-up" }));
    expect(native.opened).toEqual(["https://tallis-rowe.example/stock-app"]);
  });

  test("takes a place out with its facts, after asking once", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Change Halden Ferries" }));
    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    expect(dialog().getByText(/leaves your proof with its three facts/)).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Keep it" }));
    expect(dialog().getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Halden Ferries");
    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Halden Ferries" })).toBeNull());
    expect(headline()).toMatch(/^You have seven facts/);
  });

  test("asks for proof under a fact on my word, and takes it", async () => {
    const user = show();
    const word = within(await bar(/Moved ticket sales/));
    expect(word.getByText("Your word")).toBeTruthy();
    await user.click(word.getByRole("button", { name: "Add proof" }));
    await user.click(dialog().getByRole("radio", { name: "Someone who was there" }));
    await user.type(dialog().getByRole("textbox", { name: /Who/ }), "Sam, who ran the piers");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect(await word.findByText("Proven")).toBeTruthy();
    expect(word.getByText("Sam, who ran the piers")).toBeTruthy();
  });

  test("asks where an unexplained number comes from", async () => {
    const user = show();
    const word = within(await bar(/sailing timetable/));
    await user.click(word.getByRole("button", { name: "Where does 60% come from?" }));
    expect(dialog().getByRole("textbox", { name: "How you know" })).toBeTruthy();
  });

  test("lets me change a fact's words and skills", async () => {
    const user = show();
    await user.click(within(await bar(/stock app/)).getByRole("button", { name: "Change" }));
    const words = dialog().getByRole("textbox", { name: "What you did" });
    const skills = dialog().getByRole<HTMLInputElement>("textbox", { name: "Skills" });
    expect(skills.value).toBe("React, TypeScript");
    await user.clear(words);
    await user.type(words, "Built the shop’s stock list.");
    await user.clear(skills);
    await user.type(skills, "Swift, Kotlin,");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    await bar(/stock list/);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await native.db.all("select skill from fact_skills where fact_id = 'stock' order by rowid")).toEqual([
      { skill: "Swift" },
      { skill: "Kotlin" },
    ]);
  });

  test("asks once before taking a fact out", async () => {
    const user = show();
    await user.click(within(await bar(/stock app/)).getByRole("button", { name: "Change" }));
    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.click(dialog().getByRole("button", { name: "Keep it" }));
    expect(document.activeElement).toBe(dialog().getByRole("textbox", { name: "What you did" }));

    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    await user.click(dialog().getByRole("button", { name: "Take it out" }));
    await screen.findByText("Three are proven.");
    expect(screen.queryByText(/stock app/)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("adds a fact under the place I chose", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Add a fact to Plotter" }));
    await user.type(dialog().getByRole("textbox", { name: "What you did" }), "Printed the chassis.");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    const added = await bar(/Printed the chassis/);
    expect(added.closest("section")?.querySelector("h2")?.textContent).toBe("Plotter");
  });

  test("keeps the form open and says why when a fact can't be saved", async () => {
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Add a fact to Plotter" }));
    await user.type(dialog().getByRole("textbox", { name: "What you did" }), "   ");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect((await dialog().findByRole("alert")).textContent).toBe("Write what you did.");
  });

  test("lets me change a place, and says when its dates are the wrong way round", async () => {
    const user = show();
    await bar(/stock app/);
    await user.click(screen.getByRole("button", { name: "Change Tallis & Rowe" }));
    const role = dialog().getByRole("textbox", { name: "Your role or course" });
    await user.clear(role);
    await user.type(role, "Developer");
    fireEvent.change(dialog().getByLabelText("Ended"), { target: { value: "2020-01" } });
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect((await dialog().findByRole("alert")).textContent).toBe("That ends before it starts.");
    fireEvent.change(dialog().getByLabelText("Ended"), { target: { value: "2023-05" } });
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Developer. Jul 2021 to May 2023")).toBeTruthy();
  });

  test("adds a place from the top of the page, with room for the résumé import beside it", async () => {
    const user = show(<button type="button">Read my résumé</button>);
    await bar(/stock app/);
    const add = screen.getByRole("button", { name: "Add a place" });
    expect(add.parentElement?.textContent).toContain("Read my résumé");
    await user.click(add);
    await user.selectOptions(dialog().getByRole("combobox", { name: "What it was" }), "study");
    await user.type(dialog().getByRole("textbox", { name: "Name" }), "Night school");
    await user.click(dialog().getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { name: "Night school" })).toBeTruthy();
    expect(await native.db.all("select kind, started, ended from places where name = 'Night school'")).toEqual([
      { kind: "study", started: null, ended: null },
    ]);
  });
});

describe("with nothing yet", () => {
  test("is one sentence and one action", async () => {
    show();
    expect(await screen.findByText(/Add a place where you/)).toBeTruthy();
    expect(headline()).toBe("Your proof is empty.");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Add a place"]);
  });
});
