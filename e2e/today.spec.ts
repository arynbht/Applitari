import { expect, test } from "@playwright/test";

test("a gap closes when it is explained and shown @phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: /Tidewell/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Tidewell Energy asks for five things. You have four.",
  );
  await page.getByRole("button", { name: "Where does 60% come from?" }).click();
  await page.getByLabel("How you know").fill("Page load times in our monitoring, before and after");
  await page.getByRole("button", { name: "Save" }).click();

  const row = page.getByRole("listitem").filter({ hasText: "Make slow queries fast" });
  await expect(row).toContainText("Your word");
  await row.getByRole("button", { name: "Add proof" }).click();
  await page.getByLabel("Link").fill("code.example/timetable");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Proven");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("nothing opens or goes out until it is approved, and a yes can be taken back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: /Tidewell/ }).click();
  await expect(page.getByRole("button", { name: "Open their form" })).toHaveCount(0);
  await page.getByRole("button", { name: "Approve and apply" }).click();
  await expect(page.getByRole("tab", { name: /Tidewell/ })).toContainText("Approved");
  await page.getByRole("button", { name: "Take it back" }).click();
  await expect(page.getByRole("button", { name: "Approve and apply" })).toBeVisible();
});

test("every screen fits its window @phone", async ({ page }) => {
  const screens = ["today", "jobs", "applied", "sheet", "interview/fennick", "learn", "learn/Terraform", "proof"];
  for (const screen of [
    ...screens,
    "resume/tidewell",
    "versions",
    "versions/web",
    "start/claude",
    "start/proof",
    "settings",
    "rules",
    "roles",
  ]) {
    await page.goto(`/#/${screen}`);
    await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
    const spill = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(spill, screen).toBeLessThanOrEqual(0);
  }
});
