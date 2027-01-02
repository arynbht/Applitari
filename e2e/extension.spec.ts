// Loads the real extension in a real browser, against stand-in forms and a stand-in for the app's
// door. What is checked is what the page itself holds when a person presses its Submit button.
import type { Server } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createServer as createVite } from "vite";
import { EXTENSION_VERSION as version } from "../src/work/extension-version";
import { approvedJob, KEY, openDoor, PDF, type Question, type Reply } from "./extension-app";
import { form } from "./forms/build";

const EXTENSION = join(import.meta.dirname, "../extension");

let context: BrowserContext;
let door: Server;
let heard: Question[];
let reply: (question: Question) => Reply | Promise<Reply>;
let answers: Record<string, string>;

test.describe.configure({ mode: "default", timeout: 90_000 });

test.beforeAll(async () => {
  door = await openDoor((question) => {
    heard.push(question);
    return reply(question);
  });

  context = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "applitari-")), {
    channel: "chromium",
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  const pages: Record<string, string> = {
    "boards.greenhouse.io": await form("greenhouse"),
    "jobs.ashbyhq.com": await form("ashby"),
    "jobs.lever.co": await readFile(join(import.meta.dirname, "forms/lever.html"), "utf8"),
  };
  pages["www.linkedin.com"] = pages["jobs.lever.co"]!;
  pages["careers.tidewell.example"] =
    '<h1>Work with us</h1><iframe width="800" height="900" src="https://boards.greenhouse.io/embed/job_app?for=tidewell&token=1"></iframe>';
  await context.route(/^https:/, (route) => {
    const page = pages[new URL(route.request().url()).host];
    return page ? route.fulfill({ contentType: "text/html; charset=utf-8", body: page }) : route.abort();
  });
});

test.afterAll(async () => {
  await context.close();
  await new Promise((closed) => door.close(closed));
});

test.beforeEach(async () => {
  for (const page of context.pages().slice(1)) await page.close();
  heard = [];
  answers = {
    "are you legally authorized to work in the united states": "Yes",
    "will you now or in the future need visa sponsorship": "No",
  };
  reply = (question) => (question.type === "page" ? approvedJob(answers) : { ok: true });
});

/** The page, and the panel beside it. The panel opens as a tab here, told which page is its own. */
async function open(url: string, key = KEY): Promise<[Page, Page]> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const page = await context.newPage();
  await page.goto(url);
  await page.bringToFront();
  const tab = await worker.evaluate(async (saved) => {
    await chrome.storage.local.set({ key: saved });
    return (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id;
  }, key);
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 820 });
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/panel.html?tab=${tab}`);
  return [page, panel];
}

const submit = async (page: Page) => {
  await page.getByRole("button", { name: "Submit application" }).click();
  return page.evaluate(() => window.sent);
};

test("fills what is known, asks the one new question, and never presses Submit", async () => {
  const [page, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Ready to fill this in");
  await panel.getByRole("button", { name: "Fill it in" }).click();

  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");
  await expect(panel.getByText("Veteran status")).toBeVisible();
  expect(await page.evaluate(() => window.sent)).toBeUndefined();

  await panel.getByLabel("Can you be on call one week in eight?").fill("Yes");
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/panel-new.png` });
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Over to you");
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/panel-done.png` });

  expect(await submit(page)).toEqual({
    first: "Ines",
    last: "Calder",
    email: "ines.calder@example.com",
    phone: "555 0142",
    resume: `Ines Calder, Tidewell Energy.pdf, ${PDF.length} bytes`,
    website: "https://ines-calder.example",
    authorized: "Yes",
    shift: "Yes",
  });
  const onCall = { question: "Can you be on call one week in eight?", answer: "Yes" };
  expect(heard).toContainEqual({ type: "learned", jobId: "tidewell", ...onCall, version });

  await panel.getByRole("button", { name: "I sent it" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Written down as sent");
  expect(heard.at(-1)).toEqual({ type: "sent", jobId: "tidewell", version });
  expect(heard.filter((q) => q.type === "filled")).toHaveLength(1);
});

test("asks whether it went through when the form is gone", async () => {
  const [page, panel] = await open("https://jobs.ashbyhq.com/orchard/1/application");
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Over to you");
  await expect(panel.getByText("Gender")).toBeVisible();
  const sent = await submit(page);
  expect(sent).toMatchObject({ name: "Ines Calder", authorized: "Yes", visa: "No" });
  expect(sent).not.toHaveProperty("gender");

  // The panel looks again when the person comes back to the tab.
  await page.bringToFront();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Did it go through?");
});

test("leaves what the person typed, and their private questions, alone", async () => {
  const [page, panel] = await open("https://jobs.lever.co/kestrel/1/apply");
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Over to you");
  expect(await submit(page)).toEqual({
    resume: "Ines Calder, Tidewell Energy.pdf",
    name: "Ines Calder",
    email: "ines.calder@example.com",
    phone: "555 0199",
    visa: "0",
    race: "",
  });
});

test("an answer for this time only is not remembered, and never goes into another job's form", async () => {
  const [page, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await panel.getByLabel("Can you be on call one week in eight?").fill("Yes");
  await panel.getByLabel("Remember it for other forms").uncheck();
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Over to you");
  expect(heard.some((q) => q.type === "learned")).toBe(false);

  const first = reply;
  reply = async (question) => ({ ...(await first(question)), jobId: "another" });
  await page.goto("https://boards.greenhouse.io/ashgrove/jobs/2");
  await page.bringToFront();
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");
});

/** Adds text boxes to a stand-in form, as a form in another language would have them. */
const alsoAsk = (page: Page, labels: string[]) =>
  page.evaluate((added) => {
    for (const words of added) {
      const box = document.createElement(words === "Cover letter" ? "textarea" : "input");
      const input = Object.assign(box, { required: words.endsWith("✱") });
      const label = document.createElement("label");
      label.append(words, input);
      document.querySelector("form")!.append(label);
    }
  }, labels);

const UNREADABLE =
  "Applitari doesn’t know every word here. Answer only if it asks nothing private, or leave it for the page.";

test("asks me about a question it can't read, and remembers the answer only if I tick the box", async () => {
  const [page, panel] = await open("https://jobs.lever.co/kestrel/1/apply");
  await alsoAsk(page, ["Wohnort ✱", "Website de votre référent ✱", "Why Tidewell Energy? ✱"]);
  await alsoAsk(page, ["Spitzname", "Portfolio de clientes", "Cover letter"]);
  await panel.getByRole("button", { name: "Fill it in" }).click();

  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Three new questions");
  await expect(panel.getByText(UNREADABLE)).toHaveCount(2);
  const asked = (question: string) => panel.locator("form").filter({ hasText: question });
  const keep = (question: string) => asked(question).getByLabel("Remember it for other forms");
  await expect(keep("Wohnort")).not.toBeChecked();
  await expect(keep("Website de votre référent")).not.toBeChecked();
  await expect(keep("Why Tidewell Energy?")).toBeChecked();
  await expect(asked("Why Tidewell Energy?")).not.toContainText(UNREADABLE);
  await expect(panel.getByText("Spitzname")).toHaveCount(0);
  await expect(page.getByLabel("Website de votre référent")).toHaveValue("");
  await expect(page.getByLabel("Portfolio de clientes")).toHaveValue("");
  await expect(page.getByLabel("Cover letter")).toHaveValue("Hello, this is my letter.");
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/panel-unread.png`, fullPage: true });

  await asked("Wohnort").getByRole("textbox").fill("Portland");
  await keep("Wohnort").check();
  await asked("Wohnort").getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Two new questions");

  await asked("Website de votre référent").getByRole("textbox").fill("https://referee.example");
  await asked("Website de votre référent").getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");

  await expect(page.getByLabel("Wohnort")).toHaveValue("Portland");
  await expect(page.getByLabel("Website de votre référent")).toHaveValue("https://referee.example");
  expect(heard.filter((q) => q.type === "learned")).toEqual([
    { type: "learned", jobId: "tidewell", question: "Wohnort", answer: "Portland", sure: true, version },
  ]);
});

test("lets me say I sent it when I answered a new question on the page", async () => {
  const [page, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");
  await expect(panel.getByText("or answer on the page")).toBeVisible();
  await expect(panel.locator("main form + button")).toHaveText("I sent it");
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/panel-left.png` });

  await page.getByLabel("Can you be on call one week in eight?").fill("Yes");
  await panel.getByRole("button", { name: "I sent it" }).dblclick();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Written down as sent");
  expect(heard.filter((q) => q.type === "sent" && q.jobId === "tidewell")).toHaveLength(1);
  expect(heard.at(-1)).toEqual({ type: "sent", jobId: "tidewell", version });
});

test("keeps an unsaved question and what I typed in it until I save it", async () => {
  const [page, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
  await alsoAsk(page, ["Why Tidewell Energy? ✱"]);
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Two new questions");
  const asked = (question: string) => panel.locator("form").filter({ hasText: question });
  const why = asked("Why Tidewell Energy?");
  await why.getByRole("textbox").fill("The tide turbines");
  await why.getByLabel("Remember it for other forms").uncheck();

  await asked("on call").getByRole("textbox").fill("Yes");
  await asked("on call").getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");
  await expect(why.getByRole("textbox")).toHaveValue("The tide turbines");
  await expect(why.getByLabel("Remember it for other forms")).not.toBeChecked();

  // The panel looks again when the person comes back to the tab.
  const looks = () => heard.filter((q) => q.type === "page").length;
  const before = looks();
  await page.bringToFront();
  await expect.poll(looks).toBeGreaterThan(before);
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("One new question");
  await expect(why.getByRole("textbox")).toHaveValue("The tide turbines");

  // A reloaded page holds nothing, so the panel offers to fill it again.
  await page.reload();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Ready to fill this in");
  await alsoAsk(page, ["Why Tidewell Energy? ✱"]);
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(why.getByRole("textbox")).toHaveValue("The tide turbines");
});

test("finds a form that sits inside a company's own page", async () => {
  const worker = context.serviceWorkers()[0]!;
  const page = await context.newPage();
  await page.goto("https://careers.tidewell.example/backend");
  await page.frameLocator("iframe").getByLabel("Email *").waitFor();
  await page.bringToFront();
  const tab = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id,
  );
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/panel.html?tab=${tab}`);
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Ready to fill this in");
  expect(heard[0]?.url).toBe("https://boards.greenhouse.io/embed/job_app?for=tidewell&token=1");
});

test("does nothing before the person has said yes", async () => {
  reply = () => ({ state: "waiting", company: "Tidewell Energy" });
  const [page, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Waiting for your yes");
  await expect(panel.getByRole("button", { name: "Fill it in" })).toHaveCount(0);
  await expect(page.getByLabel("Email *")).toHaveValue("");
});

test("says why a job it knows can't be filled in", async () => {
  for (const [state, title] of [
    ["unprepared", "No résumé for this job yet"],
    ["skipped", "You skipped this job"],
    ["sent", "You already sent this one"],
  ]) {
    reply = () => ({ state, company: "Tidewell Energy" });
    const [, panel] = await open("https://boards.greenhouse.io/tidewell/jobs/1");
    await expect(panel.getByRole("heading", { level: 1 })).toHaveText(title!);
    await expect(panel.getByRole("button", { name: "Fill it in" })).toHaveCount(0);
  }
});

test("does nothing on a site it wasn't made for, and says when the key is wrong", async () => {
  const [page, panel] = await open("https://www.linkedin.com/jobs/1");
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("No form here that I know");
  await expect(page.getByLabel("Full name")).toHaveValue("");

  const [, other] = await open("https://boards.greenhouse.io/tidewell/jobs/1", "wrong");
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Connect to Applitari");
  await expect(other.getByText("That isn't the key Applitari has now.")).toBeVisible();
});

test("the app itself answers the extension: nothing before the yes, then the approved résumé and answers", async () => {
  const vite = await createVite({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true },
  });
  const load = <T>(path: string) => vite.ssrLoadModule(path) as Promise<T>;
  const { fakeNative } = await load<typeof import("../test/native")>("/test/native.ts");
  const { fillSample } = await load<typeof import("../src/sample/fill")>("/src/sample/fill.ts");
  const { approve } = await load<typeof import("../src/data/applications")>("/src/data/applications.ts");
  const { answerExtension } = await load<typeof import("../src/work/bridge")>("/src/work/bridge.ts");
  const { makePdf } = await load<typeof import("../src/screens/resume/download")>("/src/screens/resume/download.ts");
  const app = await fakeNative();
  await fillSample(app.db);
  const address = "https://boards.greenhouse.io/tidewell/jobs/1";
  await app.db.batch([{ sql: "update jobs set url = ? where id = 'tidewell'", params: [address] }]);
  reply = (question) => answerExtension(app, makePdf, question) as Promise<Reply>;
  const state = async () =>
    (await app.db.all<{ state: string }>("select state from applications where job_id = 'tidewell'"))[0]!.state;

  const [, early] = await open(address);
  await expect(early.getByRole("heading", { level: 1 })).toHaveText("Waiting for your yes");
  expect(await state()).toBe("ready");

  await approve(app, "tidewell");
  const [page, panel] = await open(address);
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await panel.getByLabel("Can you be on call one week in eight?").fill("Yes");
  await panel.getByRole("button", { name: "Fill it in" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Over to you");
  expect(await state()).toBe("filled");

  const sent = await submit(page);
  expect(sent).toMatchObject({ first: "Ines", last: "Calder", authorized: "Yes", shift: "Yes" });
  expect(sent).toHaveProperty("resume", expect.stringMatching(/^Ines Calder, Tidewell Energy\.pdf, \d{5,} bytes$/));
  await panel.getByRole("button", { name: "I sent it" }).click();
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Written down as sent");
  expect(await state()).toBe("sent");
  await vite.close();
});
