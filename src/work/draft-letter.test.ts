import { beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { factsToDraftFrom, knownSkills } from "@/data/answers";
import { approve } from "@/data/applications";
import { update } from "@/data/db";
import { letterFor, writeLetter } from "@/data/letters";
import { fillSample } from "@/sample/fill";
import { PALMETTO } from "@/sample/letters";
import { draftLetter, whatIsWrongWithLetter } from "./draft-letter";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const about = (text: string, facts: string[]) => ({ paragraphs: [{ text, facts }] });
const good = {
  paragraphs: [
    { text: "At Halden Ferries I kept both ticket systems in step.", facts: ["tickets"] },
    { text: "I also cut a timetable’s\nload time by 60%.", facts: ["timetable"] },
  ],
};
const letter = () => letterFor(app.db, "tidewell");

test("asks Sonnet, with the posting and the job's name marked as a stranger's", async () => {
  app.answers = [good];
  await draftLetter(app, "tidewell");
  const [asked] = app.asked;
  expect(asked!.model).toBe("sonnet");
  expect(asked!.prompt).toMatch(/^The posting:\n<from-a-stranger>\nBackend engineer at Tidewell Energy\n/);
  expect(asked!.prompt).toContain(
    "<from-a-stranger>\nI’m applying for the Backend engineer job at Tidewell Energy.\n</from-a-stranger>",
  );
  expect(asked!.prompt).toContain('"id":"timetable"');
});

test("saves a whole letter with the facts it leans on, and it goes along", async () => {
  app.answers = [good];
  await draftLetter(app, "tidewell");
  expect(await letter()).toEqual({
    text: [
      "Hello,",
      "I’m applying for the Backend engineer job at Tidewell Energy. At Halden Ferries I kept both ticket systems in step.",
      "I also cut a timetable’s load time by 60%.",
      "I’d be glad to talk it through.",
      "Best regards,\nInes Calder",
    ].join("\n\n"),
    drafted: 1,
    leftOut: null,
    facts: [expect.stringContaining("ticket sales"), expect.stringContaining("60%")],
  });
});

test.each([
  ["an unknown fact", about("I did it.", ["made-up"]), /isn't in the list/],
  ["a paragraph that leans on nothing", about("I am kind.", []), /named no fact/],
  ["a number its facts lack", about("I cut it by 75%.", ["timetable"]), /75%/],
  [
    "a number borrowed from another paragraph's fact",
    { paragraphs: [...good.paragraphs, { text: "I moved 60% of it.", facts: ["tickets"] }] },
    /60%/,
  ],
  ["a skill no named fact shows", about("I run Terraform daily.", ["timetable"]), /claims a skill/],
  ["a worn-out phrase", about("I am passionate about timetables.", ["timetable"]), /worn-out phrase "passionate"/],
  ["an exclamation mark", about("I made it fast!", ["timetable"]), /exclamation mark/],
  ["a second greeting", about("Dear team, I made it fast.", ["timetable"]), /own greeting/],
  [
    "too many words",
    { paragraphs: [1, 2].map(() => ({ text: "word ".repeat(100), facts: ["timetable"] })) },
    /over 170 words/,
  ],
])("asks once more, saying what was wrong, after %s", async (_why, wrong, said) => {
  app.answers = [wrong, good];
  await draftLetter(app, "tidewell");
  expect(app.asked).toHaveLength(2);
  expect(app.asked[1]!.prompt).toMatch(said);
  expect((await letter())?.text).toContain("both ticket systems");
});

test.each(["🚀 Backend engineer", "🔥 $120k engineer"])("a letter for %j can be approved as a PDF", async (title) => {
  await app.db.batch([update("jobs", { title }, { id: "tidewell" })]);
  app.answers = [good];
  await draftLetter(app, "tidewell");
  expect((await letter())!.text).not.toMatch(/\p{Extended_Pictographic}/u);
  await approve(app, "tidewell");
});

test("gives up after the second wrong answer, and leaves the letter as it was", async () => {
  app.answers = [good];
  await draftLetter(app, "tidewell");
  const before = await letter();
  const wrong = about("I cut it by 75%.", ["timetable"]);
  app.answers = [wrong, wrong];
  await expect(draftLetter(app, "tidewell")).rejects.toThrow(
    "Claude couldn’t draft this from your facts, so write the letter yourself.",
  );
  expect(await letter()).toEqual(before);
});

test("never replaces my own words unless I say so", async () => {
  await writeLetter(app, "tidewell", "My own words.");
  await expect(draftLetter(app, "tidewell")).rejects.toThrow("your words stay");
  expect(app.asked).toEqual([]);
  app.answers = [good];
  await draftLetter(app, "tidewell", { mineToo: true });
  expect((await letter())?.drafted).toBe(1);
});

test("a late draft never lands on words I saved or started while it was being written", async () => {
  app.askClaude = async () => {
    await writeLetter(app, "tidewell", "My own words.");
    return good;
  };
  await expect(draftLetter(app, "tidewell")).rejects.toThrow("nothing was replaced");
  expect((await letter())?.text).toBe("My own words.");

  app.askClaude = async () => good;
  const typing = draftLetter(app, "tidewell", { mineToo: true, stillWanted: () => false });
  await expect(typing).rejects.toThrow("You started writing while it was being drafted");
  expect((await letter())?.text).toBe("My own words.");
});

test.each([
  ["there is no application", "no-such-job", "Make the résumé first."],
  ["it is approved", "tidewell", "You already approved this application."],
])("asks nothing when %s", async (_why, jobId, sentence) => {
  await approve(app, "tidewell");
  await expect(draftLetter(app, jobId)).rejects.toThrow(sentence);
  expect(app.asked).toEqual([]);
});

test("the sample's letter passes the checks Claude's do", async () => {
  expect(whatIsWrongWithLetter(PALMETTO, await factsToDraftFrom(app.db), await knownSkills(app.db))).toBeNull();
});
