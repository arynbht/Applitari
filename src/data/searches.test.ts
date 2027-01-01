import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { writeFor } from "@/domain/country";
import { insert, update } from "./db";
import { bringBack } from "./jobs";
import {
  everySearch,
  hideCompany,
  removeSearch,
  saveCountry,
  savedSearches,
  saveEverySearch,
  saveSearch,
} from "./searches";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
});

const search = (name: string, more = {}) => ({
  id: null,
  name,
  titles: ["web"],
  places: ["Boston"],
  remote: true,
  minPay: 100000,
  payCurrency: "USD",
  ...more,
});
const names = async () => (await savedSearches(app.db)).map((s) => s.name);

describe("my searches", () => {
  test("start as one that shows everything", async () => {
    expect(await savedSearches(app.db)).toEqual([
      { id: "first", name: "My first search", titles: [], places: [], remote: false, minPay: null, payCurrency: "USD" },
    ]);
  });

  test("have their least pay in the money I wrote, or else my country's", async () => {
    await saveSearch(app, search("Berlin", { payCurrency: "EUR" }));
    writeFor("GB");
    await saveSearch(app, search("Leeds", { payCurrency: undefined }));
    writeFor("US");
    expect((await savedSearches(app.db)).map((s) => s.payCurrency)).toEqual(["USD", "EUR", "GBP"]);
  });

  test("keep the order I added them in, through a change", async () => {
    const id = await saveSearch(app, search(" Web "));
    await saveSearch(app, search("Data"));
    await saveSearch(app, search("Web and maps", { id }));
    expect(await names()).toEqual(["My first search", "Web and maps", "Data"]);
    expect((await savedSearches(app.db))[1]).toEqual({ ...search("Web and maps"), id });
  });

  test("can be removed down to the last one", async () => {
    const id = await saveSearch(app, search("Web"));
    await removeSearch(app, "first");
    expect(await names()).toEqual(["Web"]);
    await expect(removeSearch(app, id)).rejects.toThrow("This is your only search");
    expect(await names()).toEqual(["Web"]);
  });

  test.each([
    [{ name: "  " }, "Give the search a name"],
    [{ name: "a".repeat(61) }, "Keep the name to 60 letters."],
    [{ minPay: 0 }, "Leave the least pay empty for any pay."],
  ])("refuse %j and say why", async (more, sentence) => {
    await expect(saveSearch(app, search("Web", more))).rejects.toThrow(sentence);
    expect(await names()).toHaveLength(1);
  });

  test("ask a list again for the titles of a search I changed", async () => {
    await app.db.batch([
      insert("list_questions", { list: "himalayas", question: "web", asked_at: "now" }),
      insert("list_questions", { list: "usajobs", question: "remote web", asked_at: "now" }),
      insert("list_questions", { list: "himalayas", question: "data", asked_at: "now" }),
    ]);
    await saveSearch(app, search("Web", { titles: ["Web"] }));
    expect(await app.db.all("select question from list_questions")).toEqual([{ question: "data" }]);
  });
});

describe("a company I never want to see", () => {
  const job = (id: string, company: string) =>
    insert("jobs", { id, company, title: "Engineer", posting: "", found_at: "now" });
  const states = () =>
    app.db.all(
      `select j.id, j.skipped_at is not null as skipped, a.state from jobs j
      left join applications a on a.job_id = j.id order by j.id`,
    );

  beforeEach(async () => {
    await app.db.batch([job("a", "Acme"), job("b", "Acme (US)"), job("c", "Acmeform"), job("d", "Acme")]);
    for (const id of ["b", "d"]) {
      await app.db.batch([
        insert("resumes", { id: `r-${id}`, job_id: id, created_at: "now" }),
        insert("applications", { job_id: id, resume_id: `r-${id}` }),
        update("applications", { state: "approved", approved_at: "now" }, { job_id: id }),
      ]);
    }
    await app.db.batch([update("applications", { state: "sent", sent_at: "now" }, { job_id: "d" })]);
  });

  test("has its open jobs skipped and an unsent yes taken back, and what went out stays", async () => {
    await saveEverySearch(app, { neverShow: ["Acme"], country: "" });
    expect(await states()).toEqual([
      { id: "a", skipped: 1, state: null },
      { id: "b", skipped: 1, state: "ready" },
      { id: "c", skipped: 0, state: null },
      { id: "d", skipped: 0, state: "sent" },
    ]);
  });

  test("comes back when I take it off, without the yes, and without what I skipped myself", async () => {
    await app.db.batch([update("jobs", { skipped_at: "now" }, { id: "a" })]);
    await saveEverySearch(app, { neverShow: ["Acme"], country: "" });
    await saveEverySearch(app, { neverShow: [], country: "" });
    expect(await states()).toEqual([
      { id: "a", skipped: 1, state: null },
      { id: "b", skipped: 0, state: "ready" },
      { id: "c", skipped: 0, state: null },
      { id: "d", skipped: 0, state: "sent" },
    ]);
  });

  test("stays hidden while another name on the list still covers it", async () => {
    await saveEverySearch(app, { neverShow: ["Acme", '"Acme (US)"'], country: "" });
    await saveEverySearch(app, { neverShow: ['"Acme (US)"'], country: "" });
    expect((await states()).map((job) => (job as { skipped: number }).skipped)).toEqual([0, 1, 0, 0]);
  });

  test.each([
    ["I say which country I am in", () => saveCountry(app, "CA")],
    [
      "I save the list with another company on it",
      () => saveEverySearch(app, { neverShow: ["Acme", "Mill"], country: "" }),
    ],
  ])("keeps the job I brought back, and its yes, when %s", async (_what, save) => {
    await saveEverySearch(app, { neverShow: ["Acme"], country: "" });
    await bringBack(app, "b");
    await app.db.batch([update("applications", { state: "approved", approved_at: "now" }, { job_id: "b" })]);
    await save();
    expect(await states()).toContainEqual({ id: "b", skipped: 0, state: "approved" });
  });

  test("is skipped again when I hide it again", async () => {
    await hideCompany(app, "Acme");
    await bringBack(app, "a");
    await hideCompany(app, "Acme");
    expect(await states()).toContainEqual({ id: "a", skipped: 1, state: null });
  });

  test("is that company alone, not every one with its name inside theirs", async () => {
    await hideCompany(app, "Acme");
    expect((await states()).map((job) => (job as { skipped: number }).skipped)).toEqual([1, 0, 0, 0]);
  });

  test("is listed once, and the country stays as I set it", async () => {
    await saveEverySearch(app, { neverShow: ["Tidewell"], country: "US" });
    await hideCompany(app, "Acme");
    await hideCompany(app, "Acme");
    expect(await everySearch(app.db)).toEqual({ neverShow: ["Tidewell", '"Acme"'], country: "US" });
  });
});
