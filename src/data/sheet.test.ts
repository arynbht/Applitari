import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { fillSample, fillSent } from "@/sample/fill";
import { sheetRows, sorted, type ColumnId } from "@/domain/sheet";
import { clockOf } from "@/domain/days";
import { insert } from "./db";
import { exportAll } from "./settings";
import { approve } from "./applications";
import { heardOn, letGo, noteFollowUp, recordReply, sentJobs } from "./sent";
import {
  addSentYourself,
  changeJob,
  givenAnswers,
  hiddenColumns,
  hideColumns,
  keep,
  keepPosting,
  setHeardOn,
  setSentOn,
  setStatus,
  takenDown,
} from "./sheet";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
  await fillSent(app.db);
});
const all = () => sentJobs(app.db, app.now());
const one = async (id: string) => (await all()).find((job) => job.jobId === id)!;
const typed = {
  company: "Vexley Tools",
  title: "Engineer",
  place: "",
  pay: "",
  url: "",
  sentOn: "2026-12-01",
  posting: "",
};

describe("what I keep beside an application", () => {
  test("is saved as it was written, one thing at a time", async () => {
    await keep(app, "penrose", { signInUrl: "jobs.penrose.example/me", signInAs: " ines " });
    await keep(app, "penrose", { contact: "Dana" });
    expect(await one("penrose")).toMatchObject({
      signInUrl: "https://jobs.penrose.example/me",
      signInAs: "ines",
      contact: "Dana",
    });
  });

  test.each([
    "Password: hunter2",
    "my pwd=abc",
    "the PIN is 1234",
    "passcode: 99",
    "password hunter2",
    "Password - hunter",
    "pw: hunter2",
  ])("never holds a password: %s", async (words) => {
    for (const field of ["notes", "contact", "signInAs", "next"] as const) {
      await expect(keep(app, "penrose", { [field]: words })).rejects.toThrow(/Passwords are never kept/);
    }
  });

  test("lets me write about passwords without one", async () => {
    for (const notes of [
      "Password is in my password manager.",
      "Password - kept at home",
      "Reset the password twice",
    ]) {
      await keep(app, "penrose", { notes });
      expect((await one("penrose")).notes).toBe(notes);
    }
  });

  test.each(["javascript:alert(1)", "https://me:secret@a.example", "not an address", "localhost"])(
    "refuses an address like %s",
    async (address) => {
      await expect(keep(app, "penrose", { signInUrl: address })).rejects.toThrow();
      await expect(keep(app, "penrose", { statusUrl: address })).rejects.toThrow();
      expect(await one("penrose")).toMatchObject({ signInUrl: "", statusUrl: "" });
    },
  );

  test("my own next step comes before the worked-out one, and empty gives that back", async () => {
    await keep(app, "larkspur", { next: "Ask Dana" });
    expect((await one("larkspur")).nextWritten).toBe("Ask Dana");
    await keep(app, "larkspur", { next: "" });
    expect((await one("larkspur")).nextWritten).toBe("");
  });
});

describe("putting right what the sheet says", () => {
  test("the job's own words", async () => {
    await changeJob(app, "penrose", { company: "Penrose", pay: "100k", place: "Bangor" });
    expect(await one("penrose")).toMatchObject({
      company: "Penrose",
      payMin: 100_000,
      payMax: 100_000,
      place: "Bangor",
    });
    await expect(changeJob(app, "penrose", { company: " " })).rejects.toThrow("Say which company");
    await expect(changeJob(app, "penrose", { pay: "plenty" })).rejects.toThrow("Write the pay like");
  });

  test("pay that isn't for a year keeps its words, and is in the download", async () => {
    await changeJob(app, "penrose", { pay: "€60 an hour" });
    const job = await one("penrose");
    expect(job).toMatchObject({ payMin: null, payMax: null, paySaid: "€60 an hour" });
    expect(sheetRows([job], clockOf(app.now()), [])[1]).toContain("€60 an hour");
    await changeJob(app, "penrose", { pay: "$1,200,000" });
    expect(await one("penrose")).toMatchObject({ payMax: 1_200_000, paySaid: "" });
    await changeJob(app, "penrose", { pay: "$1200k" });
    expect((await one("penrose")).payMax).toBe(1_200_000);
  });

  test("pay is in the money of the country the job is in, or of the one that was written", async () => {
    await changeJob(app, "penrose", { place: "Leeds, UK" });
    await changeJob(app, "penrose", { pay: "45k" });
    expect(await one("penrose")).toMatchObject({ payMax: 45_000, payCurrency: "GBP" });
    await changeJob(app, "penrose", { pay: "€50k" });
    expect(await one("penrose")).toMatchObject({ payMax: 50_000, payCurrency: "EUR" });
  });

  test("clearing the day they were last heard from doesn't undo what they said", async () => {
    await recordReply(app, "osier", "offer");
    await expect(setHeardOn(app, await one("osier"), "")).rejects.toThrow("change the status");
    expect((await one("osier")).state).toBe("offer");
    await setStatus(app, "osier", "heard");
    await setHeardOn(app, await one("osier"), "");
    expect(await one("osier")).toMatchObject({ state: "sent", heardOn: null });
  });

  test("the only day they answered can move later as well as earlier", async () => {
    const id = await addSentYourself(app, { ...typed, sentOn: "2026-11-01" });
    await setHeardOn(app, await one(id), "2026-11-02");
    await setHeardOn(app, await one(id), "2026-11-25");
    expect(await one(id)).toMatchObject({ answeredOn: "2026-11-25", heardOn: "2026-11-25" });
  });

  test("the day it went out, but not to after they answered or to a day that hasn't come", async () => {
    await setSentOn(app, "quill", "2026-11-20");
    expect((await one("quill")).sentOn).toBe("2026-11-20");
    await expect(setSentOn(app, "quill", "2026-12-01")).rejects.toThrow("They answered on November 30");
    await expect(setSentOn(app, "penrose", "2026-12-10")).rejects.toThrow("hasn’t come yet");
  });

  test("never marks something sent that wasn't", async () => {
    await setSentOn(app, "tidewell", "2026-12-01");
    await setStatus(app, "tidewell", "sent");
    await expect(setStatus(app, "tidewell", "heard")).rejects.toThrow();
    expect(await app.db.all("select state, sent_at from applications where job_id = 'tidewell'")).toEqual([
      { state: "ready", sent_at: null },
    ]);
  });

  test("a status set by mistake can be taken back", async () => {
    await setStatus(app, "penrose", "offer");
    expect(await one("penrose")).toMatchObject({ state: "offer", heardOn: "2026-12-09", answeredOn: "2026-12-09" });
    await setStatus(app, "penrose", "sent");
    expect(await one("penrose")).toMatchObject({ state: "sent", heardOn: null, answeredOn: null });
  });
});

describe("what they said", () => {
  test("keeps the day of the first answer when they say more", async () => {
    await recordReply(app, "brae", "offer", "2026-12-09");
    expect(await one("brae")).toMatchObject({
      state: "offer",
      answeredOn: "2026-11-27",
      heardOn: "2026-12-09",
      waited: 7,
    });
  });

  test("can't be from before it was sent, or from tomorrow", async () => {
    await expect(recordReply(app, "penrose", "heard", "2026-12-01")).rejects.toThrow("You sent it on December 7");
    await expect(heardOn(app, "penrose", "2026-12-10")).rejects.toThrow("hasn’t come yet");
  });

  test("a last heard day on its own makes it heard back, and changes nothing more", async () => {
    await heardOn(app, "penrose", "2026-12-08");
    expect(await one("penrose")).toMatchObject({ state: "heard", heardOn: "2026-12-08" });
    await heardOn(app, "fennick", "2026-12-09");
    expect((await one("fennick")).state).toBe("interview");
  });

  test("one I let go stays that way until they answer or I start waiting again", async () => {
    await letGo(app, "osier", true);
    expect(await one("osier")).toMatchObject({ letGoOn: "2026-12-09", quiet: false });
    await letGo(app, "osier", false);
    expect(await one("osier")).toMatchObject({ letGoOn: null, quiet: true });
    await letGo(app, "osier", true);
    await recordReply(app, "osier", "interview");
    expect(await one("osier")).toMatchObject({ state: "interview", letGoOn: null });
  });

  test("a follow-up is written down only while waiting", async () => {
    await noteFollowUp(app, "osier");
    await noteFollowUp(app, "quill");
    expect((await one("osier")).followedUpOn).toBe("2026-12-09");
    expect((await one("quill")).followedUp).toBe(false);
  });
});

describe("one I sent myself", () => {
  test("goes in the list with what I know", async () => {
    const id = await addSentYourself(app, { ...typed, pay: "$90k", url: "vexley.example/jobs/1" });
    expect(await one(id)).toMatchObject({ outside: 1, state: "sent", sentOn: "2026-12-01", payMax: 90_000, asks: 0 });
  });

  test("doesn't become a second copy of a job already here", async () => {
    const at = { id: "vexley", company: "Vexley Tools Inc", title: "engineer", posting: "Tools.", found_at: "now" };
    await app.db.batch([insert("jobs", { ...at, url: "https://vexley.example/jobs" })]);
    const url = "vexley.example/jobs";
    expect(await addSentYourself(app, { ...typed, url })).toBe("vexley");
    await expect(addSentYourself(app, { ...typed, url })).rejects.toThrow("already in your list");
    const tidewell = { ...typed, company: "Tidewell Energy", title: "Backend engineer" };
    await expect(addSentYourself(app, tidewell)).rejects.toThrow(/made here/);
    await approve(app, "tidewell");
    await expect(addSentYourself(app, tidewell)).rejects.toThrow(/made here/);
  });

  test("marks the open one here as sent, even without its address", async () => {
    const open = { id: "open", company: "Vexley Tools", title: "Engineer", posting: "Tools.", found_at: "now" };
    await app.db.batch([insert("jobs", open)]);
    expect(await addSentYourself(app, typed)).toBe("open");
  });

  test("is its own job when another role shares the address", async () => {
    const page = { url: "https://vexley.example/careers", posting: "", found_at: "now", company: "Vexley Tools" };
    await app.db.batch([insert("jobs", { id: "designer", title: "Designer", ...page })]);
    const id = await addSentYourself(app, { ...typed, url: page.url, pay: "$60 an hour" });
    expect(id).not.toBe("designer");
    expect(await one(id)).toMatchObject({ title: "Engineer", payMin: null, paySaid: "$60 an hour" });
    expect(await one("designer")).toBeUndefined();
  });

  test("can be a second try at a role from long ago", async () => {
    const first = await addSentYourself(app, { ...typed, sentOn: "2026-01-05" });
    expect(await addSentYourself(app, typed)).not.toBe(first);
  });

  test("needs a company, a role and a day that has come", async () => {
    await expect(addSentYourself(app, { ...typed, company: " " })).rejects.toThrow("which company");
    await expect(addSentYourself(app, { ...typed, title: "" })).rejects.toThrow("what the job is called");
    await expect(addSentYourself(app, { ...typed, sentOn: "" })).rejects.toThrow("Choose the day");
    await expect(addSentYourself(app, { ...typed, sentOn: "2027-01-01" })).rejects.toThrow("hasn’t come yet");
  });

  test("can be given its posting once, and that copy is kept", async () => {
    const id = await addSentYourself(app, typed);
    await keepPosting(app, id, "We need Python.");
    await keepPosting(app, id, "Something else.");
    await takenDown(app, id, true);
    expect(await app.db.all("select posting from jobs where id = ?", [id])).toEqual([{ posting: "We need Python." }]);
    expect((await one(id)).closed).toBe(1);
  });
});

test("the columns I hid are remembered, and go with my data", async () => {
  expect(await hiddenColumns(app.db)).toBeNull();
  await hideColumns(app, ["login"]);
  await hideColumns(app, ["login", "notes"]);
  expect(await hiddenColumns(app.db)).toEqual(["login", "notes"]);
});

test("my data in one file has the interviews and what I kept", async () => {
  await keep(app, "penrose", { notes: "Kept note" });
  const text = JSON.stringify(await exportAll(app.db));
  for (const words of ["Kept note", "interview_questions", "How do you test a page for blind users?"]) {
    expect(text).toContain(words);
  }
});

describe("the sheet", () => {
  const clock = () => clockOf(app.now());
  test("sorts by any column, with empty cells last both ways", async () => {
    const jobs = await all();
    const given = await givenAnswers(app.db);
    const by = (id: ColumnId, down: boolean) => sorted(jobs, { by: id, down }, clock(), given).map((j) => j.jobId);
    expect(by("job", false)[0]).toBe("brae");
    expect(by("pay", true).slice(0, 2)).toEqual(["copperwick", "fennick"]);
    expect(by("pay", true).at(-1)).toBe("merrowdale");
    expect(by("pay", false).at(-1)).toBe("merrowdale");
    await changeJob(app, "penrose", { pay: "£900k" });
    const currencies = sorted(await all(), { by: "pay", down: true }, clock(), given)
      .filter((j) => j.payMax !== null)
      .map((j) => j.payCurrency);
    // Pounds and dollars have no order between them, so each keeps to itself.
    expect(currencies.filter((currency, i) => i > 0 && currency !== currencies[i - 1])).toHaveLength(1);
    expect(by("heard", false)[0]).toBe("copperwick");
    expect(by("next", false).slice(0, 2)).toEqual(["osier", "merrowdale"]);
    expect(by("next", false).slice(-2).sort()).toEqual(["copperwick", "quill"]);
  });

  test("downloads every column with one thing in each, and no password anywhere", async () => {
    const [head, ...rows] = sheetRows(await all(), clock(), await givenAnswers(app.db));
    expect(head!.join()).not.toMatch(/password/i);
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(row).toHaveLength(head!.length);
    const fennick = rows.find((row) => row[0] === "Fennick Health")!;
    expect(fennick.slice(0, 9)).toEqual([
      "Fennick Health",
      "Web engineer",
      "Interview",
      "2026-12-02",
      "2026-12-08",
      "Interview",
      "Mon, Dec 14 at 10 am",
      "$125k to $145k",
      "Remote in the US",
    ]);
    expect(fennick.at(-1)).toContain("$140,000");
  });
});
