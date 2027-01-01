import { describe, expect, test } from "vitest";
import { letterAround, letterOpening, letterParagraphs, tidyLetter, wornOutPhrase } from "./letter";

const job = { title: " Backend engineer ", company: "Tidewell Energy" };

test("a letter greets, says which job it is for, and ends with my name", () => {
  expect(letterAround(job, "Ines Calder", ["I moved ticket sales.", "It went well."])).toBe(
    [
      "Hello,",
      "I’m applying for the Backend engineer job at Tidewell Energy. I moved ticket sales.",
      "It went well.",
      "I’d be glad to talk it through.",
      "Best regards,\nInes Calder",
    ].join("\n\n"),
  );
});

test("without my name it ends at the sign-off", () => {
  expect(letterAround(job, "", ["I moved ticket sales."])).toMatch(/Best regards,$/);
});

test("pasted text keeps its paragraphs and lines, and nothing more", () => {
  expect(tidyLetter("\r\nHello,  \r\n\r\n\r\n\r\nI did it.\r\nIt worked.\n ")).toBe("Hello,\n\nI did it.\nIt worked.");
  expect(letterParagraphs("Hello,\n\nBest regards,\nInes")).toEqual([["Hello,"], ["Best regards,", "Ines"]]);
});

describe("a worn-out phrase", () => {
  test.each([
    ["I am passionate about boats.", "passionate"],
    ["I’m a self-starter.", "self-starter"],
    ["I have a proven track record.", "proven track record"],
    ["I’d be a Perfect Fit.", "Perfect Fit"],
  ])("is found in %j", (text, phrase) => expect(wornOutPhrase(text)).toBe(phrase));

  test.each(["I moved ticket sales off an old system.", "The fast page loads on a slow connection.", "It fits."])(
    "isn't in %j",
    (text) => expect(wornOutPhrase(text)).toBeNull(),
  );
});

describe("the letter's first sentence, when the posting has signs the résumé's font can't write", () => {
  test.each([
    ["🚀 Backend engineer", "Tidewell", "I’m applying for the Backend engineer job at Tidewell."],
    ["Backend 🚀🔥 engineer", "Tide✨well", "I’m applying for the Backend engineer job at Tidewell."],
    ["ソフトウェア", "Tidewell", "I’m applying for a job at Tidewell."],
    ["Engineer", "株式会社 Tide", "I’m applying for the Engineer job."],
    ["🚀", "✨", "I’m applying for this job."],
    ["Kỹ sư – “Level 3”", "Łódź & Söhne", "I’m applying for the Kỹ sư – “Level 3” job at Łódź & Söhne."],
  ])("names %j at %j without them", (title, company, sentence) =>
    expect(letterOpening({ title, company })).toBe(sentence),
  );

  // The database takes a number for the job's own only in the title's exact words.
  test("leaves out a title whose number would look like a claim of mine", () =>
    expect(letterOpening({ title: "🔥 $120k Engineer", company: "Tidewell" })).toBe(
      "I’m applying for a job at Tidewell.",
    ));
});
