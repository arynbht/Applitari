import { expect, test, type Page } from "@playwright/test";
import { faultsOn, keyboardFaults } from "./accessibility";

const SCREENS = [
  "today",
  "start",
  "jobs",
  "jobs/tidewell",
  "applied",
  "sheet",
  "interview/fennick",
  "learn",
  "learn/Terraform",
  "proof",
  "versions",
  "resume/tidewell",
  "settings",
  "rules",
  "roles",
];

/** A screen and the button that opens a window over it. */
const WINDOWS: [screen: string, button: string][] = [
  ["today", "Where does 60% come from?"],
  ["today", "Read the answers"],
  ["jobs", "Paste a posting"],
  ["jobs", "Companies and country"],
  ["jobs", "See the 39"],
  ["jobs/tidewell", "Use another fact"],
  ["proof", "Read my résumé"],
  ["proof", "Add a place"],
  ["sheet", "Add one you sent yourself"],
  ["interview/fennick", "Add another"],
];

async function open(page: Page, screen: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/#/${screen}`);
  await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
  await page.waitForLoadState("networkidle");
}

for (const screen of SCREENS)
  test(`${screen} can be read and used without a mouse @phone`, async ({ page }) => {
    await open(page, screen);
    expect(await faultsOn(page)).toEqual([]);
    expect(await keyboardFaults(page)).toEqual([]);
  });

test("nothing is cut off at twice the size", async ({ page }) => {
  // What a laptop's window shows when the page is zoomed to 200%.
  await page.setViewportSize({ width: 683, height: 410 });
  for (const screen of SCREENS) {
    await open(page, screen);
    expect(await faultsOn(page), screen).toEqual([]);
    expect(await keyboardFaults(page), screen).toEqual([]);
  }
});

for (const [screen, name] of WINDOWS)
  test(`the window behind “${name}” on ${screen} takes the keyboard and gives it back`, async ({ page }) => {
    await open(page, screen);
    const button = page.getByRole("button", { name }).first();
    await button.press("Enter");
    const window = page.getByRole("dialog");
    await expect(window.locator(":focus")).toHaveCount(1);
    expect(await faultsOn(page)).toEqual([]);
    expect(await keyboardFaults(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(window).toHaveCount(0);
    await expect(button).toBeFocused();
  });

test("a link to another page reads out its headline, and names it in the browser", async ({ page }) => {
  await open(page, "today");
  await page.getByRole("link", { name: "Jobs", exact: true }).press("Enter");
  const headline = page.getByRole("heading", { level: 1 });
  await expect(headline).toContainText("Seven new jobs");
  await expect(headline).toBeFocused();
  await expect(page).toHaveTitle("Jobs, Applitari");
});

test("the keyboard goes on from where it was when a press takes its own button away", async ({ page }) => {
  await open(page, "jobs");
  await page.getByRole("button", { name: /^Show all \d+ companies$/ }).press("Enter");
  await page
    .getByRole("button", { name: /^Stop following/ })
    .first()
    .press("Enter");
  await expect(page.getByRole("region", { name: "Companies you follow" }).locator(":focus")).toHaveCount(1);
});
