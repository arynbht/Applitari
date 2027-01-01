// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCallback, useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { answersFor, approve, markFilled, markSent } from "@/data/applications";
import { insert, update } from "@/data/db";
import { removeLine, resumeFor, rewordLine } from "@/data/resumes";
import { addSentYourself } from "@/data/sheet";
import { fillSample } from "@/sample/fill";
import { AppContext } from "@/ui/app-context";
import { ResumeScreen } from "./resume-screen";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
  // The installed app's security policy refuses every fetch of its own files.
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function InApp({ jobId }: { jobId: string }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  return (
    <AppContext value={{ native, version, changed }}>
      <ResumeScreen jobId={jobId} />
    </AppContext>
  );
}

const show = (jobId = "tidewell") => {
  render(<InApp jobId={jobId} />);
  return userEvent.setup();
};

const headline = () => screen.getByRole("heading", { level: 1 }).textContent.trim();
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const line = (words: RegExp) => screen.findByRole("button", { name: words });
const lines = async () => (await resumeFor(native.db, "tidewell"))!.places.flatMap((p) => p.lines);
const opened = () => within(screen.getByRole("group", { name: "Behind this line" }));

describe("reading the résumé", () => {
  test("names the job and counts the proven lines", async () => {
    show();
    await line(/timetable/);
    expect(headline()).toBe("Your résumé for Tidewell Energy. Four of ten lines are proven.");
  });

  test("reads in the order of the PDF, with my name on top and my skills last", async () => {
    show();
    await line(/timetable/);
    const page = screen.getByRole("article");
    expect(within(page).getByText("Ines Calder")).toBeTruthy();
    expect(within(page).getByText("code.example/ines", { exact: false })).toBeTruthy();
    expect(
      within(page)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["Work", "Projects", "Study", "Skills"]);
    expect(within(page).getByText("Software engineer. Portland, Maine. Jun 2023 to now")).toBeTruthy();
  });

  test("opens a line to my own words, how it stands and what I can do", async () => {
    const user = show();
    const timetable = await line(/timetable/);
    expect(timetable.getAttribute("aria-expanded")).toBe("false");
    await user.click(timetable);
    expect(opened().getByText(/Cut the time a sailing timetable/)).toBeTruthy();
    expect(opened().getByText("Your word")).toBeTruthy();
    expect(opened().getByRole("button", { name: "Change the words" })).toBeTruthy();
    expect(opened().getByRole("button", { name: "Leave it out" })).toBeTruthy();
  });

  test("lets me change a line's words", async () => {
    const user = show();
    await user.click(await line(/timetable/));
    await user.click(opened().getByRole("button", { name: "Change the words" }));
    const words = opened().getByRole("textbox", { name: "The line" });
    await user.clear(words);
    await user.type(words, "Made timetables load 60% faster.");
    await user.click(opened().getByRole("button", { name: "Save these words" }));
    expect(await line(/Made timetables load/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(opened().getByText(/Cut the time a sailing timetable/)).toBeTruthy();
  });

  test("says why a change is refused, and keeps what I typed", async () => {
    const user = show();
    await user.click(await line(/timetable/));
    await user.click(opened().getByRole("button", { name: "Change the words" }));
    const words = opened().getByRole<HTMLTextAreaElement>("textbox", { name: "The line" });
    await user.clear(words);
    await user.type(words, "Made them 90% faster.");
    await user.click(opened().getByRole("button", { name: "Save these words" }));
    expect((await opened().findByRole("alert")).textContent).toBe("That line states a number its fact doesn't have.");
    expect(words.value).toBe("Made them 90% faster.");
  });

  test("leaves a line out", async () => {
    const user = show();
    await user.click(await line(/timetable/));
    await user.click(opened().getByRole("button", { name: "Leave it out" }));
    await screen.findByText("Four of nine lines are proven.");
    expect(screen.queryByRole("button", { name: /timetable/ })).toBeNull();
    expect((await lines()).map((l) => l.factId)).not.toContain("timetable");
  });
});

describe("putting a line back", () => {
  const leftOut = () => within(screen.getByRole("region", { name: "Left out" }));

  test("shows nothing about left out lines when there are none", async () => {
    show();
    await line(/timetable/);
    expect(screen.queryByRole("heading", { name: "Left out" })).toBeNull();
  });

  test("lists what I left out, and puts it back with my words", async () => {
    await rewordLine(native.db, "tidewell-resume-timetable", "Made timetables load 60% faster.");
    const user = show();
    await user.click(await line(/Made timetables load/));
    await user.click(opened().getByRole("button", { name: "Leave it out" }));
    await screen.findByRole("heading", { name: "Left out" });
    expect(leftOut().getByText("Made timetables load 60% faster.")).toBeTruthy();

    await user.click(leftOut().getByRole("button", { name: "Put it back" }));
    expect(await line(/Made timetables load/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Left out" })).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("article"));
  });

  test("is still offered when every line is left out", async () => {
    const all = await lines();
    for (const own of all) await removeLine(native.db, own.id);
    const user = show();
    await screen.findByText(/Every line is left out/);
    const buttons = leftOut().getAllByRole("button", { name: "Put it back" });
    expect(buttons).toHaveLength(all.length);
    await user.click(buttons[0]!);
    await screen.findByText(/Its one line is proven|No line is proven yet/);
    expect(await lines()).toHaveLength(1);
  });

  test("says why when it can't be put back", async () => {
    await removeLine(native.db, "tidewell-resume-timetable");
    const user = show();
    await line(/robot/i);
    native.db.batch = () => Promise.reject(new Error("The disk is full."));
    await user.click(leftOut().getByRole("button", { name: "Put it back" }));
    expect((await leftOut().findByRole("alert")).textContent).toBe("The disk is full.");
  });
});

describe("wording it for the job", () => {
  test("says how many lines changed and how many kept their words", async () => {
    const user = show();
    await line(/timetable/);
    const timetable = (await lines()).find((l) => l.factId === "timetable")!;
    native.answers.push({ lines: [{ id: timetable.id, text: "Made sailing timetables load 60% faster." }] });
    await user.click(button("Word it for this job"));
    expect(await screen.findByText("One line changed. Nine kept their words.")).toBeTruthy();
    expect(await line(/Made sailing timetables/)).toBeTruthy();
  });

  test("says why when Claude can't be asked", async () => {
    const user = show();
    await line(/timetable/);
    native.answers.push(new Error("Claude didn’t answer. Try again."));
    await user.click(button("Word it for this job"));
    expect((await screen.findByRole("alert")).textContent).toBe("Claude didn’t answer. Try again.");
  });

  test("holds every change while Claude is writing", async () => {
    let finish = (_: unknown) => {};
    native.askClaude = () => new Promise((resolve) => (finish = resolve));
    const user = show();
    await user.click(await line(/timetable/));
    await user.click(button("Word it for this job"));
    await screen.findByText("Claude is wording your lines.");
    expect(button("Start again from my facts").disabled).toBe(true);
    expect(button("Leave it out").disabled).toBe(true);
    expect(button("Change the words").disabled).toBe(true);
    finish({ lines: [] });
    expect(await screen.findByText("No lines changed. All ten kept their words.")).toBeTruthy();
  });

  test("starts again from my facts", async () => {
    const user = show();
    await line(/timetable/);
    await native.db.batch([
      { sql: "delete from resume_lines where id = 'tidewell-resume-timetable'" },
      { sql: "delete from application_answers where job_id = 'tidewell'" },
    ]);
    await user.click(button("Start again from my facts"));
    expect(await line(/timetable/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await lines()).toHaveLength(10);
    // The saved answers come along, as they do the first time.
    const answers = await native.db.all("select 1 from application_answers where job_id = 'tidewell'");
    expect(answers.length).toBeGreaterThan(0);
  });

  const writeMyOwn = () =>
    native.db.batch([{ sql: "update resume_lines set text = 'My own words.' where id = 'tidewell-resume-timetable'" }]);
  const asked = () => within(screen.getByRole("dialog", { name: "Keep the lines you wrote?" }));

  test("asks first when I wrote a line, and words only the others", async () => {
    await writeMyOwn();
    const user = show();
    await line(/My own words/);
    await user.click(button("Word it for this job"));
    expect(native.asked).toEqual([]);
    native.answers.push({ lines: [] });
    await user.click(asked().getByRole("button", { name: "Word the other lines" }));
    expect(await screen.findByText("No lines changed. All ten kept their words.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(native.asked[0]!.prompt).not.toContain("tidewell-resume-timetable");
  });

  test("words every line when I choose that", async () => {
    await writeMyOwn();
    const user = show();
    await line(/My own words/);
    await user.click(button("Word it for this job"));
    native.answers.push({ lines: [{ id: "tidewell-resume-timetable", text: "Made timetables load 60% faster." }] });
    await user.click(asked().getByRole("button", { name: "Word every line" }));
    expect(await line(/Made timetables load/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("words nothing when I close the question", async () => {
    await writeMyOwn();
    const user = show();
    await line(/My own words/);
    await user.click(button("Word it for this job"));
    await user.click(asked().getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(native.asked).toEqual([]);
    expect((await lines()).map((l) => l.text)).toContain("My own words.");
  });

  test("doesn't offer to word the other lines when every line is mine", async () => {
    await native.db.batch([{ sql: "update resume_lines set text = 'My own words.'" }]);
    const user = show();
    await screen.findAllByRole("button", { name: /My own words/ });
    await user.click(button("Word it for this job"));
    expect(asked().getByRole("button", { name: "Word every line" })).toBeTruthy();
    expect(asked().queryByRole("button", { name: "Word the other lines" })).toBeNull();
    expect(native.asked).toEqual([]);
  });

  test("says to add a fact when there is none to start again from", async () => {
    await native.db.batch([{ sql: "update facts set retired_at = 'now'" }]);
    const user = show();
    await screen.findByRole("article");
    await user.click(button("Start again from my facts"));
    expect((await screen.findByRole("alert")).textContent).toBe("Add a fact in My proof first.");
  });

  test("asks before starting again would replace words that were changed", async () => {
    await native.db.batch([
      { sql: "update resume_lines set text = 'My own words.' where id = 'tidewell-resume-timetable'" },
    ]);
    const user = show();
    await line(/My own words/);
    await user.click(button("Start again from my facts"));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Keep these words" }));
    expect((await lines()).map((l) => l.text)).toContain("My own words.");

    await user.click(button("Start again from my facts"));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start again" }));
    expect(await line(/Cut the time a sailing timetable/)).toBeTruthy();
    expect((await lines()).map((l) => l.text)).not.toContain("My own words.");
  });
});

describe("downloading it", () => {
  test("saves a PDF named for me and the employer, and says where it went", async () => {
    native.saveFile = async (name, bytes) => {
      native.saved.push({ name, bytes });
      return `/home/ines/Downloads/${name}`;
    };
    const user = show();
    await line(/timetable/);
    await user.click(button("Download the PDF"));
    expect(await screen.findByText("Saved as /home/ines/Downloads/Ines Calder, Tidewell Energy.pdf.")).toBeTruthy();
    expect(native.saved).toHaveLength(1);
    expect(new TextDecoder().decode(native.saved[0]!.bytes.slice(0, 5))).toBe("%PDF-");
  });

  test("says why when the file can't be saved", async () => {
    native.saveFile = async () => {
      throw new Error("Downloads is full.");
    };
    const user = show();
    await line(/timetable/);
    await user.click(button("Download the PDF"));
    expect((await screen.findByRole("alert")).textContent).toBe("Downloads is full.");
  });
});

describe("before there is one, and after my yes", () => {
  test("offers to make one for a job without it", async () => {
    await native.db.batch([
      insert("jobs", { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" }),
    ]);
    const user = show("new");
    await user.click(await screen.findByRole("button", { name: "Make the résumé" }));
    expect(await screen.findByRole("article")).toBeTruthy();
    expect(headline()).toMatch(/^Your résumé for Larkfield\./);
  });

  test("brings my saved answers into the application when I make it here", async () => {
    await native.db.batch([
      insert("jobs", { id: "new", company: "Larkfield", title: "Engineer", posting: "Run AWS.", found_at: "now" }),
    ]);
    const user = show("new");
    await user.click(await screen.findByRole("button", { name: "Make the résumé" }));
    await screen.findByRole("article");
    const saved = await native.db.all("select key from saved_answers");
    expect(saved.length).toBeGreaterThan(0);
    expect(await answersFor(native, "new")).toHaveLength(saved.length);
  });

  test("says a job I applied to myself was sent outside Applitari, and offers no résumé", async () => {
    const id = await addSentYourself(native, {
      company: "Larkfield",
      title: "Engineer",
      sentOn: "2026-12-01",
      url: "",
      place: "",
      pay: "",
      posting: "",
    });
    show(id);
    expect(await screen.findByText(/You sent this one outside Applitari/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See the job" }).getAttribute("href")).toBe(`#/jobs/${id}`);
    expect(screen.queryByRole("button", { name: "Make the résumé" })).toBeNull();
  });

  test("says so when the job isn't there", async () => {
    show("gone");
    await waitFor(() => expect(headline()).toBe("That job isn’t here."));
    expect(screen.queryByRole("button", { name: "Make the résumé" })).toBeNull();
  });

  test.each(["approved", "filled"])("lets me take my yes back on the page once it is %s", async (state) => {
    await approve(native, "tidewell");
    if (state === "filled") await markFilled(native, "tidewell");
    const user = show();
    await user.click(await line(/timetable/));
    expect(screen.queryByText(/on Today/)).toBeNull();
    await user.click(button("Take the approval back"));
    expect(await screen.findByRole("button", { name: "Leave it out" })).toBeTruthy();
    expect(button("Change the words")).toBeTruthy();
    expect(button("Start again from my facts")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Take the approval back" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("article"));
  });

  test("changes nothing once I approved", async () => {
    await removeLine(native.db, "tidewell-resume-robot");
    await approve(native, "tidewell");
    const user = show();
    await user.click(await line(/timetable/));
    expect(screen.getByText(/You approved this résumé, so it can’t be changed/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Left out" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Put it back" })).toBeNull();
    expect(opened().getByText(/Cut the time a sailing timetable/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change the words" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Leave it out" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Word it for this job" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Start again from my facts" })).toBeNull();
    expect(button("Download the PDF")).toBeTruthy();
  });

  test("asks before words I wrote and then left out are lost", async () => {
    await rewordLine(native.db, "tidewell-resume-robot", "Built a robot.");
    await removeLine(native.db, "tidewell-resume-robot");
    const user = show();
    await user.click(await screen.findByRole("button", { name: "Start again from my facts" }));
    await user.click(button("Keep these words"));
    expect(screen.getByText("Built a robot.")).toBeTruthy();
  });

  test("doesn’t call today’s details the ones that were sent, when no copy was kept", async () => {
    await approve(native, "tidewell");
    await markSent(native, "tidewell");
    await native.db.batch([update("resumes", { sent: null }, { job_id: "tidewell" })]);
    show();
    expect(await screen.findByText(/^This application went out before Applitari kept a copy/)).toBeTruthy();
    expect(screen.queryByText(/stays as it was sent/)).toBeNull();
  });

  test("says a sent résumé stays as it was sent", async () => {
    await approve(native, "tidewell");
    await markSent(native, "tidewell");
    show();
    expect(await screen.findByText("This application went out, so the résumé stays as it was sent.")).toBeTruthy();
    expect(screen.queryByText(/Take the approval back/)).toBeNull();
  });
});
