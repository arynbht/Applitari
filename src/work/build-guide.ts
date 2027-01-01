import { z } from "zod";
import { insert, newId, type Statement } from "@/data/db";
import { saveGuide, type GuideDraft } from "@/data/guides";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";

const MOST_OF_A_KIND = 3;

const SYSTEM =
  "You write a short study guide that takes one person from not having a skill to being able to show it. " +
  "Name only things you are sure exist: up to three books, each with its title, author and ISBN; up to " +
  "three courses or official tutorials, each with its title, maker, https link and whether it is free; " +
  "a small project that builds on what this person's facts say they have done, in at most three short sentences; one-sentence steps over two to four " +
  "weeks, each to read, practise or make something; and five to ten review questions with their answers. " +
  "A step that reads or practises says which one book or course it uses, in uses: book1 is the first " +
  "book and course1 the first course. A step that makes something may leave uses null. Name no book, " +
  "course or website in the project, the questions or a step's text other than the one that step uses.";

const words = z.string().trim();
const said = words.min(1);

const PLACES_IN_A_LIST = [1, 2, 3];
const REFERENCES = ["book", "course"].flatMap((list) => PLACES_IN_A_LIST.map((n) => `${list}${n}`));

const answer = z.object({
  books: z.array(z.object({ title: said, author: words, isbn: words })).max(MOST_OF_A_KIND),
  courses: z.array(z.object({ title: said, maker: words, url: words, free: z.boolean() })).max(MOST_OF_A_KIND),
  project: said,
  steps: z.array(
    z.object({
      week: z.number().int().min(1).max(4),
      kind: z.enum(["read", "practise", "make"]),
      text: said,
      uses: z.enum(REFERENCES).nullable(),
    }),
  ),
  cards: z
    .array(z.object({ question: said, answer: said }))
    .min(5)
    .max(10),
});

type Offered = z.infer<typeof answer>;

/** A book or course that was looked up and found, under the name the steps call it. */
interface Found {
  reference: string;
  kind: "book" | "course";
  title: string;
  author: string;
  url: string;
  isbn: string;
  free: boolean;
}

/** Has Claude put together a guide for one skill, and saves what of it could be found. */
export async function buildGuide(native: Native, skill: string): Promise<void> {
  const name = skill.trim();
  if (!name) throw new Error("Say which skill the guide is for.");
  const offered = await askForGuide(native, name);
  const found = await lookUp(native, offered);
  if (found.length === 0)
    throw new Error("No book or course Claude named could be found. Check your connection, then try again.");
  const { writes, ids } = resourceWrites(native, name, found);
  const draft = draftFrom(offered, ids);
  if (draft.steps.length === 0) throw new Error("Claude gave no steps that could be used, so try again.");
  await saveGuide(native, name, draft, writes);
}

async function askForGuide(native: Native, skill: string): Promise<Offered> {
  const facts = await native.db.all<{ text: string; skills: string }>(
    "select text, (select coalesce(group_concat(skill, ', '), '') from fact_skills where fact_id = id) as skills " +
      "from facts where retired_at is null order by created_at, rowid",
  );
  return ask(native, {
    purpose: "Build a guide",
    model: "sonnet",
    system: SYSTEM,
    prompt: ["The skill:", fromAStranger(skill), "The facts:", JSON.stringify(facts)].join("\n"),
    answer,
  });
}

/** The books and courses that exist, looked up all at once. */
async function lookUp(native: Native, { books, courses }: Offered): Promise<Found[]> {
  const found = await Promise.all([
    ...books.map((book, i) => findBook(native, book, `book${i + 1}`)),
    ...courses.map((course, i) => findCourse(native, course, `course${i + 1}`)),
  ]);
  return found.filter((thing) => thing !== null);
}

/** A link the computer refuses to look at counts as one that doesn't open. */
async function opened(native: Native, url: string): Promise<{ title: string } | null> {
  const [seen] = await Promise.allSettled([native.look(url)]);
  return seen.status === "fulfilled" && seen.value.opens ? seen.value : null;
}

async function findBook(native: Native, book: Offered["books"][number], reference: string): Promise<Found | null> {
  const isbn = book.isbn.replace(/[\s-]/g, "").toUpperCase();
  if (!isIsbn(isbn)) return null;
  const url = `https://openlibrary.org/isbn/${isbn}`;
  const page = await opened(native, url);
  if (!page || !isTitleOf(page.title.replace(/\|\s*Open Library\s*$/i, ""), book.title)) return null;
  return { reference, kind: "book", title: book.title, author: book.author, url, isbn, free: false };
}

async function findCourse(
  native: Native,
  { title, maker, url, free }: Offered["courses"][number],
  reference: string,
): Promise<Found | null> {
  if (!url.startsWith("https://") || !(await opened(native, url))) return null;
  return { reference, kind: "course", title, author: maker, url, isbn: "", free };
}

/** Whether the last digit of an ISBN of ten or thirteen characters agrees with the others. */
function isIsbn(isbn: string): boolean {
  const digits = [...isbn].map((c) => (c === "X" ? 10 : Number(c)));
  if (/^\d{9}[\dX]$/.test(isbn)) return digits.reduce((sum, d, i) => sum + d * (10 - i), 0) % 11 === 0;
  if (/^\d{13}$/.test(isbn)) return digits.reduce((sum, d, i) => sum + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
  return false;
}

const LITTLE_WORDS = new Set("a an and by for from in into of on or the to up with your edition".split(" "));

/** Whether a page's title holds more than half the words of a book's, leaving out its subtitle. */
function isTitleOf(page: string, book: string): boolean {
  const wordsOf = (text: string) =>
    (text.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []).filter((w) => !LITTLE_WORDS.has(w));
  const onPage = new Set(wordsOf(page));
  const title = wordsOf(book.split(":")[0]!);
  return title.filter((word) => onPage.has(word)).length > title.length / 2;
}

/**
 * The writes that replace a skill's books and courses, and the id each reference now has. Two
 * things at one link are kept once.
 */
function resourceWrites({ now }: Native, skill: string, found: Found[]) {
  const at = now().toISOString();
  const byUrl = new Map<string, string>();
  const ids = new Map<string, string>();
  const writes: Statement[] = [{ sql: "delete from resources where skill = ?", params: [skill] }];
  for (const { reference, ...thing } of found) {
    let id = byUrl.get(thing.url);
    if (!id) {
      id = newId();
      byUrl.set(thing.url, id);
      writes.push(insert("resources", { ...thing, id, skill, checked_at: at }));
    }
    ids.set(reference, id);
  }
  return { writes, ids };
}

/** A step that reads or practises is only kept with the book or course it uses. */
function draftFrom({ project, steps, cards }: Offered, ids: Map<string, string>): GuideDraft {
  const kept = steps.flatMap(({ week, kind, text, uses }) => {
    const resourceId = uses === null ? null : ids.get(uses);
    if (resourceId === undefined || (resourceId === null && kind !== "make")) return [];
    return [{ week, kind, text, resourceId }];
  });
  return { project, steps: kept.sort((a, b) => a.week - b.week), cards };
}
