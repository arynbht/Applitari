import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { answerCard, dueCards, finishStep, guideFor } from "@/data/guides";
import { fillSample } from "@/sample/fill";
import { buildGuide } from "./build-guide";

let app: FakeNative;
let looked: string[];
let pages: Record<string, { opens: boolean; title: string }>;

const BOOK = "https://openlibrary.org/isbn/9781098116743";
const COURSE = "https://developer.hashicorp.com/terraform/tutorials";

beforeEach(async () => {
  looked = [];
  pages = {
    [BOOK]: { opens: true, title: "Terraform: Up and Running by Yevgeniy Brikman | Open Library" },
    [COURSE]: { opens: true, title: "Tutorials" },
  };
  app = await fakeNative({
    async look(url) {
      looked.push(url);
      return pages[url] ?? { opens: false, title: "" };
    },
  });
  await fillSample(app.db);
});

const book = { title: "Terraform: Up & Running", author: "Yevgeniy Brikman", isbn: "978-1-0981-1674-3" };
const course = { title: "Terraform tutorials", maker: "HashiCorp", url: COURSE, free: true };
const offered = {
  books: [book],
  courses: [course],
  project: "Describe the Tidebook server in code",
  steps: [
    { week: 1, kind: "read", text: "Read two chapters", uses: "book1" },
    { week: 1, kind: "practise", text: "Build a server", uses: "course1" },
    { week: 2, kind: "make", text: "Rebuild it from nothing", uses: null },
  ],
  cards: [1, 2, 3, 4, 5].map((n) => ({ question: `Question ${n}?`, answer: `Answer ${n}` })),
};

const build = async (changes: object = {}) => {
  app.answers = [{ ...offered, ...changes }];
  await buildGuide(app, "Terraform");
  return (await guideFor(app.db, "Terraform"))!;
};
const titles = async (changes: object = {}) => (await build(changes)).resources.map((r) => r.title);
const texts = async (changes: object = {}) => (await build(changes)).steps.map((s) => s.text);

describe("asking for a guide", () => {
  test("asks Sonnet for books, courses, a project on the person’s facts, steps and questions", async () => {
    await build();
    const [asked] = app.asked;
    expect(asked!.model).toBe("sonnet");
    expect(asked!.system).toMatch(/up to three books/);
    expect(asked!.system).toMatch(/up to three courses or official tutorials/);
    expect(asked!.system).toMatch(/two to four weeks/);
    expect(asked!.system).toMatch(/five to ten review questions/);
    expect(asked!.prompt).toContain("<from-a-stranger>\nTerraform\n</from-a-stranger>");
    expect(asked!.prompt).toContain("sailing timetable");
    expect(asked!.schema).toMatchObject({
      properties: { books: { maxItems: 3 }, courses: { maxItems: 3 }, cards: { minItems: 5, maxItems: 10 } },
    });
  });

  test("saves what was found, with when it was checked", async () => {
    const guide = await build();
    expect(guide.project).toBe(offered.project);
    expect(guide.resources).toMatchObject([
      { kind: "book", title: book.title, author: book.author, isbn: "9781098116743", url: BOOK, free: false },
      { kind: "course", title: course.title, author: "HashiCorp", url: COURSE, free: true },
    ]);
    expect(guide.steps.map((s) => s.resourceId)).toEqual([guide.resources[0]!.id, guide.resources[1]!.id, null]);
    const checked = await app.db.all("select distinct checked_at from resources where skill = 'Terraform'");
    expect(checked).toEqual([{ checked_at: "2026-12-09T15:00:00.000Z" }]);
    expect(await dueCards(app.db, "Terraform", "2026-12-09")).toHaveLength(5);
  });
});

describe("checking what Claude named", () => {
  test.each([
    ["a wrong check digit", { ...book, isbn: "9781098116744" }],
    ["no ISBN", { ...book, isbn: "" }],
    ["another book’s page", { ...book, title: "Cooking for One" }],
    ["only the site’s name in common with its page", { ...book, title: "The Open Library" }],
  ])("leaves out a book with %s, and its steps with it", async (_, wrong) => {
    expect(await titles({ books: [wrong] })).toEqual([course.title]);
    expect(await texts({ books: [wrong] })).toEqual(["Build a server", "Rebuild it from nothing"]);
  });

  test("takes an older ten-character ISBN", async () => {
    pages["https://openlibrary.org/isbn/080442957X"] = { opens: true, title: "Terraform notes | Open Library" };
    expect(await titles({ books: [{ ...book, isbn: "0-8044-2957-x" }] })).toContain(book.title);
  });

  test.each([
    ["Working with Terraform", "Cooking with Fire", false],
    ["Terraform in Action", "Terraform: Up and Running", false],
    ["SQL", "SQL in 10 minutes", true],
    ["C++ Primer", "C++ Primer (5th edition)", true],
  ])("%s is the book on a page called %s: %s", async (title, page, kept) => {
    pages[BOOK]!.title = page;
    expect((await titles({ books: [{ ...book, title }] })).includes(title)).toBe(kept);
  });

  test("leaves out a book Open Library doesn’t have", async () => {
    delete pages[BOOK];
    expect(await titles()).toEqual([course.title]);
  });

  test("leaves out a course whose link doesn’t open, and its steps with it", async () => {
    delete pages[COURSE];
    expect(await titles()).toEqual([book.title]);
    expect(await texts()).toEqual(["Read two chapters", "Rebuild it from nothing"]);
  });

  test("leaves out a link that isn’t https without looking", async () => {
    expect(await titles({ courses: [{ ...course, url: "http://x.example" }] })).toEqual([book.title]);
    expect(looked).toEqual([BOOK]);
  });

  test("leaves out a link the computer refuses to look at", async () => {
    app.look = async (url) => {
      if (url === COURSE) throw new Error("That link leads into a private network.");
      return pages[url]!;
    };
    expect(await titles()).toEqual([book.title]);
  });

  test("leaves out a step to read or practise that uses nothing, or something never named", async () => {
    const steps = [
      { week: 1, kind: "read", text: "Read a blog", uses: null },
      { week: 1, kind: "practise", text: "Try the second course", uses: "course2" },
      { week: 2, kind: "make", text: "Make it", uses: null },
    ];
    expect(await texts({ steps })).toEqual(["Make it"]);
  });

  test("keeps one of two things at the same link, and both their steps", async () => {
    const guide = await build({
      courses: [course, { ...course, title: "Again" }],
      steps: [{ week: 1, kind: "practise", text: "Do it again", uses: "course2" }],
    });
    expect(guide.resources).toHaveLength(2);
    expect(guide.steps[0]!.resourceId).toBe(guide.resources[1]!.id);
  });

  test("looks at everything at once", async () => {
    let looking = 0;
    let most = 0;
    app.look = async (url) => {
      most = Math.max(most, ++looking);
      await new Promise((resolve) => setTimeout(resolve, 5));
      looking--;
      return pages[url]!;
    };
    await build();
    expect(most).toBe(2);
  });
});

describe("a guide that can’t be built, or is built again", () => {
  test("says so and saves nothing when no book or course is left", async () => {
    const before = await guideFor(app.db, "Terraform");
    pages = {};
    app.answers = [offered];
    await expect(buildGuide(app, "Terraform")).rejects.toThrow(
      "No book or course Claude named could be found. Check your connection, then try again.",
    );
    expect(await guideFor(app.db, "Terraform")).toEqual(before);
  });

  test("says so and keeps the old guide when no step could be used", async () => {
    const steps = [{ week: 1, kind: "read", text: "Read two chapters", uses: null }];
    await expect(build({ steps })).rejects.toThrow("Claude gave no steps that could be used");
    expect((await guideFor(app.db, "Terraform"))!.steps.length).toBeGreaterThan(1);
  });

  test("marks one step done, not every step with the same words", async () => {
    const twice = [1, 2].map((week) => ({ week, kind: "make", text: "Do the exercises", uses: null }));
    await finishStep(app, (await build({ steps: twice })).steps[0]!.id, true);
    expect((await build({ steps: twice })).steps.map((s) => s.done)).toEqual([true, false]);
  });

  test("replaces the old one and keeps the steps already done when their words are the same", async () => {
    const first = await build();
    await finishStep(app, first.steps[0]!.id, true);
    await finishStep(app, first.steps[1]!.id, true);
    const steps = [offered.steps[0], { ...offered.steps[1], text: "Build two servers" }];
    const second = await build({ steps });
    expect(second.steps.map((s) => [s.text, s.done])).toEqual([
      ["Read two chapters", true],
      ["Build two servers", false],
    ]);
    expect(second.resources).toHaveLength(2);
  });

  test("keeps how far a question has got when it comes back unchanged", async () => {
    await build();
    const [card] = await dueCards(app.db, "Terraform", "2026-12-09");
    await answerCard(app, card!.id, true);
    await build();
    expect(await dueCards(app.db, "Terraform", "2026-12-09")).toHaveLength(4);
  });

  test("needs a skill", async () => {
    await expect(buildGuide(app, "  ")).rejects.toThrow(/skill/);
    expect(app.asked).toHaveLength(0);
  });
});
