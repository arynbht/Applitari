import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { shown } from "@test/shown";
import { fillSample } from "@/sample/fill";
import { factsToDraftFrom } from "./answers";
import { approve, markSent, takeBack } from "./applications";
import { insert, update } from "./db";
import { allPlaces, retireFact, saveFact, savePlace } from "./facts";
import {
  goWithoutLetter,
  letterAsItGoes,
  letterFor,
  letterToSend,
  putLetterBack,
  saveLetterDraft,
  writeLetter,
} from "./letters";
import { eraseAll, exportAll, savePerson, savedPerson, saveUploadKind } from "./settings";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const JOB = "tidewell";
const DRAFT = "Hello, at Halden Ferries I cut a timetable’s load time by 60%.";

const letter = () => letterFor(app.db, JOB);
const state = async (id = JOB) =>
  (await app.db.all<{ state: string }>("select state from applications where job_id = ?", [id]))[0]!.state;
const drafted = async (text = DRAFT, factIds = ["timetable"]) =>
  saveLetterDraft(app.db, JOB, { text, factIds, from: await factsToDraftFrom(app.db), before: await letter() });
const fact = async (id: string) => (await allPlaces(app.db)).flatMap((p) => p.facts).find((f) => f.id === id)!;
const changeFact = async (id: string, text: string) => {
  const { placeId, skills } = await fact(id);
  await saveFact(app, { id, placeId, text, skills });
};

describe("my own words", () => {
  test("go along as I wrote them, whatever number they state", async () => {
    await writeLetter(app, JOB, "  I have 9 years of this.  ");
    expect(await letter()).toEqual({ text: "I have 9 years of this.", drafted: 0, leftOut: null, facts: [] });
    expect(await letterToSend(app.db, JOB)).toBe("I have 9 years of this.");
  });

  test("are mine once I change a draft, and still know the facts it started from", async () => {
    await drafted();
    await writeLetter(app, JOB, "Hello, I made it faster.");
    expect(await letter()).toMatchObject({ drafted: 0, facts: [expect.stringContaining("timetable")] });
  });

  test("written on a blank page lean on no fact", async () => {
    await drafted();
    await writeLetter(app, JOB, "Hello.", { afresh: true });
    expect(await letter()).toMatchObject({ drafted: 0, facts: [] });
  });

  test("a draft I save without a change is still a draft", async () => {
    await drafted();
    await writeLetter(app, JOB, DRAFT);
    expect(await letter()).toMatchObject({ drafted: 1, leftOut: null });
  });

  test.each([
    ["nothing", " \n ", "Write the letter first, or go without one."],
    ["a whole book", "word ".repeat(2000), "That is too long for a letter. Keep it to one page."],
  ])("can't be %s", async (_what, text, sentence) => {
    await expect(writeLetter(app, JOB, text)).rejects.toThrow(sentence);
    expect(await letter()).toBeNull();
  });
});

describe("going without one", () => {
  test("keeps the words, and putting it back sends them along again", async () => {
    await writeLetter(app, JOB, "Hello.");
    await goWithoutLetter(app.db, JOB);
    expect(await letterToSend(app.db, JOB)).toBeNull();
    expect(await letter()).toMatchObject({ text: "Hello.", leftOut: "you" });
    await putLetterBack(app.db, JOB);
    expect(await letterToSend(app.db, JOB)).toBe("Hello.");
  });
});

describe("a draft", () => {
  test.each([
    ["states a number its facts don't", "Hello, I cut it by 75%.", ["timetable"]],
    ["states a number of a fact it doesn't name", "Hello, I checked 200 examples.", ["timetable"]],
    ["names no fact", "Hello, I am kind.", []],
  ])("is refused by the database when it %s", async (_why, text, factIds) => {
    await expect(drafted(text, factIds)).rejects.toThrow("says something your facts don't");
    expect(await letter()).toBeNull();
  });

  test("is refused by the database when it leans on a fact I don't have", async () => {
    const made = insert("letters", { job_id: JOB, text: "Hello.", fact_ids: '["made-up"]', drafted: 1 });
    await expect(app.db.batch([made])).rejects.toThrow("says something your facts don't");
  });

  test("may say a number that is only in the job's title, the company or my name", async () => {
    await app.db.batch([update("jobs", { title: "Level 3 engineer", company: "Seven Mills" }, { id: JOB })]);
    await drafted("I’m applying for the Level 3 engineer job at Seven Mills. It loads 60% sooner.");
    expect((await letter())?.drafted).toBe(1);
  });

  test("never replaces words that were saved while it was being written", async () => {
    const [from, before] = [await factsToDraftFrom(app.db), await letter()];
    await writeLetter(app, JOB, "My own words.");
    const late = saveLetterDraft(app.db, JOB, { text: DRAFT, factIds: ["timetable"], from, before });
    await expect(late).rejects.toThrow("nothing was replaced");
    expect((await letter())?.text).toBe("My own words.");
  });

  test.each([
    ["its fact changed", () => changeFact("timetable", "Made 60% of the timetable pages load sooner.")],
    ["its fact was taken out", () => retireFact(app, "timetable")],
  ])("isn't saved when %s while it was being written", async (_why, change) => {
    const from = await factsToDraftFrom(app.db);
    await change();
    const late = saveLetterDraft(app.db, JOB, { text: DRAFT, factIds: ["timetable"], from, before: null });
    await expect(late).rejects.toThrow("your facts changed");
    expect(await letter()).toBeNull();
  });
});

describe("a sign the résumé's font can't write", () => {
  const refused = "The résumé font can’t write “🚀”. Take it out, or choose a Word file under “What it uploads”";

  test("is named when I save the letter, and the letter stays as it was", async () => {
    await writeLetter(app, JOB, "Hello.");
    await expect(writeLetter(app, JOB, "Hello 🚀")).rejects.toThrow(refused);
    expect((await letter())?.text).toBe("Hello.");
  });

  test("is fine in a Word file", async () => {
    await saveUploadKind(app.db, "docx");
    await writeLetter(app, JOB, "Hello 🚀");
    await approve(app, JOB);
    expect(await state()).toBe("approved");
  });

  test("keeps my yes back when it got in some other way", async () => {
    await saveUploadKind(app.db, "docx");
    await writeLetter(app, JOB, "Hello 🚀");
    await saveUploadKind(app.db, "pdf");
    await expect(approve(app, JOB)).rejects.toThrow("Your cover letter has “🚀”, which the résumé font can’t write.");
    expect(await state()).toBe("ready");
  });
});

describe("my yes", () => {
  test("covers the letter: nothing about it can change until I take the yes back", async () => {
    await writeLetter(app, JOB, "Hello.");
    await approve(app, JOB, { ...(await shown(app, JOB)), letter: "Hello." });
    const refused = "You already approved this application.";
    await expect(writeLetter(app, JOB, "Hello again.")).rejects.toThrow(refused);
    await expect(goWithoutLetter(app.db, JOB)).rejects.toThrow(refused);
    await expect(app.db.batch([{ sql: "delete from letters" }])).rejects.toThrow(refused);
    await takeBack(app, JOB);
    await writeLetter(app, JOB, "Hello again.");
    expect((await letter())?.text).toBe("Hello again.");
  });

  test("can't be followed by a first letter", async () => {
    await approve(app, JOB);
    await expect(writeLetter(app, JOB, "Hello.")).rejects.toThrow("You already approved this application.");
  });

  test("isn't taken for a letter I wasn't shown", async () => {
    await writeLetter(app, JOB, "Hello again.");
    for (const letter of ["Hello.", null]) {
      const yes = approve(app, JOB, { ...(await shown(app, JOB)), letter });
      await expect(yes).rejects.toThrow("The cover letter changed");
    }
    expect(await state()).toBe("ready");
  });
});

/** Only the letter leans on it: the résumé's own rules take a yes back too. */
const onlyInTheLetter = () =>
  app.db.batch([
    { sql: "delete from resume_lines where fact_id = 'timetable'" },
    { sql: "delete from application_answers where job_id = ?", params: [JOB] },
  ]);

describe("when something under the letter changes", () => {
  test.each([
    ["the fact's words", () => changeFact("timetable", "Made timetables load 40% sooner.")],
    ["the fact, which goes", () => retireFact(app, "timetable")],
    [
      "the place's name",
      async () => {
        const { id, kind, role, town, started, ended } = (await allPlaces(app.db)).find((p) => p.id === "halden")!;
        await savePlace(app, { id, kind, role, town, started, ended, name: "Halden Boats" });
      },
    ],
  ])("%s: the yes goes back and the letter stays behind, with its words", async (_what, change) => {
    await onlyInTheLetter();
    await drafted();
    await approve(app, JOB);
    await change();
    expect(await state()).toBe("ready");
    expect(await letter()).toMatchObject({ text: DRAFT, leftOut: "fact" });
    expect(await letterToSend(app.db, JOB)).toBeNull();
  });

  test("my name: the yes goes back and a letter signed with the old one stays behind, with its words", async () => {
    await writeLetter(app, JOB, "Hello,\n\nI made timetables.\n\nInes Calder");
    await approve(app, JOB);
    await savePerson(app, { ...(await savedPerson(app.db)), name: "Ines Moss" });
    expect(await state()).toBe("ready");
    expect(await letter()).toMatchObject({ text: "Hello,\n\nI made timetables.\n\nInes Calder", leftOut: "fact" });
  });

  test("my first name ever leaves a letter that couldn't have had one alone", async () => {
    await savePerson(app, { ...(await savedPerson(app.db)), name: "" });
    await writeLetter(app, JOB, "Hello.");
    await savePerson(app, { ...(await savedPerson(app.db)), name: "Ines Moss" });
    expect((await letter())?.leftOut).toBeNull();
  });

  test("a draft with a number that is no longer true can't be put back, and mine can", async () => {
    await drafted();
    await changeFact("timetable", "Made timetables load 40% sooner.");
    await expect(putLetterBack(app.db, JOB)).rejects.toThrow("says something your facts don't");
    await writeLetter(app, JOB, "Hello, I made timetables load 40% sooner.");
    expect(await letter()).toMatchObject({ drafted: 0, leftOut: null });
  });

  test("a skill taken off its fact takes the yes back", async () => {
    await onlyInTheLetter();
    await drafted();
    await approve(app, JOB);
    const { placeId, text } = await fact("timetable");
    await saveFact(app, { id: "timetable", placeId, text, skills: ["PostgreSQL"] });
    expect(await state()).toBe("ready");
    expect((await letter())?.leftOut).toBeNull();
  });

  test("a fact it doesn't lean on leaves it alone", async () => {
    await drafted();
    await changeFact("robot", "Built a robot.");
    expect((await letter())?.leftOut).toBeNull();
  });

  test("a letter that went out stays as it was sent, under the name I had then", async () => {
    await drafted();
    await approve(app, JOB);
    await markSent(app, JOB);
    await changeFact("timetable", "Made timetables load 40% sooner.");
    await savePerson(app, { ...(await savedPerson(app.db)), name: "Ines Moss" });
    const sent = await letterAsItGoes(app.db, JOB);
    expect(sent).toMatchObject({
      company: "Tidewell Energy",
      letter: { text: DRAFT, person: { name: "Ines Calder" } },
    });
  });
});

test("letters are in the copy of my data, and erased with the rest", async () => {
  await writeLetter(app, JOB, "Hello.");
  await approve(app, JOB);
  expect((await exportAll(app.db)).letters).toContainEqual(expect.objectContaining({ text: "Hello." }));
  await eraseAll(app.db);
  expect(await app.db.all("select 1 from letters")).toEqual([]);
});
