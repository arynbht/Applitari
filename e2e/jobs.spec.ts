import { expect, test } from "@playwright/test";

test("new jobs say what they ask of me, and one can be skipped and brought back @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  const headline = page.getByRole("heading", { level: 1 });
  await expect(headline).toHaveText("Seven new jobs since yesterday. Two ask for nothing you’re missing.");
  await page.getByRole("tab", { name: /Near Portland, 2 new/ }).click();
  await expect(page.getByRole("list", { name: "What Alder and Finch asks for" })).toContainText("GraphQL");
  await page.getByRole("button", { name: "Skip Alder and Finch" }).click();
  await expect(headline).toContainText("One new job since yesterday.");
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(headline).toContainText("Two new jobs since yesterday.");
});

test("a job from the list becomes a résumé @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  await page.getByRole("button", { name: "Make the résumé for Tansley Clinics" }).click();
  await expect(page).toHaveURL(/#\/resume\/tansley$/);
  await page.goBack();
  await expect(page.getByRole("link", { name: "See the résumé for Tansley Clinics" })).toBeVisible();
});

test("a job that doesn't add up says why in its own words, and its company can be hidden @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  await expect(page.getByText("Asks you to pay $85 for a background check")).toBeVisible();
  await page.getByRole("link", { name: "Read it: Ferrowby Staffing" }).click();
  await expect(page.getByRole("region", { name: "This one doesn’t add up" })).toContainText(
    "You will need to pay $85 for a background check before your first day.",
  );
  await page.getByRole("link", { name: "Back to all jobs" }).click();
  await page.getByRole("button", { name: "Hide Ferrowby Staffing" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Six new jobs");
  await page.getByRole("button", { name: "Companies and country" }).click();
  await expect(page.getByLabel("Companies never to show")).toHaveValue('"Ferrowby Staffing"');
});

test("a search can be added and removed with the keyboard, and what was left out can be read @phone", async ({
  page,
}) => {
  await page.goto("/#/jobs");
  await page.getByRole("button", { name: /^Add a search/ }).press("Enter");
  await page.keyboard.type("Boats");
  await page.keyboard.press("Tab");
  await page.keyboard.type("embedded");
  await page.getByLabel("Where", { exact: true }).selectOption({ label: "Anywhere" });
  await page.getByRole("button", { name: "Add it" }).press("Enter");
  const boats = page.getByRole("tab", { name: /^Boats, 1 new/ });
  await expect(boats).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Change Boats" }).click();
  await page.getByRole("button", { name: "Remove this search" }).click();
  await expect(boats).toHaveCount(0);

  await page.getByRole("button", { name: "See the 39" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(39);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a company on SmartRecruiters can be followed by its careers link @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  const companies = page.getByRole("region", { name: "Companies you follow" });
  await companies
    .getByLabel("Careers link")
    .fill("https://jobs.smartrecruiters.com/AbbotMills/744000012345678-engineer");
  await companies.getByRole("button", { name: "Follow", exact: true }).press("Enter");
  await expect(companies.getByRole("listitem").filter({ hasText: "AbbotMills" })).toContainText("Not checked yet.");
});

test("a double click on Stop following stops only that one, and it can be followed again @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  const companies = page.getByRole("region", { name: "Companies you follow" });
  const stop = companies.getByRole("button", { name: /^Stop following/ });
  await companies.getByRole("button", { name: /^Show all/ }).click();
  const before = await stop.count();
  await stop.nth(1).dblclick();
  await expect(companies.getByText(/^You stopped following/)).toBeVisible();
  await expect(stop).toHaveCount(before - 1);
  await companies.getByRole("button", { name: /^Follow it again/ }).click();
  await expect(stop).toHaveCount(before);
});

test("a pasted posting starts in the company box @phone", async ({ page }) => {
  await page.goto("/#/jobs");
  await page.getByRole("button", { name: "Paste a posting" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Company" })).toBeFocused();
});

test("the Jobs page and its windows fit their window @phone", async ({ page }) => {
  const spill = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.goto("/#/jobs");
  await page.getByRole("button", { name: "Show them" }).click();
  expect(await spill()).toBeLessThanOrEqual(0);
  await page.goto("/#/jobs/ferrowby");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ferrowby Staffing");
  expect(await spill()).toBeLessThanOrEqual(0);
});
