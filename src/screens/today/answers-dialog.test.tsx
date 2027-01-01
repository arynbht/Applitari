// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { prepareAnswers } from "@/data/answers";
import { answersFor, approve } from "@/data/applications";
import { todaysJobs } from "@/data/today";
import { insert } from "@/data/db";
import { PRIVATE_QUESTION, questionKey, UNSURE_QUESTION } from "@/domain/questions";
import type { Native } from "@/native/native";
import { fillSample } from "@/sample/fill";
import { AppContext, useLoad } from "@/ui/app-context";
import { Application } from "./application";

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

const load = ({ db }: Native) => todaysJobs(db, 20);

function OneJob({ id }: { id: string }) {
  const job = useLoad(load).data?.find((j) => j.id === id);
  return job ? <Application job={job} next={() => {}} /> : null;
}

function InApp({ id = "tidewell" }: { id?: string }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <OneJob id={id} />
    </AppContext>
  );
}

const WHY = "Why do you want to work here?";
const NOTICE = "What is your notice period?";

async function open() {
  render(<InApp />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Read the answers" }));
  await dialog().findByText(WHY);
  return user;
}

const dialog = () => within(screen.getByRole("dialog"));
const row = (question: string) => within(dialog().getByText(question).closest("li")!);
const saved = async (question: string) =>
  (await answersFor(native, "tidewell")).find((a) => a.key === questionKey(question));
const box = (name: string) => dialog().getByRole<HTMLTextAreaElement>("textbox", { name });

async function addQuestion(user: ReturnType<typeof userEvent.setup>, question: string) {
  await user.click(dialog().getByRole("button", { name: "Add a question from their form" }));
  await user.type(box("Their question"), question);
}

describe("reading the answers", () => {
  test("lists each question with its answer", async () => {
    await open();
    expect(row("Are you legally authorized to work in the United States?").getByText("Yes")).toBeTruthy();
    expect(row("Will you now or in the future need visa sponsorship?").getByText("No")).toBeTruthy();
    expect(row(WHY).getByText(/Your billing move is the job I have just done/)).toBeTruthy();
    expect(dialog().getAllByRole("button", { name: "Change the answer" })).toHaveLength(
      (await answersFor(native, "tidewell")).length,
    );
  });

  test("says which of my facts a draft leans on, in my own words", async () => {
    await open();
    const [fact] = await native.db.all<{ text: string }>("select text from facts where id = 'tickets'");
    expect(row(WHY).getByText("Drafted from these facts of yours:")).toBeTruthy();
    expect(row(WHY).getByText(fact!.text)).toBeTruthy();
    expect(row("Are you legally authorized to work in the United States?").queryByText(/Drafted from/)).toBeNull();
  });
});

describe("changing them for this job", () => {
  test("keeps my words for this job only, and stops calling them a draft", async () => {
    const user = await open();
    await user.click(row(WHY).getByRole("button", { name: "Change the answer" }));
    await user.clear(box("Your answer"));
    await user.type(box("Your answer"), "I want to work on wind.");
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    expect(await dialog().findByText("I want to work on wind.")).toBeTruthy();
    expect(dialog().queryByText(/Drafted from/)).toBeNull();
    expect(await saved(WHY)).toMatchObject({ answer: "I want to work on wind.", drafted: 0 });
  });

  test("adds a question from their form with the answer I typed, and keeps it", async () => {
    const user = await open();
    await addQuestion(user, NOTICE);
    await user.type(box("Your answer"), "Two weeks.");
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    await dialog().findByText(NOTICE);
    expect(row(NOTICE).getByText("Two weeks.")).toBeTruthy();
    await prepareAnswers(native, "tidewell");
    expect(await saved(NOTICE)).toMatchObject({ answer: "Two weeks.", drafted: 0 });
    expect(await native.db.all("select 1 from saved_answers where key = ?", [questionKey(NOTICE)])).toEqual([]);
  });

  test("drafts an answer to their question from my facts", async () => {
    const user = await open();
    native.answers.push({ answer: "I moved ticket sales off an old system.", facts: ["tickets"] });
    await addQuestion(user, "What have you moved?");
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    await dialog().findByText("I moved ticket sales off an old system.");
    expect(row("What have you moved?").getByText("Drafted from these facts of yours:")).toBeTruthy();
    expect(dialog().queryByRole("textbox")).toBeNull();
  });

  test("never saves or drafts a private question, and says to answer it on the form", async () => {
    const user = await open();
    await addQuestion(user, "What is your gender?");
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(PRIVATE_QUESTION);
    await user.type(box("Your answer"), "Anything.");
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(PRIVATE_QUESTION);
    expect(native.asked).toEqual([]);
    expect(await saved("What is your gender?")).toBeUndefined();
  });

  const UNSURE = "Wie lang ist deine Kündigungsfrist?";
  const tick = () => dialog().getByRole("checkbox", { name: "It asks nothing private" });

  test("saves my answer to a question Applitari can’t read only once I tick", async () => {
    const user = await open();
    await addQuestion(user, UNSURE);
    await user.type(box("Your answer"), "Zwei Wochen.");
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(UNSURE_QUESTION);
    expect(await saved(UNSURE)).toBeUndefined();
    await user.click(tick());
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    await dialog().findByText(UNSURE);
    expect(row(UNSURE).getByText("Zwei Wochen.")).toBeTruthy();
  });

  test("sends a question Applitari can’t read to Claude only once I tick", async () => {
    const user = await open();
    native.answers.push({ answer: "I moved ticket sales off an old system.", facts: ["tickets"] });
    await addQuestion(user, UNSURE);
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(UNSURE_QUESTION);
    expect(native.asked).toEqual([]);
    await user.click(tick());
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    await dialog().findByText("I moved ticket sales off an old system.");
    expect(native.asked).toHaveLength(1);
  });

  test("needs no tick for a question that names this employer", async () => {
    const user = await open();
    await addQuestion(user, "Why do you want to work at Tidewell Energy?");
    expect(dialog().queryByRole("checkbox")).toBeNull();
    await user.type(box("Your answer"), "The wind.");
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    expect(await dialog().findByText("The wind.")).toBeTruthy();
  });

  test("holds back one saved before until I tick, and one that is private for good", async () => {
    for (const question of [UNSURE, "Do you smoke?"])
      await native.db.batch([
        insert("application_answers", { job_id: "tidewell", key: questionKey(question), question, answer: "Nein" }),
      ]);
    const user = await open();
    expect(screen.getByText(/^It sends/).textContent).toContain("Two answers are held back.");
    expect(row("Do you smoke?").getByText(/^Held back from every form/)).toBeTruthy();
    expect(row("Do you smoke?").queryByRole("button")).toBeNull();
    expect(row(UNSURE).getByText(/^Held back from forms/)).toBeTruthy();
    await user.click(row(UNSURE).getByRole("button", { name: "Change the answer" }));
    await user.click(tick());
    await user.click(dialog().getByRole("button", { name: "Save this answer" }));
    await waitFor(() => expect(row(UNSURE).queryByText(/^Held back/)).toBeNull());
    expect(row(UNSURE).getByText("Nein")).toBeTruthy();
    expect(screen.getByText(/^It sends/).textContent).toContain("One answer is held back.");
  });

  test("won't draft over words I typed", async () => {
    const user = await open();
    await addQuestion(user, NOTICE);
    await user.type(box("Your answer"), "Two weeks.");
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(
      "Empty the answer box to have it drafted, or save your own words.",
    );
    expect(box("Your answer").value).toBe("Two weeks.");
    expect(native.asked).toEqual([]);
  });

  test("holds every change and the yes while Claude is drafting, even if I close and reopen", async () => {
    let finish: ((draft: unknown) => void) | undefined;
    native.askClaude = () => new Promise((resolve) => (finish = resolve));
    const user = await open();
    await addQuestion(user, WHY);
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    await user.click(dialog().getByRole("button", { name: "Close" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Approve and apply" }).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Read the answers" }));
    expect(await dialog().findByText("Claude is drafting an answer from your facts.")).toBeTruthy();
    await dialog().findByText(WHY);
    expect(row(WHY).getByRole<HTMLButtonElement>("button", { name: "Change the answer" }).disabled).toBe(true);
    await waitFor(() => expect(finish).toBeDefined());
    finish!({ answer: "I moved ticket sales off an old system.", facts: ["tickets"] });
    expect(await dialog().findByText("I moved ticket sales off an old system.")).toBeTruthy();
    await waitFor(() => expect(dialog().queryByText(/Claude is drafting/)).toBeNull());
  });

  test("says why a draft failed, also after the window was closed", async () => {
    let fail: ((error: Error) => void) | undefined;
    native.askClaude = () => new Promise((_, reject) => (fail = reject));
    const user = await open();
    await addQuestion(user, NOTICE);
    await user.click(dialog().getByRole("button", { name: "Draft it from my facts" }));
    await user.click(dialog().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(fail).toBeDefined());
    fail!(new Error("Claude didn’t answer. Try again."));
    expect((await screen.findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
  });
});

describe("closing the window half-way", () => {
  type User = ReturnType<typeof userEvent.setup>;
  const escape = () => fireEvent(screen.getByRole("dialog"), new Event("close"));
  const again = async (user: User) => {
    await user.click(screen.getByRole("button", { name: "Read the answers" }));
    await dialog().findByText(WHY);
  };
  const press = (user: User, name: string) => user.click(dialog().getByRole("button", { name }));

  test.each([
    ["Escape", async () => void escape()],
    ["Close", (user: User) => press(user, "Close")],
    [
      "Cancel",
      async (user: User) => {
        await press(user, "Cancel");
        await press(user, "Close");
      },
    ],
  ])("keeps a half-written question and answer after %s", async (_way, leave) => {
    const user = await open();
    await addQuestion(user, NOTICE);
    await user.type(box("Your answer"), "Two we");
    await leave(user);
    await again(user);
    expect(box("Their question").value).toBe(NOTICE);
    expect(box("Your answer").value).toBe("Two we");
  });

  test("shows a cancelled question again when I go to add one", async () => {
    const user = await open();
    await addQuestion(user, NOTICE);
    await press(user, "Cancel");
    expect(dialog().queryByRole("textbox")).toBeNull();
    await press(user, "Add a question from their form");
    expect(box("Their question").value).toBe(NOTICE);
  });

  async function halfChange(user: User) {
    await user.click(row(WHY).getByRole("button", { name: "Change the answer" }));
    await user.clear(box("Your answer"));
    await user.type(box("Your answer"), "I want to");
    escape();
    await again(user);
  }

  test("keeps a half-written change in its form", async () => {
    const user = await open();
    await halfChange(user);
    expect(box("Your answer").value).toBe("I want to");
    expect((await saved(WHY))?.drafted).toBe(1);
  });

  test("lets a change go when I keep the answer as it was", async () => {
    const user = await open();
    await halfChange(user);
    await press(user, "Keep it as it was");
    escape();
    await again(user);
    expect(dialog().queryByRole("textbox")).toBeNull();
    await user.click(row(WHY).getByRole("button", { name: "Change the answer" }));
    expect(box("Your answer").value).toMatch(/Your billing move/);
  });

  test("lets a change go once it is saved", async () => {
    const user = await open();
    await halfChange(user);
    await press(user, "Save this answer");
    await dialog().findByText("I want to");
    escape();
    await again(user);
    expect(dialog().queryByRole("textbox")).toBeNull();
  });

  test("lets a new question go once it is saved", async () => {
    const user = await open();
    await addQuestion(user, NOTICE);
    await user.type(box("Your answer"), "Two weeks.");
    await press(user, "Save this answer");
    await dialog().findByText(NOTICE);
    escape();
    await again(user);
    expect(dialog().queryByRole("textbox")).toBeNull();
    await press(user, "Add a question from their form");
    expect(box("Their question").value).toBe("");
  });

  test("closes the question's form when its draft arrives in a reopened window", async () => {
    let finish: ((draft: unknown) => void) | undefined;
    native.askClaude = () => new Promise((resolve) => (finish = resolve));
    const user = await open();
    await addQuestion(user, NOTICE);
    await press(user, "Draft it from my facts");
    escape();
    await again(user);
    expect(box("Their question").value).toBe(NOTICE);
    await waitFor(() => expect(finish).toBeDefined());
    finish!({ answer: "I moved ticket sales off an old system.", facts: ["tickets"] });
    await dialog().findByText("I moved ticket sales off an old system.");
    await waitFor(() => expect(dialog().queryByRole("textbox")).toBeNull());
  });

  test("still has it after I looked at another job, and never shows it there", async () => {
    const user = await open();
    await addQuestion(user, NOTICE);
    cleanup();
    render(<InApp id="osprey" />);
    await user.click(await screen.findByRole("button", { name: "Read the answers" }));
    await dialog().findByRole("button", { name: "Add a question from their form" });
    expect(dialog().queryByRole("textbox")).toBeNull();
    cleanup();
    await open();
    expect(box("Their question").value).toBe(NOTICE);
  });
});

describe("after my yes", () => {
  test("can be read and not changed, and says how to change it", async () => {
    await approve(native, "tidewell");
    await open();
    expect(row(WHY).getByText(/Your billing move/)).toBeTruthy();
    expect(row(WHY).getByText("Drafted from these facts of yours:")).toBeTruthy();
    expect(dialog().getByText("Take the approval back first to change an answer.")).toBeTruthy();
    expect(dialog().queryByRole("button", { name: "Change the answer" })).toBeNull();
    expect(dialog().queryByRole("button", { name: "Add a question from their form" })).toBeNull();
    expect(dialog().queryByRole("textbox")).toBeNull();
  });
});
