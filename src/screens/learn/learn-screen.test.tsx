// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { allPlaces } from "@/data/facts";
import { dueCards, guideFor } from "@/data/guides";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { LearnScreen } from "./learn-screen";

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
      <LearnScreen id={id} />
    </AppContext>
  );
}

const show = (id: string | null = null) => {
  render(<InApp id={id} />);
  return userEvent.setup();
};

const headline = () => screen.getByRole("heading", { level: 1 }).textContent.trim();
const headlineIs = (words: string) => waitFor(() => expect(headline()).toBe(words));
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const week = (name: string) => screen.getByText(name, { selector: "summary" }).closest("details")!;

describe("the list of what to learn", () => {
  test("names the skill most of my jobs ask for", async () => {
    show();
    await headlineIs("Terraform comes first. Seven of your jobs ask for it.");
  });

  test("lists every gap, most wanted first, with how many jobs ask and which", async () => {
    show();
    const rows = await screen.findAllByRole("listitem");
    expect(rows.map((row) => within(row).getByRole("heading").textContent)).toEqual([
      "Terraform",
      "Kubernetes",
      "GraphQL",
      "FHIR",
      "CUDA",
    ]);
    expect(within(rows[0]!).getByText("7 jobs")).toBeTruthy();
    expect(
      within(rows[0]!).getByText(
        "Brisco Learning, Fennimore Books, Linden Court, Northgate Rail, Osprey Weather, Quayside Foods and Tidewell Energy",
      ),
    ).toBeTruthy();
    expect(within(rows[4]!).getByText("1 job")).toBeTruthy();
    expect(within(rows[4]!).getByText("Ashgrove Robotics")).toBeTruthy();
  });

  test("offers to open a guide I have, and to build one I don't", async () => {
    show();
    const rows = await screen.findAllByRole("listitem");
    expect(within(rows[0]!).getByRole("link", { name: "Open your guide" }).getAttribute("href")).toBe(
      "#/learn/Terraform",
    );
    expect(within(rows[1]!).getByRole("link", { name: "Build a guide" }).getAttribute("href")).toBe(
      "#/learn/Kubernetes",
    );
  });

  test("says so when there is nothing left to learn", async () => {
    await native.db.batch([{ sql: "update jobs set closed_at = 'now'" }]);
    show();
    await headlineIs("Nothing to learn right now.");
    expect(screen.getByRole("link", { name: "Go to Jobs" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Terraform" }).getAttribute("href")).toBe("#/learn/Terraform");
    expect(screen.getByText("Not finished. 3 questions to go over.")).toBeTruthy();
  });
});

describe("following a guide", () => {
  test("shows the book and course, who made them and whether they are free", async () => {
    const user = show("Terraform");
    const book = await screen.findByRole("link", { name: "Terraform: Up & Running" });
    expect(book.getAttribute("href")).toBe("https://openlibrary.org/isbn/9781098116743");
    expect(screen.getByText("Book by Yevgeniy Brikman. Not free.")).toBeTruthy();
    expect(screen.getByText("Course by HashiCorp. Free.")).toBeTruthy();
    await user.click(book);
    expect(native.opened).toEqual(["https://openlibrary.org/isbn/9781098116743"]);
  });

  test("lists the steps by week, and keeps a tick", async () => {
    const user = show("Terraform");
    await screen.findByText("Week 1", { selector: "summary" });
    expect(week("Week 2").open).toBe(true);
    expect(box(/first two chapters/).checked).toBe(true);
    const state = box(/how to manage state/);
    expect(state.checked).toBe(false);
    // The box shows the tick before it is saved, so what was saved is waited for.
    const saved = async () => (await guideFor(native.db, "Terraform"))!.steps[2]!.done;
    await user.click(state);
    await waitFor(async () => expect(await saved()).toBe(true));
    await waitFor(() => expect(box(/how to manage state/).checked).toBe(true));
    await user.click(box(/how to manage state/));
    await waitFor(async () => expect(await saved()).toBe(false));
    await waitFor(() => expect(box(/how to manage state/).checked).toBe(false));
  });

  test("folds a week to one line once it is done", async () => {
    const user = show("Terraform");
    await screen.findByText("Week 1", { selector: "summary" });
    await user.click(box(/build, change and destroy/));
    await screen.findByText("Week 1, done", { selector: "summary" });
    expect(week("Week 1, done").open).toBe(false);
    expect(document.activeElement?.textContent).toBe("Week 1, done");
  });
});

describe("a skill without a guide", () => {
  const offered = {
    books: [],
    courses: [{ title: "Learn Kubernetes Basics", maker: "Kubernetes", url: "https://k8s.example", free: true }],
    project: "Run Tidebook on a cluster",
    steps: [{ week: 1, kind: "practise", text: "Do the basics", uses: "course1" }],
    cards: [1, 2, 3, 4, 5].map((n) => ({ question: `Question ${n}`, answer: `Answer ${n}` })),
  };

  test("says how many jobs ask for it and offers to build one", async () => {
    show("Kubernetes");
    await headlineIs("No guide for Kubernetes yet.");
    expect(screen.getByText("Five of your jobs ask for it.")).toBeTruthy();
    expect(button("Build a guide")).toBeTruthy();
  });

  test("takes any skill, even one no job asks for", async () => {
    show("C#/.NET?");
    await headlineIs("No guide for C#/.NET? yet.");
    expect(screen.getByText("None of your open jobs ask for it.")).toBeTruthy();
    expect(button("Build a guide")).toBeTruthy();
  });

  test("says it takes about a minute while building, then shows the guide", async () => {
    let finish = (_: unknown) => {};
    native.askClaude = () => new Promise((resolve) => (finish = resolve));
    const user = show("Kubernetes");
    await user.click(await screen.findByRole("button", { name: "Build a guide" }));
    expect(await screen.findByText("Building your guide. It takes about a minute.")).toBeTruthy();
    expect(button("Build a guide").disabled).toBe(true);
    finish(offered);
    expect(await screen.findByRole("link", { name: "Learn Kubernetes Basics" })).toBeTruthy();
    expect(headline()).toBe("Your Kubernetes guide.");
  });

  test("says why when it can't be built", async () => {
    native.answers.push(new Error("Claude didn’t answer. Try again."));
    const user = show("Kubernetes");
    await user.click(await screen.findByRole("button", { name: "Build a guide" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
    expect(screen.queryByText(/takes about a minute\.$/)).toBeNull();
    expect(button("Build a guide").disabled).toBe(false);
  });
});

describe("review questions", () => {
  const left = async () => (await dueCards(native.db, "Terraform", "2026-12-09")).length;

  test("come one at a time, with the answer held back until I ask", async () => {
    const user = show("Terraform");
    expect(await screen.findByText("What does Terraform keep in its state file?")).toBeTruthy();
    expect(screen.queryByText("Which command shows changes without making them?")).toBeNull();
    expect(screen.queryByText(/What it built last time/)).toBeNull();
    expect(screen.queryByRole("button", { name: "I knew it" })).toBeNull();
    await user.click(button("Show the answer"));
    expect(screen.getByText(/What it built last time/)).toBeTruthy();
    await user.click(button("I knew it"));
    expect(await screen.findByText("Which command shows changes without making them?")).toBeTruthy();
    expect(screen.queryByText("terraform plan")).toBeNull();
    expect(await left()).toBe(2);
  });

  test("say when the next one is once none are due", async () => {
    const user = show("Terraform");
    for (const answered of ["I knew it", "Not yet", "I knew it"]) {
      await user.click(await screen.findByRole("button", { name: "Show the answer" }));
      await user.click(button(answered));
      await waitFor(() => expect(screen.queryByRole("button", { name: answered })).toBeNull());
    }
    expect(await screen.findByText("No questions are due. The next one is on December 10.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show the answer" })).toBeNull();
  });
});

describe("finishing the project", () => {
  const fill = async (user: ReturnType<typeof show>, link: string) => {
    await user.click(await screen.findByRole("button", { name: "I finished the project" }));
    const form = within(screen.getByRole("dialog"));
    await user.type(form.getByRole("textbox", { name: "What it is called" }), "Tidebook in code");
    await user.type(form.getByRole("textbox", { name: "What you made, in one sentence" }), "Described a server.");
    if (link) await user.type(form.getByRole("textbox", { name: "A link to it, if there is one" }), link);
    await user.click(form.getByRole("button", { name: "Add it to my proof" }));
    return form;
  };

  test("saves it, says the gap is closed and links to My proof", async () => {
    const user = show("Terraform");
    await fill(user, "code.example/ines/tidebook-code");
    await headlineIs("Your Terraform guide. The gap is closed.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "I finished the project" })).toBeNull();
    expect(screen.getByRole("link", { name: "See it in My proof" }).getAttribute("href")).toBe("#/proof");
    const made = (await allPlaces(native.db)).find((p) => p.name === "Tidebook in code");
    expect(made!.facts).toMatchObject([{ text: "Described a server.", skills: ["Terraform"], standing: "proven" }]);
  });

  test("says why it can't be saved, and keeps what I typed", async () => {
    native.look = async () => ({ opens: false, title: "" });
    const user = show("Terraform");
    const form = await fill(user, "x.example");
    expect((await form.findByRole("alert")).textContent).toMatch(/doesn’t open/);
    expect(form.getByRole<HTMLInputElement>("textbox", { name: "What it is called" }).value).toBe("Tidebook in code");
    expect((await guideFor(native.db, "Terraform"))!.finishedAt).toBeNull();
  });
});
