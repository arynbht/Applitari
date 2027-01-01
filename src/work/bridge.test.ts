import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { approve, markSent, skip, takeBack } from "@/data/applications";
import { savedAnswers } from "@/data/answers";
import { insert, update } from "@/data/db";
import { goWithoutLetter, writeLetter } from "@/data/letters";
import { resumeFor } from "@/data/resumes";
import { saveUploadKind } from "@/data/settings";
import { PRIVATE_QUESTION, UNSURE_QUESTION } from "@/domain/questions";
import type { Paper } from "@/domain/letter";
import { fillSample } from "@/sample/fill";
import { answerExtension, heardExtension } from "./bridge";
import { EXTENSION_VERSION } from "./extension-version";

let app: FakeNative;
let printed: Paper[];
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  printed = [];
});

/** Longer than one call can take as separate arguments. */
const PDF = Uint8Array.from({ length: 300_000 }, (_, i) => i % 256);

/** Asks exactly this, with whatever mark it has or lacks. */
const sayAsIs = (question: unknown) =>
  answerExtension(
    app,
    async (paper) => {
      printed.push(paper);
      return PDF;
    },
    question,
  );
/** Asks as the extension saved from this app does. */
const say = (question: object) => sayAsIs({ version: EXTENSION_VERSION, ...question });
const page = (url: string) => say({ type: "page", url });
const stateOf = async (jobId: string) =>
  (await app.db.all<{ state: string }>("select state from applications where job_id = ?", [jobId]))[0]?.state;

const at = "2026-12-09T11:00:00Z";

async function follow(kind: "greenhouse" | "lever" | "ashby") {
  await app.db.batch([insert("boards", { id: kind, kind, token: "tidewell", company: "Tidewell", created_at: at })]);
}

/** A second job with an approved application, found on a followed board when `more` says so. */
async function approvedJob(
  id: string,
  url: string,
  more: { board_id?: string; source_id?: string; public_list?: string } = {},
) {
  await app.db.batch([
    insert("jobs", { id, url, company: "Tidewell", title: "Engineer", posting: "Engineer", found_at: at, ...more }),
    insert("resumes", { id: `${id}-resume`, job_id: id, created_at: at }),
    {
      sql: `insert into resume_lines (id, resume_id, fact_id, position, text)
        select ?, ?, id, 1, text from facts where id = 'booking'`,
      params: [`${id}-line`, `${id}-resume`],
    },
    insert("applications", { job_id: id, resume_id: `${id}-resume` }),
  ]);
  await approve(app, id);
}

describe("a page's reply", () => {
  test("says there is nothing for a job Applitari doesn't have", async () => {
    expect(await page("https://jobs.example/unheard-of")).toEqual({ state: "none" });
  });

  test("says a job with no application yet has no résumé, and holds only the company", async () => {
    await app.db.batch([
      insert("jobs", {
        id: "bare",
        url: "https://jobs.example/bare",
        company: "Tidewell",
        title: "Engineer",
        posting: "Engineer",
        found_at: at,
      }),
    ]);
    expect(await page("https://jobs.example/bare")).toEqual({ state: "unprepared", company: "Tidewell" });
    expect(printed).toEqual([]);
  });

  test("before the yes, holds only the company, with no name, answer or file", async () => {
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "waiting", company: "Tidewell Energy" });
    expect(printed).toEqual([]);
  });

  test("never takes a job from a public list for one on a board, though its own words say so", async () => {
    await follow("greenhouse");
    await approvedJob("listed", "https://himalayas.app/companies/tidewell/jobs/1?utm_source=api", {
      public_list: "himalayas",
      source_id: "1",
    });
    expect(await page("https://boards.greenhouse.io/tidewell/jobs/1")).toEqual({ state: "none" });
    expect(await page("https://boards.greenhouse.io/himalayas/jobs/1")).toEqual({ state: "none" });
  });

  test("after the yes, holds what was approved and the résumé as base64", async () => {
    await approve(app, "tidewell");
    const reply = await page("https://jobs.example/tidewell");
    expect(reply).toMatchObject({
      state: "approved",
      jobId: "tidewell",
      company: "Tidewell Energy",
      title: "Backend engineer",
      person: { name: "Ines Calder", email: "ines.calder@example.com", phone: "555 0142" },
      answers: { "when can you start": "Four weeks after an offer" },
      file: { name: "Ines Calder, Tidewell Energy.pdf", data: Buffer.from(PDF).toString("base64") },
    });
    expect(printed).toEqual([await resumeFor(app.db, "tidewell")]);
  });

  test("holds the cover letter only when one goes along, as text and as a file", async () => {
    await writeLetter(app, "tidewell", "Hello.");
    await approve(app, "tidewell");
    expect(await page("https://jobs.example/tidewell")).toMatchObject({
      letter: { text: "Hello.", file: { name: "Ines Calder, Tidewell Energy, cover letter.pdf" } },
    });
    expect(printed[1]).toMatchObject({ text: "Hello.", person: { name: "Ines Calder" } });

    await takeBack(app, "tidewell");
    await goWithoutLetter(app.db, "tidewell");
    await approve(app, "tidewell");
    expect(await page("https://jobs.example/tidewell")).not.toHaveProperty("letter");
  });

  test("holds Word files once I choose Word", async () => {
    await saveUploadKind(app.db, "docx");
    await writeLetter(app, "tidewell", "Hello.");
    await approve(app, "tidewell");
    const reply = (await page("https://jobs.example/tidewell")) as Record<"file", { name: string; data: string }> & {
      letter: { file: { name: string; data: string } };
    };
    expect(reply.file.name).toBe("Ines Calder, Tidewell Energy.docx");
    expect(reply.letter.file.name).toBe("Ines Calder, Tidewell Energy, cover letter.docx");
    for (const { data } of [reply.file, reply.letter.file]) expect(atob(data).slice(0, 2)).toBe("PK");
    expect(printed).toEqual([]);
  });

  test("an answer saved after the yes is not part of what was approved", async () => {
    await approve(app, "tidewell");
    await say({ type: "learned", question: "Can you be on call?", answer: "Yes" });
    const reply = (await page("https://jobs.example/tidewell")) as { answers: Record<string, string> };
    expect(reply.answers).not.toHaveProperty("can you be on call");
  });

  test("a job already filled in can be filled again after a reload", async () => {
    await approve(app, "tidewell");
    await say({ type: "filled", jobId: "tidewell" });
    expect(await page("https://jobs.example/tidewell")).toMatchObject({ state: "approved", jobId: "tidewell" });
  });

  test("a job that was sent is not filled in again, and holds only the company", async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "sent", company: "Tidewell Energy" });
    expect(printed).toEqual([]);
  });

  test.each(["heard", "interview", "offer", "rejected"])("a job at '%s' still counts as sent", async (state) => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    await app.db.batch([update("applications", { state }, { job_id: "tidewell" })]);
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "sent", company: "Tidewell Energy" });
  });

  test("a skipped job is never filled in, and holds only the company", async () => {
    await approve(app, "tidewell");
    await skip(app, "tidewell");
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "skipped", company: "Tidewell Energy" });
    expect(printed).toEqual([]);
  });

  test("a job sent and then skipped is still said to be sent", async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    await skip(app, "tidewell");
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "sent", company: "Tidewell Energy" });
  });

  test("an approved application wins over a waiting one for the same address", async () => {
    await approvedJob("again", "https://jobs.example/tidewell");
    expect(await page("https://jobs.example/tidewell")).toMatchObject({ state: "approved", jobId: "again" });
  });

  test.each(["sent", "skipped"])("a waiting application wins over a %s one for the same address", async (gone) => {
    await approvedJob("gone", "https://jobs.example/tidewell");
    await (gone === "sent" ? markSent : skip)(app, "gone");
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "waiting", company: "Tidewell Energy" });
  });
});

describe("a job whose posting has closed", () => {
  const close = (id: string) => app.db.batch([update("jobs", { closed_at: at }, { id })]);

  test.each(["waiting", "unprepared", "skipped"])("is said to be closed when it is %s", async (state) => {
    if (state === "unprepared") await app.db.batch([{ sql: "delete from applications where job_id = 'tidewell'" }]);
    if (state === "skipped") await skip(app, "tidewell");
    await close("tidewell");
    expect(await page("https://jobs.example/tidewell")).toEqual({ state, company: "Tidewell Energy", closed: true });
    expect(printed).toEqual([]);
  });

  test("is still said to be sent, and closed", async () => {
    await approve(app, "tidewell");
    await markSent(app, "tidewell");
    await close("tidewell");
    expect(await page("https://jobs.example/tidewell")).toEqual({
      state: "sent",
      company: "Tidewell Energy",
      closed: true,
    });
  });

  test("can still be filled in after my yes, and the reply says it closed", async () => {
    await approve(app, "tidewell");
    await close("tidewell");
    expect(await page("https://jobs.example/tidewell")).toMatchObject({
      state: "approved",
      jobId: "tidewell",
      closed: true,
    });
  });

  test("gives way to the same job pasted again", async () => {
    await close("tidewell");
    await app.db.batch([
      insert("jobs", {
        id: "pasted-again",
        url: "https://jobs.example/tidewell",
        company: "Tidewell",
        title: "Engineer",
        posting: "Engineer",
        found_at: at,
      }),
    ]);
    expect(await page("https://jobs.example/tidewell")).toEqual({ state: "unprepared", company: "Tidewell" });
  });
});

describe("matching an address", () => {
  test.each([
    "https://jobs.example/tidewell?utm_source=mail",
    "https://jobs.example/tidewell/",
    "https://jobs.example/tidewell/apply",
    "https://jobs.example/tidewell/application?step=1",
  ])("%s is the same job", async (url) => {
    expect(await page(url)).toMatchObject({ state: "waiting" });
  });

  test.each([
    "https://other.example/tidewell",
    "https://jobs.example/tidewell/team",
    "https://jobs.example/tidewell-energy",
    "https://jobs.example/",
  ])("%s is not", async (url) => {
    expect(await page(url)).toEqual({ state: "none" });
  });

  test("on a company's own site, the job's number in the address tells jobs apart", async () => {
    await approvedJob("one", "https://careers.tidewell.example/jobs?gh_jid=1");
    expect(await page("https://careers.tidewell.example/jobs?gh_jid=1&utm=x")).toMatchObject({ jobId: "one" });
    expect(await page("https://careers.tidewell.example/jobs?gh_jid=2")).toEqual({ state: "none" });
  });

  test("a link saved without that number matches whatever the query says", async () => {
    expect(await page("https://jobs.example/tidewell?gh_jid=9")).toMatchObject({ state: "waiting" });
  });

  test.each([
    "https://boards.greenhouse.io/tidewell/jobs/123",
    "https://job-boards.greenhouse.io/tidewell/jobs/123?gh_src=abc",
    "https://boards.greenhouse.io/embed/job_app?for=tidewell&token=123",
    "https://job-boards.greenhouse.io/embed/job_app?token=123&for=Tidewell",
  ])("%s is the Greenhouse posting found on the company's own site", async (url) => {
    await follow("greenhouse");
    await approvedJob("gh", "https://careers.tidewell.example/jobs?gh_jid=123", {
      board_id: "greenhouse",
      source_id: "123",
    });
    expect(await page(url)).toMatchObject({ state: "approved", jobId: "gh" });
  });

  test.each([
    "https://boards.greenhouse.io/tidewell/jobs/124",
    "https://boards.eu.greenhouse.io/tidewell/jobs/123",
    "https://job-boards.eu.greenhouse.io/embed/job_app?for=tidewell&token=123",
    "https://forms.greenhouse.io/embed/job_app?for=tidewell&token=123",
    "https://boards.greenhouse.io/kestrel/jobs/123",
    "https://boards.greenhouse.io/embed/job_app?for=tidewell&token=124",
    "https://boards.greenhouse.io/embed/job_app?token=123",
    "https://boards.greenhouse.io/embed/job_app",
    "https://jobs.lever.co/tidewell/123",
  ])("%s is another job", async (url) => {
    await follow("greenhouse");
    await approvedJob("gh", "https://boards.greenhouse.io/tidewell/jobs/123", {
      board_id: "greenhouse",
      source_id: "123",
    });
    expect(await page(url)).toEqual({ state: "none" });
  });

  test.each([
    ["https://boards.greenhouse.io/tidewell/jobs/123", "https://job-boards.greenhouse.io/tidewell/jobs/123"],
    ["https://jobs.lever.co/tidewell/abc", "https://jobs.lever.co/tidewell/abc/apply"],
    ["https://jobs.ashbyhq.com/tidewell/xyz", "https://jobs.ashbyhq.com/tidewell/xyz/application"],
  ])("a pasted link %s matches its form at %s", async (saved, form) => {
    await approvedJob("pasted", saved);
    expect(await page(form)).toMatchObject({ jobId: "pasted" });
  });

  test.each([
    ["lever", "https://jobs.lever.co/tidewell/abc/apply", "https://jobs.lever.co/tidewell/abd/apply"],
    ["ashby", "https://jobs.ashbyhq.com/tidewell/abc/application", "https://jobs.ashbyhq.com/tidewell/abd/application"],
  ] as const)("a %s posting is matched by its board and id", async (kind, form, other) => {
    await follow(kind);
    await approvedJob(kind, "", { board_id: kind, source_id: "abc" });
    expect(await page(form)).toMatchObject({ jobId: kind });
    expect(await page(other)).toEqual({ state: "none" });
  });
});

describe("what the extension reports", () => {
  test("a new answer is saved for next time", async () => {
    expect(await say({ type: "learned", question: "Can you be on call?", answer: "Yes" })).toEqual({ ok: true });
    expect(await savedAnswers(app.db)).toContainEqual({
      key: "can you be on call",
      question: "Can you be on call?",
      answer: "Yes",
    });
  });

  test("the answer to a private question is refused", async () => {
    const before = await savedAnswers(app.db);
    await expect(say({ type: "learned", question: "Gender", answer: "x" })).rejects.toThrow(PRIVATE_QUESTION);
    expect(await savedAnswers(app.db)).toEqual(before);
  });

  test("the answer to a question it can't read is refused until I say it asks nothing private", async () => {
    const before = await savedAnswers(app.db);
    const learned = { type: "learned", question: "Wohnort", answer: "Portland" };
    await expect(say(learned)).rejects.toThrow(UNSURE_QUESTION);
    expect(await savedAnswers(app.db)).toEqual(before);
    expect(await say({ ...learned, sure: true })).toEqual({ ok: true });
    expect(await savedAnswers(app.db)).toContainEqual({ key: "wohnort", question: "Wohnort", answer: "Portland" });
  });

  test("saying it asks nothing private never gets a private question saved", async () => {
    const before = await savedAnswers(app.db);
    const learned = { type: "learned", question: "Gender", answer: "x", sure: true };
    await expect(say(learned)).rejects.toThrow(PRIVATE_QUESTION);
    expect(await savedAnswers(app.db)).toEqual(before);
  });

  test("an approved application is marked filled in, then sent", async () => {
    await approve(app, "tidewell");
    expect(await say({ type: "filled", jobId: "tidewell" })).toEqual({ ok: true });
    expect(await stateOf("tidewell")).toBe("filled");
    expect(await say({ type: "filled", jobId: "tidewell" })).toEqual({ ok: true });
    expect(await say({ type: "sent", jobId: "tidewell" })).toEqual({ ok: true });
    expect(await stateOf("tidewell")).toBe("sent");
  });

  test.each(["filled", "sent"])("'%s' does nothing before the yes", async (type) => {
    await expect(say({ type, jobId: "tidewell" })).rejects.toThrow("isn’t approved");
    expect(await stateOf("tidewell")).toBe("ready");
  });

  test.each(["filled", "sent"])("'%s' does nothing for a job that isn't there", async (type) => {
    await expect(say({ type, jobId: "made-up" })).rejects.toThrow("isn’t approved");
  });

  test("'sent' twice keeps the first time it went out", async () => {
    await approve(app, "tidewell");
    await say({ type: "sent", jobId: "tidewell" });
    await app.db.batch([update("applications", { sent_at: at }, { job_id: "tidewell" })]);
    await expect(say({ type: "sent", jobId: "tidewell" })).rejects.toThrow("isn’t approved");
    expect(await app.db.all("select sent_at from applications where job_id = 'tidewell'")).toEqual([{ sent_at: at }]);
  });
});

const OUT_OF_DATE =
  "Applitari was updated, so press “Save the extension” in its Settings, then the reload arrow on Applitari’s card in chrome://extensions.";

describe("an extension saved before Applitari was updated", () => {
  const asks = [
    { type: "page", url: "https://jobs.example/tidewell" },
    { type: "learned", question: "Can you be on call?", answer: "Yes" },
    { type: "filled", jobId: "tidewell" },
    { type: "sent", jobId: "tidewell" },
  ];

  test.each([...asks, ...asks.map((a) => ({ ...a, version: "an-old-mark" })), null, "page"])(
    "is told how to save it again, and nothing is done for %j",
    async (question) => {
      await approve(app, "tidewell");
      const before = await savedAnswers(app.db);
      expect(await sayAsIs(question)).toEqual({ problem: OUT_OF_DATE });
      expect(printed).toEqual([]);
      expect(await stateOf("tidewell")).toBe("approved");
      expect(await savedAnswers(app.db)).toEqual(before);
    },
  );

  const changes = async () => (await app.db.all<{ n: number }>("select total_changes() as n"))[0]!.n;

  test("the app keeps the mark it last heard, and writes it only when it changes", async () => {
    expect(await heardExtension(app)).toBeNull();
    await sayAsIs({ ...asks[0], version: "an-old-mark" });
    expect(await heardExtension(app)).toBe("an-old-mark");
    await sayAsIs(asks[0]);
    expect(await heardExtension(app)).toBe("");
    await page("https://jobs.example/unheard-of");
    expect(await heardExtension(app)).toBe(EXTENSION_VERSION);
    const written = await changes();
    await page("https://jobs.example/unheard-of");
    expect(await changes()).toBe(written);
  });
});

test.each([
  {},
  { type: "approve", jobId: "tidewell" },
  { type: "page" },
  { type: "page", url: "not an address" },
  { type: "page", url: "http://jobs.example/tidewell" },
  { type: "page", url: "https://jobs.example/tidewell", extra: true },
  { type: "learned", question: "Can you be on call?" },
  { type: "learned", question: "Can you be on call?", answer: "y".repeat(20_000) },
  { type: "learned", question: "Wohnort", answer: "Portland", sure: "yes" },
  { type: "filled", jobId: 1 },
  { type: "sent" },
])("a question shaped like %j is turned away and changes nothing", async (question) => {
  await approve(app, "tidewell");
  const before = await savedAnswers(app.db);
  expect(await say(question)).toEqual({
    problem: "Applitari didn’t understand the extension. Save it again from Settings.",
  });
  expect(await stateOf("tidewell")).toBe("approved");
  expect(await savedAnswers(app.db)).toEqual(before);
});
