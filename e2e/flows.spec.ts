import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("a job opens beside its posting, and another fact can answer an ask @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  await page.getByRole("button", { name: "Show them" }).click();
  await page.getByRole("link", { name: /Tidewell Energy/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Backend engineer at Tidewell Energy.");

  const ask = page.getByRole("listitem").filter({ hasText: "Terraform" });
  await expect(ask).toContainText("Not yet");
  await ask.getByRole("button", { name: "Use another fact" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /booking APIs/ })
    .click();
  await expect(ask).toContainText("Your word");
});

test("a résumé line can be reworded, but not past its fact @phone", async ({ page }) => {
  await page.goto("/#/resume/tidewell");
  await page.getByRole("button", { name: /sailing timetable/ }).click();
  await page.getByRole("button", { name: "Change the words" }).click();
  await page.getByLabel("The line").fill("Made timetables load 95% faster.");
  await page.getByRole("button", { name: "Save these words" }).click();
  await expect(page.getByRole("alert")).toContainText("a number its fact doesn't have");
  await page.getByLabel("The line").fill("Made timetables load 60% faster.");
  await page.getByRole("button", { name: "Save these words" }).click();
  await expect(page.getByRole("button", { name: /load 60% faster/ })).toBeVisible();
});

test("the résumé downloads as a PDF", async ({ page }) => {
  await page.goto("/#/resume/tidewell");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the PDF" }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toBe("Ines Calder, Tidewell Energy.pdf");
  expect((await readFile(await saved.path())).subarray(0, 5).toString()).toBe("%PDF-");
});

test("finishing a guide's project closes the gap in every job that asked @phone", async ({ page }) => {
  await page.goto("/#/learn");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Terraform comes first.");
  await page.getByRole("link", { name: "Open your guide" }).click();
  await page.getByRole("button", { name: "I finished the project" }).click();
  await page.getByLabel("What it is called").fill("Tidebook in code");
  await page.getByLabel("What you made, in one sentence").fill("Described the Tidebook server in Terraform.");
  await page.getByRole("button", { name: "Add it to my proof" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("The gap is closed.");

  await page.getByRole("link", { name: "Learn" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kubernetes comes first.");
  await page.getByRole("link", { name: "My proof" }).click();
  await expect(page.getByText("Described the Tidebook server in Terraform.")).toBeVisible();
});
