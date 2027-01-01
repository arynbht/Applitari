import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { listJobs } from "@/data/jobs";
import { removeSearch, saveSearch } from "@/data/searches";
import { forgetUsajobsAccess, saveUsajobsAccess, usajobsAccess } from "@/data/usajobs";
import { foundOn } from "@/domain/lists";
import type { ListQuestion } from "@/native/native";
import { checkLists } from "./lists";
import { readUsajobs } from "./usajobs";

/** Made-up announcements in the shape developer.usajobs.gov documents for its Search answers. */
const NOW = new Date("2026-12-09T15:00:00Z");

const descriptor = {
  PositionID: "EX-26-1",
  PositionTitle: "IT Specialist",
  PositionURI: "https://www.usajobs.gov:443/GetJob/ViewDetails/1000001",
  ApplyURI: ["https://www.usajobs.gov:443/GetJob/ViewDetails/1000001?PostingChannelID="],
  PositionLocationDisplay: "Boston, Massachusetts",
  PositionLocation: [{ LocationName: "Boston, Massachusetts", CountryCode: "United States" }],
  OrganizationName: "Office of Example Records",
  DepartmentName: "Department of Examples",
  QualificationSummary: "One year of looking after servers.",
  PositionRemuneration: [
    { MinimumRange: "91000.0", MaximumRange: "118000.0", RateIntervalCode: "PA", Description: "Per Year" },
  ],
  PublicationStartDate: "2026-12-01T00:00:00.0000000",
  ApplicationCloseDate: "2026-12-20T23:59:59.9970000",
  UserArea: {
    Details: {
      JobSummary: "Keep the <b>records</b> system running.",
      MajorDuties: ["Look after servers.", "Answer questions."],
      Requirements: "Pass a background check.",
      WhoMayApply: { Name: "", Code: "" },
    },
  },
};
const item = (id: string, change: object = {}) => ({
  MatchedObjectId: id,
  MatchedObjectDescriptor: { ...descriptor, ...change },
  RelevanceScore: 0,
});
const answer = (...items: unknown[]) =>
  JSON.stringify({
    LanguageCode: "EN",
    SearchResult: { SearchResultCount: items.length, SearchResultCountAll: items.length, SearchResultItems: items },
  });
const read = (change: object = {}, near: string[] = []) =>
  readUsajobs(answer(item("1", change)), NOW, { remote: false, near })[0];

describe("an answer from USAJOBS", () => {
  test("reads as it is documented", () => {
    expect(read()).toEqual({
      sourceId: "1",
      url: "https://www.usajobs.gov/GetJob/ViewDetails/1000001",
      company: "Office of Example Records",
      title: "IT Specialist",
      place: "Boston, Massachusetts",
      remote: false,
      payMin: 91000,
      payMax: 118000,
      payCurrency: "USD",
      firstPostedAt: expect.stringMatching(/^2026-1[12]-/) as string,
      closesAt: expect.stringMatching(/^2026-12-2[01]T/) as string,
      text:
        "Keep the records system running.\n\nDuties\nLook after servers.\nAnswer questions.\n\n" +
        "Requirements\nPass a background check.\n\nQualifications\nOne year of looking after servers.",
    });
  });

  test("with no jobs is an empty list", () => {
    expect(readUsajobs(answer(), NOW, { remote: false, near: [] })).toEqual([]);
  });

  test("says pay that isn't by the year in words", () => {
    const hourly = { MinimumRange: "25.5", MaximumRange: "31", RateIntervalCode: "PH", Description: "Per Hour" };
    expect(read({ PositionRemuneration: [hourly] })).toMatchObject({
      payMin: null,
      payMax: null,
      paySaid: "$25.50 to $31 per hour",
    });
  });

  test("names my own places first when a job is in many", () => {
    const names = ["Akron", "Boise", "Camden", "Dover", "Erie", "Fargo", "Salem"].map((LocationName) => ({
      LocationName,
    }));
    expect(read({ PositionLocation: names }, ["Salem"])!.place).toBe("Salem; Akron; Boise; Camden; Dover and 2 more");
  });

  test.each([
    ["that closed", { ApplicationCloseDate: "2026-12-07T23:59:59.9970000" }],
    ["with a link to somewhere else", { PositionURI: "https://usajobs.gov.example/1" }],
    ["with no title", { PositionTitle: " " }],
  ])("leaves out one %s", (_, change) => {
    expect(readUsajobs(answer(item("1", change), item("2")), NOW, { remote: false, near: [] })).toHaveLength(1);
  });

  test("in another shape says so", () => {
    for (const body of ["<html>", "{}", '{"SearchResult":{"SearchResultItems":[{}]}}']) {
      expect(() => readUsajobs(body, NOW, { remote: false, near: [] })).toThrow(
        "USAJOBS sent a list Applitari can’t read.",
      );
    }
  });
});

describe("asking USAJOBS", () => {
  const access = { email: "ines@example.com", key: "a-key-for-usajobs" };
  let app: FakeNative;
  let asked: ListQuestion[];
  let reply: () => { status: number; body: string };

  beforeEach(async () => {
    asked = [];
    reply = () => ({ status: 200, body: answer(item("1")) });
    app = await fakeNative({
      now: () => NOW,
      async readList(list, question) {
        if (list === "himalayas") return { status: 200, body: '{"jobs":[]}' };
        asked.push(question);
        return reply();
      },
    });
    const search = { id: null, name: "Records", titles: ["IT specialist"], minPay: null };
    await saveSearch(app, { ...search, places: ["Boston"], remote: true });
    await removeSearch(app, "first");
  });
  const usajobs = async () => (await checkLists(app)).find(({ name }) => name === "USAJOBS");

  test("waits for a key, and sends it with the question", async () => {
    expect(await usajobs()).toBeUndefined();
    expect(asked).toEqual([]);
    await saveUsajobsAccess(app, { email: " ines@example.com ", key: " a-key-for-usajobs\n" });
    expect(await usajobs()).toMatchObject({ added: 1, problem: null });
    const question = { kind: "search", words: "IT specialist", country: "", access };
    expect(asked).toEqual([
      { ...question, remote: true },
      { ...question, remote: false },
    ]);
    expect(await listJobs(app.db)).toMatchObject([{ company: "Office of Example Records", publicList: "usajobs" }]);
  });

  test("has the day its answer came beside its name, as it asks", async () => {
    await saveUsajobsAccess(app, access);
    await usajobs();
    const [job] = await listJobs(app.db);
    expect(foundOn(job!, NOW)).toBe("On USAJOBS, as of today");
    expect(foundOn(job!, new Date("2026-12-20T15:00:00Z"))).toBe("On USAJOBS, as of December 9");
    expect(foundOn({ ...job!, publicList: "himalayas" }, NOW)).toBe("On Himalayas");
  });

  test.each([401, 403])("stops at once when it answers %i, and says where to look", async (status) => {
    await saveUsajobsAccess(app, access);
    reply = () => ({ status, body: "a-key-for-usajobs" });
    expect(await usajobs()).toMatchObject({ problem: "USAJOBS didn’t take your key. Check it in Settings." });
    expect(asked).toHaveLength(1);
  });

  test("asks again right away with a new key, and never once it is forgotten", async () => {
    await saveUsajobsAccess(app, access);
    await usajobs();
    await saveUsajobsAccess(app, { ...access, key: "another-key" });
    await usajobs();
    expect(asked).toHaveLength(4);
    await forgetUsajobsAccess(app);
    expect(await usajobsAccess(app.db)).toBeNull();
    expect(await usajobs()).toBeUndefined();
  });

  test.each([
    [{ ...access, email: "ines" }, "Write the email address you asked for the key with."],
    [{ ...access, key: "short" }, "That isn’t a whole key."],
    [{ ...access, key: "two words here" }, "That isn’t a whole key."],
  ])("won't keep a key that can't work", async (typed, sentence) => {
    await expect(saveUsajobsAccess(app, typed)).rejects.toThrow(sentence);
    expect(await usajobsAccess(app.db)).toBeNull();
  });
});
