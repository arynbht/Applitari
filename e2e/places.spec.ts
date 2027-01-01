import { expect, test } from "@playwright/test";

test("saying which country I am in changes how days and money are written, and which official sites I see @phone", async ({
  page,
}) => {
  await page.goto("/#/jobs");
  const official = page.getByRole("region", { name: "Official job sites" });
  await expect(official.getByRole("link", { name: "State job banks" })).toBeVisible();

  await page.goto("/#/settings");
  await page.getByLabel("Country you are in").selectOption({ label: "United Kingdom" });
  await page.getByRole("button", { name: "Save your details" }).click();
  await expect(page.getByText("Your details are saved.")).toBeVisible();

  // Within the app, since the sample starts again when the page is loaded.
  await page.evaluate(() => (location.hash = "#/jobs"));
  await expect(official.getByRole("link", { name: "Find a job" })).toBeVisible();
  await expect(official.getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Your searches" })).toContainText("from US$120k");

  await page.getByRole("button", { name: /^Add a search/ }).click();
  await page.getByLabel("Name").fill("Near Leeds");
  await page.getByLabel("Least pay a year").fill("£35,000 a year");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByRole("region", { name: "Your searches" })).toContainText("from £35k");
});
