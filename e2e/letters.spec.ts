import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("a cover letter is written, approved and read again as it was sent @phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: /Tidewell/ }).click();
  await page.getByRole("link", { name: "Add one" }).click();
  await page.getByRole("button", { name: "Write it myself" }).click();
  await page.getByLabel("The letter").fill("Hello,\n\nI would like this job.\n\nInes Calder");
  await page.getByRole("button", { name: "Save the letter" }).click();
  await expect(page.getByText("In your own words.")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the letter for Word" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Ines Calder, Tidewell Energy, cover letter.docx");
  expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe("PK");

  await page.getByRole("link", { name: "Today" }).click();
  await page.getByRole("tab", { name: /Tidewell/ }).click();
  await expect(page.getByText(/^It sends your résumé for this job, your cover letter/)).toBeVisible();
  await page.getByRole("button", { name: "Approve and apply" }).click();
  await page.getByRole("button", { name: "I sent it" }).click();

  await page.getByRole("link", { name: "Applied" }).click();
  await page.getByText("Tidewell Energy").first().click();
  await page.getByRole("button", { name: "Read the letter" }).click();
  await expect(page.getByRole("dialog")).toContainText("I would like this job.");
});

const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const text = "Hello,\n\nI moved ticket sales off an old system.\n\nBest regards,\nInes Calder";

test("the extension puts an approved letter only in boxes meant for one, as text or a Word file", async ({ page }) => {
  await page.goto("about:blank");
  await page.setContent(`<form onsubmit="window.sent = true">
    <label>Resume/CV <input type="file" name="resume" /></label>
    <label>Cover letter <input type="file" name="letter" /></label>
    <label>Anything else <input type="file" name="other" /></label>
    <label>Cover letter or anything else you want to share <textarea></textarea></label>
    <label>Why did you write no cover letter? <textarea required></textarea></label>
    <label>Paste your cover letter here <textarea maxlength="20"></textarea></label>
    <label>Your cover letter <textarea>Typed by me</textarea></label>
    <button>Submit application</button>
  </form>`);
  await page.evaluate(() => {
    const onMessage = { addListener: (hear: unknown) => Object.assign(window, { hear }) };
    Object.defineProperty(window, "chrome", { value: { runtime: { onMessage } } });
  });
  for (const name of ["rules", "questions", "fill"]) await page.addScriptTag({ path: `extension/${name}.js` });
  const file = (name: string) => ({ name, data: btoa("PK") });
  const message = {
    type: "fill",
    person: { name: "Ines Calder", email: "", phone: "", place: "", links: [] },
    answers: {},
    file: file("Ines.docx"),
    letter: { text, file: file("Ines, cover letter.docx") },
  };
  const result = await page.evaluate(async (said) => {
    const { hear } = window as unknown as { hear: (said: unknown, from: null, reply: (r: unknown) => void) => void };
    return new Promise((done) => hear(said, null, done));
  }, message);
  expect(result).toMatchObject({
    filled: [
      { question: "Resume/CV", answer: "Ines.docx" },
      { question: "Cover letter", answer: "Ines, cover letter.docx" },
      { question: "Cover letter or anything else you want to share", answer: "The letter you approved" },
    ],
    asked: [{ question: "Why did you write no cover letter?" }],
    left: ["Anything else", "Paste your cover letter here", "Your cover letter"],
  });
  const boxes = await page.evaluate(() => [...document.querySelectorAll("textarea")].map((box) => box.value));
  expect(boxes).toEqual([text, "", "", "Typed by me"]);
  const files = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement>("input[type=file]")].map((box) => box.files?.[0]?.type),
  );
  expect(files).toEqual([WORD, WORD, undefined]);
  expect(await page.evaluate(() => "sent" in window)).toBe(false);
});
