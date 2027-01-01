// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { addAnswer, prepareAnswers, saveDraft } from "@/data/answers";
import { answersFor } from "@/data/applications";
import { insert } from "@/data/db";
import { retireFact } from "@/data/facts";
import { goWithoutLetter, letterToSend, writeLetter } from "@/data/letters";
import { resumeFor } from "@/data/resumes";
import type { Job } from "@/data/today";
import { fillSample } from "@/sample/fill";
import { fillLetters } from "@/sample/letters";
import { AppContext } from "@/ui/app-context";
import { Application } from "./application";

const larkfield: Job = {
  id: "new",
  company: "Larkfield",
  title: "Engineer",
  place: "",
  url: "",
  payMin: null,
  payMax: null,
  payCurrency: "USD",
  paySaid: "",
  publicList: null,
  state: null,
  asks: [],
};

const tidewell: Job = { ...larkfield, id: "tidewell", company: "Tidewell Energy", state: "ready" };

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  await fillLetters(native.db);
  await native.db.batch([
    insert("jobs", { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" }),
  ]);
  window.location.hash = "";
});
afterEach(cleanup);

test("makes the résumé and brings in my saved answers, then shows me the résumé", async () => {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={larkfield} next={() => {}} />
    </AppContext>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Make the résumé" }));
  await waitFor(() => expect(window.location.hash).toBe("#/resume/new"));
  expect((await resumeFor(native.db, "new"))!.places.length).toBeGreaterThan(0);
  const saved = await native.db.all("select key from saved_answers");
  expect(saved.length).toBeGreaterThan(0);
  expect(await answersFor(native, "new")).toHaveLength(saved.length);
});

test("a job from a public list says it opens their page, and promises no filled-in form", async () => {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application
        job={{ ...larkfield, state: "approved", publicList: "himalayas", url: "https://x.example" }}
        next={() => {}}
      />
    </AppContext>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Open their page" }));
  expect(native.opened).toEqual(["https://x.example"]);
  expect(screen.getByText(/The extension doesn’t fill anything in on Himalayas/)).toBeTruthy();
});

test("a job saved without a link offers my résumé and no form to open", async () => {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={{ ...tidewell, state: "approved" }} next={() => {}} />
    </AppContext>,
  );
  expect(screen.getByText(/saved this job without a link/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Open their form" })).toBeNull();
  expect(screen.getByRole("link", { name: "Open the résumé" }).getAttribute("href")).toBe("#/resume/tidewell");
  expect(screen.getByRole("button", { name: "I sent it" })).toBeTruthy();
});

test("a job on SmartRecruiters, whose form the extension doesn’t know, is sent on their own page too", async () => {
  const url = "https://jobs.smartrecruiters.com/TidewellEnergy/1-web-engineer";
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={{ ...larkfield, state: "approved", url }} next={() => {}} />
    </AppContext>,
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "Open their page" }));
  expect(native.opened).toEqual([url]);
  expect(screen.getByText(/The extension doesn’t fill anything in on SmartRecruiters/)).toBeTruthy();
});

test("an application with an empty résumé says so, leads to the résumé and can't be approved", async () => {
  await native.db.batch([{ sql: "delete from resume_lines where resume_id = 'tidewell-resume'" }]);
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={tidewell} next={() => {}} />
    </AppContext>,
  );
  expect(await screen.findByText(/Every line is left out/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open the résumé" }).getAttribute("href")).toBe("#/resume/tidewell");
  expect(screen.queryByRole("button", { name: "Approve and apply" })).toBeNull();
});

const noAnswers = () =>
  native.db.batch([
    { sql: "delete from application_answers where job_id = 'tidewell'" },
    { sql: "delete from saved_answers" },
  ]);

const savedFor = async (...questions: string[]) => {
  await native.db.batch(
    questions.map((key) => insert("saved_answers", { key, question: key, answer: "Yes", updated_at: "now" })),
  );
  await prepareAnswers(native, "tidewell");
};

async function whatItSends() {
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={tidewell} next={() => {}} />
    </AppContext>,
  );
  const approveButton = screen.getByRole<HTMLButtonElement>("button", { name: "Approve and apply" });
  await waitFor(() => expect(approveButton.disabled).toBe(false));
  return screen.getByText(/^It sends/).textContent;
}

test("before my yes, it names each kind of answer that goes out and how many", async () => {
  await noAnswers();
  await addAnswer(native, "tidewell", "Why wind?", "I like it.");
  await addAnswer(native, "tidewell", "Why us?", "You build turbines.");
  await savedFor("notice period");
  await saveDraft(native.db, "tidewell", { question: "What did you do?", answer: "Rotas.", factIds: ["timetable"] });

  expect(await whatItSends()).toContain(
    "It sends your résumé for this job, your details, two answers you wrote, one saved answer and one answer drafted from your facts.",
  );
});

test("before my yes, it names no kind of answer that isn’t there", async () => {
  await noAnswers();
  await savedFor("notice period", "start date");

  expect(await whatItSends()).toContain("It sends your résumé for this job, your details and two saved answers.");
});

test("with no answers, it sends my résumé for this job and my details", async () => {
  await noAnswers();

  expect(await whatItSends()).toContain("It sends your résumé for this job and your details.");
});

const palmetto: Job = { ...larkfield, id: "palmetto", company: "Palmetto Transit", state: "ready" };

const showPalmetto = () =>
  render(
    <AppContext value={{ native, version: 0, changed: () => {} }}>
      <Application job={palmetto} next={() => {}} />
    </AppContext>,
  );

test("before my yes, it says a cover letter goes along and shows it word for word", async () => {
  dialogsOpen();
  showPalmetto();
  await userEvent.setup().click(await screen.findByRole("button", { name: "Read the letter" }));
  expect(screen.getByText(/^It sends/).textContent).toContain("your résumé for this job, your cover letter, your");
  expect((await screen.findByText(/^Hello,/)).textContent).toBe(await letterToSend(native.db, "palmetto"));
});

test("before my yes, it says when no letter goes along, or why one stays behind", async () => {
  await goWithoutLetter(native.db, "palmetto");
  showPalmetto();
  expect((await screen.findByText(/^No cover letter goes along/)).textContent).toContain("Add one");
  expect(screen.getByRole("link", { name: "Add one" }).getAttribute("href")).toBe("#/resume/palmetto/letter");
  cleanup();
  await retireFact(native, "stock");
  showPalmetto();
  expect(await screen.findByText(/^Your cover letter stays behind/)).toBeTruthy();
});

test("doesn’t take my yes for a letter that changed since the page showed it", async () => {
  showPalmetto();
  await screen.findByRole("button", { name: "Read the letter" });
  await writeLetter(native, "palmetto", "Something else.");
  await userEvent.setup().click(screen.getByRole("button", { name: "Approve and apply" }));
  expect((await screen.findByRole("alert")).textContent).toContain("The cover letter changed");
});

test("doesn’t take my yes for an answer drafted since the page showed them, and then shows it", async () => {
  await noAnswers();
  const user = show(native, <Application job={tidewell} next={() => {}} />);
  const yes = screen.getByRole<HTMLButtonElement>("button", { name: "Approve and apply" });
  await waitFor(() => expect(yes.disabled).toBe(false));
  await saveDraft(native.db, "tidewell", { question: "Why us?", answer: "Boats.", factIds: ["timetable"] });
  await user.click(yes);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The answers changed since this page showed them. Read them, then approve.",
  );
  expect(await screen.findByText(/one answer drafted from your facts/)).toBeTruthy();
});
