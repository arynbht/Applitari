import { expect, test } from "@playwright/test";

test("an interview leads to getting ready for it, and a rule of mine puts a job first @phone", async ({ page }) => {
  await page.goto("/");
  const up = page.getByRole("list", { name: "Coming up" });
  await expect(up).toContainText("Fennick Health on Monday at 10 am");
  await up.getByRole("link", { name: "Prepare for Fennick Health" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fennick Health is on Monday.");

  await page.goto("/#/settings");
  await page.getByRole("link", { name: "See your rules" }).click();
  await page.getByRole("button", { name: "Add a rule" }).click();
  await page.getByLabel("When", { exact: true }).selectOption({ label: "A job is at a company I choose" });
  await page.getByLabel("The company").fill("Ashgrove");
  await page.getByLabel("Do", { exact: true }).selectOption({ label: "Put it first on Today" });
  await expect(page.getByText("Right now that is one job.")).toBeVisible();
  await page.getByRole("button", { name: "Add the rule" }).click();
  await page.getByRole("button", { name: "Run them now" }).click();
  await expect(page.getByText("One thing done.")).toBeVisible();
  await page.getByRole("link", { name: "Today" }).click();
  await expect(page.getByRole("tab").first()).toContainText("Ashgrove");
});

test("another kind of work becomes a search", async ({ page }) => {
  await page.goto("/#/jobs");
  await page.getByRole("link", { name: "See other kinds of work your proof would fit" }).click();
  await page.getByRole("button", { name: "Search for Support engineer" }).click();
  await expect(page.getByText("Support engineer is one of your searches now.")).toBeVisible();
  await page.getByRole("link", { name: "Back to all jobs" }).click();
  await expect(page.getByRole("tab", { name: /Support engineer/ })).toBeVisible();
});

test("Today keeps its main decision inside a laptop window with an interview above it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Coming up" })).toBeVisible();
  const yes = page.getByRole("button", { name: "Approve and apply" });
  await expect(yes).toBeInViewport({ ratio: 1 });
  // Another computer's fonts can make a line wrap, and most windows are lower than this one.
  const { y, height } = (await yes.boundingBox())!;
  expect(y + height).toBeLessThanOrEqual(760);
});
