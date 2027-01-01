// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { App } from "@/app";
import { update } from "@/data/db";
import { allPlaces } from "@/data/facts";
import { everySearch, savedSearches } from "@/data/searches";
import { savedPerson, savePerson } from "@/data/settings";
import { startNow, typedBefore } from "@/data/start";
import { fillSample } from "@/sample/fill";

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
  window.location.hash = "";
});
afterEach(cleanup);

const open = () => {
  render(<App native={native} />);
  return userEvent.setup();
};
const headline = (words: string | RegExp) => screen.findByRole("heading", { level: 1, name: words });
const box = (name: string | RegExp) => screen.getByRole<HTMLInputElement>("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const at = async (part: string) => {
  window.location.hash = `#/start/${part}`;
  return open();
};

test("the country I say on the first page is kept", async () => {
  const user = open();
  await headline("First, who you are.");
  await user.type(box("Name"), "Robin Vale");
  await user.type(box("Email"), "robin@example.com");
  await user.selectOptions(screen.getByRole("combobox", { name: "Country you are in" }), "GB");
  await user.click(button("Save and go on"));
  await waitFor(async () => expect((await everySearch(native.db)).country).toBe("GB"));
});

describe("opening the app", () => {
  test("for the first time starts with who I am, and says what it does", async () => {
    open();
    expect(await headline("First, who you are.")).toBeTruthy();
    expect(screen.getByText(/Nothing goes out before you say yes/)).toBeTruthy();
  });

  test("with data in it already goes straight to Today", async () => {
    await fillSample(native.db);
    open();
    expect(await headline(/asks for/)).toBeTruthy();
    expect(screen.queryByText("Still to set up")).toBeNull();
  });

  test("again after leaving halfway comes back to the same part, with what I typed", async () => {
    const user = open();
    await headline("First, who you are.");
    await user.type(box("Name"), "Robin Vale");
    await user.type(box("Town"), "Bath");
    await waitFor(async () => expect(JSON.stringify(await native.db.all("select * from settings"))).toContain("Bath"));
    cleanup();
    window.location.hash = "";
    open();
    await headline("First, who you are.");
    expect(box("Name").value).toBe("Robin Vale");
    expect(box("Town").value).toBe("Bath");
    expect((await savedPerson(native.db)).name).toBe("");
  });
});

test("every part can be skipped, and Today then says the next step until I hide it", async () => {
  native.claudeVersion = () => Promise.reject(new Error("Claude Code isn't on this computer."));
  const user = open();
  for (const title of [
    "First, who you are.",
    "Claude does the reading.",
    "What have you done?",
    "What work do you want?",
  ]) {
    await headline(title);
    await user.click(await screen.findByRole("button", { name: "Skip this for now" }));
  }
  await headline("Find a first job.");
  await user.click(button("Go to Today"));
  expect(await headline("Next, say who you are.")).toBeTruthy();
  const left = within(await screen.findByRole("region", { name: "Still to set up" }));
  expect(left.getAllByRole("listitem")).toHaveLength(5);
  expect(left.getByRole("link", { name: "Add your details" }).getAttribute("href")).toBe("#/start/you");
  await user.click(left.getByRole("button", { name: "Hide this" }));
  expect(await headline("Start with what you have done.")).toBeTruthy();
  expect(screen.queryByText("Still to set up")).toBeNull();
});

describe("who I am", () => {
  test("is saved, links and all, and goes on to the next part", async () => {
    const user = open();
    await headline("First, who you are.");
    await user.type(box("Name"), "Robin Vale");
    await user.type(box("Email"), "robin@vale.example");
    await user.type(box("Links"), "vale.example\ncode.example/robin");
    await user.click(button("Save and go on"));
    expect(await headline("Claude does the reading.")).toBeTruthy();
    expect(await savedPerson(native.db)).toMatchObject({
      name: "Robin Vale",
      email: "robin@vale.example",
      links: [
        { label: "vale.example", url: "https://vale.example" },
        { label: "code.example", url: "https://code.example/robin" },
      ],
    });
  });

  test("says what is missing and keeps what I typed", async () => {
    const user = open();
    await headline("First, who you are.");
    await user.type(box("Name"), "Robin Vale");
    await user.type(box("Email"), "robin");
    await user.click(button("Save and go on"));
    expect((await screen.findByRole("alert")).textContent).toBe("Write the email address employers should answer to.");
    expect(box("Email").value).toBe("robin");
  });
});

describe("Claude Code", () => {
  const done = async () => !(await startNow(native.db)).left.includes("claude");

  test("that is here and signed in needs nothing, and counts as done", async () => {
    await at("claude");
    expect(await screen.findByText(/here and signed in/)).toBeTruthy();
    await waitFor(async () => expect(await done()).toBe(true));
    expect(native.asked).toEqual([]);
  });

  test("that is missing comes with how to get it, and is found on another look", async () => {
    native.claudeVersion = () => Promise.reject(new Error("Claude Code isn't on this computer."));
    const user = await at("claude");
    expect(await screen.findByText(/isn’t on this computer yet/)).toBeTruthy();
    expect(screen.getByText(/claude\.ai\/install/)).toBeTruthy();
    expect(screen.getByText(/needs a paid Claude plan/)).toBeTruthy();
    native.claudeVersion = async () => "2.1";
    await user.click(button("Check again"));
    expect(await screen.findByText(/here and signed in/)).toBeTruthy();
  });

  test("that nobody is signed in to says how to sign in", async () => {
    native.claudeSignedIn = async () => false;
    await at("claude");
    expect(await screen.findByText(/nobody is signed in/)).toBeTruthy();
    expect(screen.queryByText(/claude\.ai\/install/)).toBeNull();
    expect(await done()).toBe(false);
  });

  test("that can't say is asked one small question", async () => {
    native.claudeSignedIn = async () => null;
    const user = await at("claude");
    native.answers.push(new Error("Claude Code gave no answer."), { ready: true });
    await user.click(await screen.findByRole("button", { name: "Ask it a small question" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Claude Code gave no answer.");
    expect(await done()).toBe(false);
    await user.click(button("Ask it a small question"));
    expect(await screen.findByText(/here and signed in/)).toBeTruthy();
  });
});

describe("what I have done", () => {
  test("can be one job written by hand, without Claude", async () => {
    const user = await at("proof");
    await headline("What have you done?");
    await user.type(box("Where"), "Larkspur Bakery");
    await user.click(button("Add it"));
    expect((await screen.findByRole("alert")).textContent).toBe("Write one thing you did there.");
    await user.type(box("One thing you did there"), "Baked 200 loaves a day.");
    await user.click(button("Add it"));
    expect(await screen.findByText("You have one fact from one place.")).toBeTruthy();
    expect((await allPlaces(native.db))[0]!.facts[0]!.text).toBe("Baked 200 loaves a day.");
    expect(box("One thing you did there").value).toBe("");
    await user.click(button("Go on"));
    expect(await headline("What work do you want?")).toBeTruthy();
  });

  test("keeps an old résumé I pasted and didn't read", async () => {
    const user = await at("proof");
    await user.click(await screen.findByRole("button", { name: "Read my résumé" }));
    await user.type(box("Your résumé"), "Baker");
    await user.click(button("Close"));
    cleanup();
    const again = await at("proof");
    await again.click(await screen.findByRole("button", { name: "Read my résumé" }));
    expect(box("Your résumé").value).toBe("Baker");
  });
});

test("what work I want becomes my first search", async () => {
  const user = await at("work");
  await headline("What work do you want?");
  await user.type(box("Job titles"), "baker\npastry");
  await user.type(box("Companies never to show"), "Mill Kitchen");
  await user.selectOptions(screen.getByRole("combobox", { name: "Where" }), "both");
  await user.click(button("Save and go on"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/at least one place/);
  await user.type(box("Places"), "Bath");
  await user.type(box("Least pay a year"), "£30,000");
  await user.click(button("Save and go on"));
  expect(await headline("Find a first job.")).toBeTruthy();
  expect(await savedSearches(native.db)).toMatchObject([
    { titles: ["baker", "pastry"], places: ["Bath"], remote: true, minPay: 30_000, payCurrency: "GBP" },
  ]);
  expect((await everySearch(native.db)).neverShow).toEqual(["Mill Kitchen"]);
});

describe("a first job", () => {
  test("can be a posting I paste, kept to read later when Claude isn't here", async () => {
    const user = await at("jobs");
    await headline("Find a first job.");
    await user.click(button("Paste a posting"));
    await user.type(box("Company"), "Larkfield");
    await user.type(box("Job title"), "Baker");
    await user.type(box("The posting"), "Bake bread.");
    await user.click(button("Save and read it"));
    expect(await screen.findByRole("heading", { name: "You have one open job" })).toBeTruthy();
    expect(native.asked).toEqual([]);
  });

  test("says so when a look finds nothing", async () => {
    const user = await at("jobs");
    await headline("Find a first job.");
    await user.click(button("Look for jobs now"));
    expect(await screen.findByText(/Nothing new was found/)).toBeTruthy();
  });
});

test("a look with no connection says so, and doesn't send me to change my job titles", async () => {
  const user = await at("jobs");
  await native.db.batch([update("searches", { titles: '["baker"]' }, { id: "first" })]);
  native.readList = async () => {
    throw new Error("Couldn’t reach Himalayas. Check your connection.");
  };
  await headline("Find a first job.");
  await user.click(button("Look for jobs now"));
  expect(await screen.findByText(/^No job list could be looked at\. .*Check your connection\.$/)).toBeTruthy();
  expect(screen.queryByText(/Try other job titles/)).toBeNull();
});

test("details I saved in Settings aren’t undone by what I once typed here", async () => {
  const user = open();
  await headline("First, who you are.");
  await user.type(box("Phone"), "111");
  await waitFor(async () => expect((await typedBefore(native.db)).you?.phone).toBe("111"));
  cleanup();
  await savePerson(native, {
    ...(await savedPerson(native.db)),
    name: "Robin Vale",
    email: "robin@vale.example",
    phone: "222",
  });
  await at("you");
  await headline("First, who you are.");
  expect([box("Name").value, box("Phone").value]).toEqual(["Robin Vale", "222"]);
});
