import { expect, test } from "@playwright/test";

test("someone new is led from who they are to a Today that says the next step @phone", async ({ page }) => {
  await page.goto("/?first");
  const headline = page.getByRole("heading", { level: 1 });
  await expect(headline).toHaveText("First, who you are.");
  await page.getByLabel("Name").fill("Robin Vale");
  await page.getByLabel("Email").fill("robin@vale.example");
  await page.getByRole("button", { name: "Save and go on" }).click();

  await expect(headline).toHaveText("Claude does the reading.");
  await expect(page.getByText("claude.ai/install")).toBeVisible();
  await page.getByRole("button", { name: "Skip this for now" }).click();

  await expect(headline).toHaveText("What have you done?");
  await page.getByLabel("Where").fill("Larkspur Bakery");
  await page.getByLabel("One thing you did there").fill("Baked 200 loaves a day.");
  await page.getByRole("button", { name: "Add it" }).click();
  await page.getByRole("button", { name: "Go on" }).click();

  await expect(headline).toHaveText("What work do you want?");
  await page.getByLabel("Job titles").fill("baker");
  await page.getByRole("button", { name: "Save and go on" }).click();

  await expect(headline).toHaveText("Find a first job.");
  await page.getByRole("button", { name: "Finish later" }).click();
  await expect(headline).toHaveText("Next, set up Claude Code.");
  await page.getByRole("button", { name: "Hide this" }).click();
  await expect(headline).toHaveText("Nothing to decide today.");
});

test("a résumé starts from a version, which the keyboard can put in order @phone", async ({ page }) => {
  await page.goto("/#/versions");
  await page.getByRole("link", { name: "Backend and data" }).click();
  const up = page.getByRole("button", { name: "Move up: Runs the booking APIs" });
  await up.press("Enter");
  await expect(page.getByRole("listitem").first()).toContainText("booking APIs");
  await expect(up).toBeFocused();

  await page.goto("/#/resume/tidewell");
  await page.getByRole("button", { name: "Choose a version" }).click();
  await page.getByRole("button", { name: "Ask Claude which fits best" }).click();
  await expect(page.getByText("Claude suggests this one.")).toBeVisible();
  await page.getByRole("button", { name: "Start from Web and accessibility" }).click();
  await expect(page.getByText("Started from “Web and accessibility”.")).toBeVisible();
});
