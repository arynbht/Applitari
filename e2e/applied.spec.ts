import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("an answer is written down, and leads to getting ready for the talk @phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Applied" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Four of eight haven’t answered. Two want to talk.");
  await page.getByRole("button", { name: "They answered: Penrose Ferries" }).click();
  await page.getByLabel("Day of the interview").fill("2026-12-10");
  await page.getByLabel("Time").fill("15:00");
  await page.getByRole("button", { name: "Write it down" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Three want to talk.");

  await page.getByRole("link", { name: "Prepare: Penrose Ferries" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Penrose Ferries is tomorrow.");
  await page.getByRole("button", { name: /^Say it out loud What have you done/ }).click();
  await expect(page.getByRole("dialog")).toContainText("nothing is recorded");
  await page.getByRole("button", { name: "I said it" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("One of two answers is ready.");
});

test("a follow-up is written to copy, and saying it went out stops the reminder @phone", async ({ page }) => {
  await page.goto("/#/applied");
  await page.getByRole("button", { name: "Write a follow-up: Osier Library Trust" }).click();
  await expect(page.getByLabel("Your follow-up")).toHaveValue(/^Hello, I applied/);
  await page.getByRole("button", { name: "I followed up: Osier Library Trust" }).click();
  await expect(page.getByRole("button", { name: "Write a follow-up: Osier Library Trust" })).toHaveCount(0);
  await expect(page.getByText("You followed up on December 9.")).toBeVisible();
});

test("a filled form counts as sent only when I say so", async ({ page }) => {
  await page.goto("/#/applied");
  await expect(page.getByRole("button", { name: "Not sent yet 1" })).toBeVisible();
  await page.getByRole("button", { name: "I sent it: Corbin Medical" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Five of nine haven’t answered.");
});

test("a cell in the sheet is changed with only the keyboard", async ({ page }) => {
  await page.goto("/#/sheet");
  const cell = page.getByRole("button", { name: /what’s next for Larkspur/ });
  await cell.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ask Dana");
  await page.keyboard.press("Enter");
  await expect(cell).toBeFocused();
  await expect(cell).toHaveAccessibleName("Ask Dana Change what’s next for Larkspur Maps");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Nonsense");
  await page.keyboard.press("Escape");
  await expect(cell).toContainText("Ask Dana");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /pay and place for Larkspur/ })).toBeFocused();
});

test("a wide sheet scrolls by itself, and the page doesn't", async ({ page }) => {
  await page.goto("/#/sheet");
  for (const name of ["Show contact", "Show notes", "Show answers you gave"]) {
    await page.getByRole("button", { name }).click();
  }
  await expect(page.getByRole("columnheader", { name: /Answers you gave/ })).toBeAttached();
  const spill = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    const table = document.querySelector("table")!.parentElement!;
    return { page: scrollWidth - clientWidth, table: table.scrollWidth - table.clientWidth };
  });
  expect(spill.page).toBe(0);
  expect(spill.table).toBeGreaterThan(100);
});

test("the sheet downloads with its accents @phone", async ({ page }) => {
  await page.goto("/#/sheet");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Download/ }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toBe("applications-2026-12-09.csv");
  const bytes = await readFile(await saved.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(bytes.toString("utf8")).toContain("Résumé");
});

test("one I sent myself goes in the sheet, and asks for its posting before an interview @phone", async ({ page }) => {
  await page.goto("/#/sheet");
  await page.getByRole("button", { name: /^Add one/ }).click();
  await page.getByLabel("Company").fill("Vexley Tools");
  await page.getByLabel("Role").fill("Engineer");
  await page.getByRole("button", { name: "Add it", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nine applications sent.");
  await page.getByRole("link", { name: "Replies" }).click();
  await page.getByRole("button", { name: "They answered: Vexley Tools" }).click();
  await page.getByLabel("Day of the interview").fill("2026-12-11");
  await page.getByRole("button", { name: "Write it down" }).click();
  await page.getByRole("link", { name: "Prepare: Vexley Tools" }).click();
  await expect(page.getByRole("button", { name: "Add their posting" })).toBeVisible();
});
