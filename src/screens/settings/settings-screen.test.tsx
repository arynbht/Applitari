// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { savedAnswers } from "@/data/answers";
import { insert, update } from "@/data/db";
import { uploadKind } from "@/data/settings";
import { everySearch } from "@/data/searches";
import { usajobsAccess } from "@/data/usajobs";
import { PRIVATE_QUESTION, UNSURE_QUESTION } from "@/domain/questions";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { answerExtension } from "@/work/bridge";
import { EXTENSION_VERSION } from "@/work/extension-version";
import { SettingsScreen } from "./settings-screen";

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
      <SettingsScreen />
    </AppContext>
  );
}

async function open() {
  render(<InApp />);
  const user = userEvent.setup();
  await screen.findByDisplayValue("Ines Calder");
  return user;
}

const part = (name: string) => within(screen.getByRole("region", { name }));
const box = (name: string, within_ = screen as Pick<typeof screen, "getByRole">) =>
  within_.getByRole<HTMLInputElement>("textbox", { name });
const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name }));
const retype = async (user: ReturnType<typeof userEvent.setup>, field: HTMLElement, words: string) => {
  await user.clear(field);
  if (words) await user.type(field, words);
};
const person = async () => (await native.db.all<Record<string, string>>("select * from person"))[0]!;
const links = async () => JSON.parse((await person()).links!) as { label: string; url: string }[];

describe("my details", () => {
  test("shows what goes on every form and saves my changes", async () => {
    const user = await open();
    expect(box("Email").value).toBe("ines.calder@example.com");
    expect(box("Link 1 address").value).toBe("https://code.example/ines");
    await retype(user, box("Name"), "Ines C. Calder");
    await retype(user, box("Headline"), "Engineer");
    await retype(user, box("Email"), "ines@example.com");
    await retype(user, box("Phone"), "555 0100");
    await retype(user, box("Place"), "Bangor, Maine");
    await press(user, "Save your details");
    expect(await screen.findByText("Your details are saved.")).toBeTruthy();
    expect(await person()).toMatchObject({
      name: "Ines C. Calder",
      headline: "Engineer",
      email: "ines@example.com",
      phone: "555 0100",
      place: "Bangor, Maine",
    });
  });

  test("has the country I am in, which the searches use too", async () => {
    const user = await open();
    const country = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Country you are in" });
    expect(country().value).toBe("");
    await user.selectOptions(country(), "United Kingdom");
    await press(user, "Save your details");
    await screen.findByText("Your details are saved.");
    expect((await everySearch(native.db)).country).toBe("GB");
    expect(country().value).toBe("GB");
  });

  test("warns me that a change takes back my yes", async () => {
    await open();
    expect(part("Your details").getByText(/takes back your yes/)).toBeTruthy();
  });

  test("adds a link in the empty row and takes out one I clear", async () => {
    const user = await open();
    await user.type(box("Link 3 address"), "talks.example/ines");
    await press(user, "Save your details");
    await waitFor(async () => expect(await links()).toHaveLength(3));
    await waitFor(() => expect(box("Link 4 address").value).toBe(""));
    await retype(user, box("Link 1 name"), "");
    await retype(user, box("Link 1 address"), "");
    await retype(user, box("Link 2 name"), "");
    await retype(user, box("Link 2 address"), "");
    await press(user, "Save your details");
    await waitFor(() => expect(box("Link 1 address").value).toBe("https://talks.example/ines"));
    expect(screen.queryByRole("textbox", { name: "Link 3 address" })).toBeNull();
    await press(user, "Save your details");
    await screen.findByText("Your details are saved.");
    expect(await links()).toEqual([{ label: "talks.example", url: "https://talks.example/ines" }]);
  });

  test("says why a link wasn't saved and keeps what I typed", async () => {
    const user = await open();
    await user.type(box("Link 3 address"), "my website");
    await press(user, "Save your details");
    expect((await screen.findByRole("alert")).textContent).toContain("isn’t a web address");
    expect(box("Link 3 address").value).toBe("my website");
  });
});

describe("saved answers", () => {
  const VISA = "Will you now or in the future need visa sponsorship?";
  const row = (question: string) => within(part("Saved answers").getByText(question).closest("li")!);
  const dialog = () => within(screen.getByRole("dialog"));
  const answerTo = async (question: string) =>
    (await savedAnswers(native.db)).find((a) => a.question === question)?.answer;

  test("are listed, and one can be changed", async () => {
    const user = await open();
    await user.click(row(VISA).getByRole("button", { name: `Change the answer to “${VISA}”` }));
    await retype(user, box("Your answer", dialog()), "Yes, from 2028.");
    await press(user, "Save this answer");
    expect(await row(VISA).findByText("Yes, from 2028.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await answerTo(VISA)).toBe("Yes, from 2028.");
  });

  test("can be added", async () => {
    const user = await open();
    await press(user, "Add an answer");
    await user.type(box("Question", dialog()), "What is your notice period?");
    await user.type(box("Your answer", dialog()), "Two weeks.");
    await press(user, "Save this answer");
    expect(await part("Saved answers").findByText("Two weeks.")).toBeTruthy();
  });

  test("never include a private question", async () => {
    const user = await open();
    await press(user, "Add an answer");
    await user.type(box("Question", dialog()), "What is your gender?");
    await user.type(box("Your answer", dialog()), "Anything.");
    await press(user, "Save this answer");
    expect((await dialog().findByRole("alert")).textContent).toBe(PRIVATE_QUESTION);
    expect(await answerTo("What is your gender?")).toBeUndefined();
  });

  test("ask me about a question Applitari can’t read, and save nothing until I tick", async () => {
    const unsure = "Wie lang ist deine Kündigungsfrist?";
    const user = await open();
    await press(user, "Add an answer");
    await user.type(box("Question", dialog()), unsure);
    await user.type(box("Your answer", dialog()), "Zwei Wochen.");
    await press(user, "Save this answer");
    expect((await dialog().findByRole("alert")).textContent).toBe(UNSURE_QUESTION);
    expect(await answerTo(unsure)).toBeUndefined();
    await user.click(dialog().getByRole("checkbox", { name: "It asks nothing private" }));
    await press(user, "Save this answer");
    expect(await part("Saved answers").findByText("Zwei Wochen.")).toBeTruthy();
    expect(await answerTo(unsure)).toBe("Zwei Wochen.");
  });

  test("say which are held back, and let one go once I tick", async () => {
    const unsure = "Wie lang ist deine Kündigungsfrist?";
    for (const [key, question] of [
      ["wie lang ist deine kündigungsfrist", unsure],
      ["do you smoke", "Do you smoke?"],
    ] as const)
      await native.db.batch([insert("saved_answers", { key, question, answer: "Nein", updated_at: "now" })]);
    const user = await open();
    expect(row("Do you smoke?").getByText(/^Held back from every form/)).toBeTruthy();
    expect(
      row("Do you smoke?")
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Forget"]);
    expect(row(VISA).queryByText(/^Held back/)).toBeNull();
    await user.click(row(unsure).getByRole("button", { name: /^Change/ }));
    await user.click(dialog().getByRole("checkbox", { name: "It asks nothing private" }));
    await press(user, "Save this answer");
    await waitFor(() => expect(row(unsure).queryByText(/^Held back/)).toBeNull());
    expect(await answerTo(unsure)).toBe("Nein");
  });

  test("say when a change or a forgotten answer reaches an application", async () => {
    await open();
    expect(
      part("Saved answers").getByText(
        "For every form. A new or changed answer goes into applications that wait for a yes. Forgetting one takes it out of every application that hasn’t gone out, and takes back your yes there.",
      ),
    ).toBeTruthy();
  });

  test("can be forgotten", async () => {
    const user = await open();
    await user.click(row(VISA).getByRole("button", { name: `Forget the answer to “${VISA}”` }));
    await waitFor(() => expect(part("Saved answers").queryByText(VISA)).toBeNull());
    expect(await answerTo(VISA)).toBeUndefined();
  });

  test("say what to do when there are none", async () => {
    await native.db.batch([{ sql: "delete from saved_answers" }]);
    await open();
    expect(await part("Saved answers").findByText(/Nothing saved yet/)).toBeTruthy();
  });
});

describe("Claude", () => {
  const claude = () => part("Claude");

  test("says which version was found", async () => {
    await open();
    expect(await claude().findByText("Found on this computer: test")).toBeTruthy();
  });

  test("says what to do when there is none", async () => {
    native.claudeVersion = async () => {
      throw new Error("Claude Code isn’t on this computer. Install it, then come back.");
    };
    await open();
    expect((await claude().findByRole("alert")).textContent).toBe(
      "Claude Code isn’t on this computer. Install it, then come back.",
    );
  });

  test("counts today's questions and lists the last ten with any problem", async () => {
    await native.db.batch(
      Array.from({ length: 11 }, (_, i) =>
        insert("claude_runs", {
          id: `run-${i}`,
          day: "2026-12-09",
          started_at: `2026-12-09T10:${String(i).padStart(2, "0")}:00.000Z`,
          purpose: `Question number ${i}`,
          model: "haiku",
          problem: i === 10 ? "Claude didn’t answer." : null,
        }),
      ),
    );
    await open();
    expect(await claude().findByText("11 of 40 questions asked today.")).toBeTruthy();
    const listed = claude().getAllByRole("listitem");
    expect(listed).toHaveLength(10);
    expect(listed[0]!.textContent).toContain("Question number 10");
    expect(listed[0]!.textContent).toContain("Claude didn’t answer.");
    expect(claude().queryByText("Question number 0")).toBeNull();
  });

  test("lets me change the daily limit, from 1 to 200", async () => {
    const user = await open();
    const limit = () => box("Questions a day, from 1 to 200", claude());
    await waitFor(() => expect(limit().value).toBe("40"));
    await retype(user, limit(), "201");
    await press(user, "Save the limit");
    expect((await claude().findByRole("alert")).textContent).toBe("Choose a daily limit from 1 to 200.");
    await retype(user, limit(), "12");
    await press(user, "Save the limit");
    expect(await claude().findByText("0 of 12 questions asked today.")).toBeTruthy();
  });
});

describe("the extension", () => {
  const extension = () => part("Browser extension");
  const OUT_OF_DATE =
    "The extension in your browser is out of date. Press “Save the extension”, then the reload arrow on Applitari’s card in chrome://extensions.";
  const asks = (version?: string) =>
    answerExtension(native, async () => new Uint8Array(), {
      type: "page",
      url: "https://jobs.example/unheard-of",
      version,
    });

  test("says nothing about an old one before any has asked", async () => {
    const user = await open();
    await press(user, "Save the extension");
    await extension().findByText("Saved in Documents/Applitari extension");
    expect(extension().queryByText(OUT_OF_DATE)).toBeNull();
  });

  test.each([undefined, "an-old-mark"])("says when the one that asked is out of date (mark %s)", async (mark) => {
    await asks(mark);
    await open();
    expect(await extension().findByText(OUT_OF_DATE)).toBeTruthy();
  });

  test("stops saying it once a current one has asked", async () => {
    await asks("an-old-mark");
    await open();
    await extension().findByText(OUT_OF_DATE);
    cleanup();
    await asks(EXTENSION_VERSION);
    const user = await open();
    await press(user, "Save the extension");
    await extension().findByText("Saved in Documents/Applitari extension");
    expect(extension().queryByText(OUT_OF_DATE)).toBeNull();
  });

  test("is saved, and says in which folder, with three steps for Chrome", async () => {
    const user = await open();
    expect(extension().getAllByRole("listitem")).toHaveLength(3);
    await press(user, "Save the extension");
    expect(await extension().findByText("Saved in Documents/Applitari extension")).toBeTruthy();
  });

  test("says why it can't connect, when another program is in its place", async () => {
    native.extensionProblem = async () => "Another program has its place.";
    await open();
    expect(await extension().findByText("Another program has its place.")).toBeTruthy();
  });

  test("shows the key and copies it", async () => {
    await native.db.batch([insert("settings", { key: "bridge_key", value: '"abc123"' })]);
    const user = await open();
    expect(await extension().findByText("abc123")).toBeTruthy();
    await press(user, "Copy the key");
    expect(await extension().findByText("The key is copied.")).toBeTruthy();
    expect(await navigator.clipboard.readText()).toBe("abc123");
  });
});

describe("the key for US government jobs", () => {
  const usajobs = () => part("US government jobs");

  test("can be asked for, saved without being shown again, and forgotten", async () => {
    const user = await open();
    await user.click(await usajobs().findByRole("button", { name: "Open the page" }));
    expect(native.opened).toEqual(["https://developer.usajobs.gov/apirequest/"]);
    await user.type(box("Email you asked with", usajobs()), "ines@example.com");
    await user.type(usajobs().getByLabelText("USAJOBS key"), "a-key-for-usajobs");
    await user.click(usajobs().getByRole("button", { name: "Save the key" }));
    expect(await usajobs().findByText(/^Your key is saved\./)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("a-key-for-usajobs");
    expect(await usajobsAccess(native.db)).toEqual({ email: "ines@example.com", key: "a-key-for-usajobs" });
    await user.click(await usajobs().findByRole("button", { name: "Forget the key" }));
    expect(await usajobs().findByRole("button", { name: "Save the key" })).toBeTruthy();
    expect(await usajobsAccess(native.db)).toBeNull();
  });

  test("isn't saved when it can't be one, and says why", async () => {
    const user = await open();
    await user.click(await usajobs().findByRole("button", { name: "Save the key" }));
    expect((await usajobs().findByRole("alert")).textContent).toBe(
      "Write the email address you asked for the key with.",
    );
  });
});

describe("my data", () => {
  test("is exported to a file, without the extension's key", async () => {
    await native.db.batch([insert("settings", { key: "bridge_key", value: '"abc123"' })]);
    const user = await open();
    await press(user, "Export everything");
    expect(await screen.findByText("Saved as applitari-2026-12-09.json")).toBeTruthy();
    const [file] = native.saved;
    const text = new TextDecoder().decode(file!.bytes);
    expect(JSON.parse(text)).toMatchObject({ person: [{ name: "Ines Calder" }] });
    expect(text).not.toContain("abc123");
  });

  const eraseIt = async (user: ReturnType<typeof userEvent.setup>) => {
    await press(user, "Erase everything");
    const dialog = within(screen.getByRole("dialog"));
    await user.type(box("Type “erase” to confirm", dialog), "erase{Enter}");
  };

  test("takes the older copies too, once the words are erased", async () => {
    const namesLeft: string[] = [];
    native.afterErase = async () => void namesLeft.push((await person()).name!);
    const user = await open();
    await eraseIt(user);
    await screen.findByText(/Everything is erased/);
    expect(namesLeft).toEqual([""]);
  });

  test("keeps the older copies when the words couldn't be erased, and says nothing was", async () => {
    let asked = false;
    native.afterErase = async () => void (asked = true);
    native.db.batch = async () => {
      throw new Error("The disk is full.");
    };
    const user = await open();
    await eraseIt(user);
    expect((await screen.findByRole("alert")).textContent).toBe("Nothing was erased. The disk is full.");
    expect(asked).toBe(false);
    expect((await person()).name).toBe("Ines Calder");
  });

  const failRewriting = () => {
    const { all } = native.db;
    native.db.all = async <T,>(sql: string) => {
      if (sql === "vacuum") throw new Error("database or disk is full");
      return all<T>(sql);
    };
    return () => void (native.db.all = all);
  };
  const failCopies = () => {
    native.afterErase = async () => {
      throw new Error("applitari-before-update-1.db: permission denied");
    };
    return () => void (native.afterErase = async () => undefined);
  };
  const FILE = "traces of them are still in the app’s file";
  const COPIES = "older copies may still be on this computer";

  test.each([
    ["the file can't be rewritten", [failRewriting], FILE, "database or disk is full."],
    ["the older copies can't be deleted", [failCopies], COPIES, "applitari-before-update-1.db: permission denied."],
    [
      "neither can be done",
      [failRewriting, failCopies],
      `${FILE}, and ${COPIES}`,
      "database or disk is full. applitari-before-update-1.db: permission denied.",
    ],
  ])("says what is left and why when %s, and can be pressed again", async (_, failures, left, why) => {
    const fixes = failures.map((fail) => fail());
    const user = await open();
    await eraseIt(user);
    const dialog = within(screen.getByRole("dialog"));
    expect((await dialog.findByRole("alert")).textContent).toBe(
      `Your words are erased, but ${left}. Press “Erase everything” to try again. ${why}`,
    );
    expect((await person()).name).toBe("");
    expect(screen.queryByText(/Everything is erased/)).toBeNull();
    fixes.forEach((fix) => fix());
    await user.click(dialog.getByRole("button", { name: "Erase everything" }));
    expect(await screen.findByText(/Everything is erased/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("still takes the older copies when the file can't be rewritten", async () => {
    let asked = false;
    native.afterErase = async () => void (asked = true);
    failRewriting();
    const user = await open();
    await eraseIt(user);
    await within(screen.getByRole("dialog")).findByRole("alert");
    expect(asked).toBe(true);
  });

  test("shows the new extension key and says to copy it, with no need to quit", async () => {
    await native.db.batch([insert("settings", { key: "bridge_key", value: '"abc123"' })]);
    native.afterErase = () => native.db.batch([insert("settings", { key: "bridge_key", value: '"xyz789"' })]);
    const user = await open();
    await press(user, "Copy the key");
    await screen.findByText("The key is copied.");
    await eraseIt(user);
    const note = await screen.findByText(/Everything is erased/);
    expect(note.textContent).toBe(
      "Everything is erased. Before you use the extension again, copy the new key and paste it into the extension.",
    );
    expect(await screen.findByText("xyz789")).toBeTruthy();
    expect(screen.queryByText("abc123")).toBeNull();
    expect(screen.queryByText("The key is copied.")).toBeNull();
  });

  test("is erased only after I type erase", async () => {
    await native.db.batch([update("settings", { value: "12" }, { key: "daily_limit" })]);
    const user = await open();
    await press(user, "Erase everything");
    const dialog = within(screen.getByRole("dialog"));
    const erase = dialog.getByRole<HTMLButtonElement>("button", { name: "Erase everything" });
    expect(erase.disabled).toBe(true);
    await user.type(box("Type “erase” to confirm", dialog), "eras{Enter}");
    expect(erase.disabled).toBe(true);
    expect((await person()).name).toBe("Ines Calder");
    await user.type(box("Type “erase” to confirm", dialog), "e");
    await user.click(erase);
    expect(await screen.findByText(/Everything is erased/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(box("Name").value).toBe(""));
    expect(await savedAnswers(native.db)).toEqual([]);
    expect(await screen.findByText("0 of 40 questions asked today.")).toBeTruthy();
  });
});

test("the extension uploads a PDF until I choose Word", async () => {
  const user = await open();
  const choice = await screen.findByRole<HTMLSelectElement>("combobox", { name: "What it uploads" });
  expect(choice.value).toBe("pdf");
  await user.selectOptions(choice, "A Word file");
  await waitFor(async () => expect(await uploadKind(native.db)).toBe("docx"));
  expect(screen.getByText(/Another kind takes back your yes on applications that haven’t gone out/)).toBeTruthy();
});
