import { describe, expect, test } from "vitest";
import { namesInLink, readHimalayas } from "./himalayas";

const NOW = new Date("2026-09-09T15:00:00Z");

/** The example in Himalayas' own documents. No test asks the real list. */
const EXAMPLE = {
  title: "Senior React Native Developer",
  excerpt: "Example remote developer listing.",
  companyName: "Example Company",
  companySlug: "example-company",
  companyLogo: "https://example.com/logo.png",
  employmentType: "Full Time",
  minSalary: null as number | null,
  maxSalary: null as number | null,
  salaryPeriod: "annual",
  seniority: ["Senior"],
  currency: "USD",
  locationRestrictions: ["Brazil"],
  timezoneRestrictions: [-5],
  categories: ["Senior-React-Native-Developer", "React-Native-Developer"],
  parentCategories: ["Developer"],
  description: "<p>Example remote developer listing.</p>",
  pubDate: 1785983902,
  expiryDate: 1791167901,
  applicationLink: "https://himalayas.app/companies/example-company/jobs/example-job?utm_source=api",
  guid: "https://himalayas.app/companies/example-company/jobs/example-job",
};
const answer = (...jobs: unknown[]) =>
  JSON.stringify({ comments: "", updatedAt: 1785983902, offset: 0, limit: 20, totalCount: 120000, jobs });
const read = (change: Record<string, unknown> = {}) => readHimalayas(answer({ ...EXAMPLE, ...change }), NOW)[0];

describe("an answer from Himalayas", () => {
  test("reads as it is documented, with its link unchanged and its date only as an update", () => {
    expect(read()).toStrictEqual({
      sourceId: "https://himalayas.app/companies/example-company/jobs/example-job",
      url: "https://himalayas.app/companies/example-company/jobs/example-job?utm_source=api",
      company: "Example Company",
      title: "Senior React Native Developer",
      place: "Remote in Brazil",
      remote: true,
      payMin: null,
      payMax: null,
      updatedAt: "2026-08-06T02:38:22.000Z",
      closesAt: "2026-10-05T02:38:21.000Z",
      text: "Example remote developer listing.",
    });
    expect(read()).not.toHaveProperty("firstPostedAt");
  });

  test("with no jobs is an empty list", () => {
    expect(readHimalayas(answer(), NOW)).toEqual([]);
  });

  test.each([
    [[], "Remote, from any country"],
    [["United States"], "Remote in the United States"],
    [["Brazil", "Chile"], "Remote in Brazil and Chile"],
    [["A", "B", "C", "D", "E"], "Remote in A, B, C and 2 more countries"],
    [[{ name: "Brazil" }], "Remote"],
    [undefined, "Remote"],
  ])("says where from %j", (locationRestrictions, place) => {
    expect(read({ locationRestrictions })!.place).toBe(place);
  });

  test("keeps a year's pay as numbers, in its currency", () => {
    expect(read({ minSalary: 120000, maxSalary: 145000.4 })).toMatchObject({ payMin: 120000, payMax: 145000 });
    expect(read({ minSalary: 120000 })).toMatchObject({ payMin: 120000, payMax: null });
    expect(read({ minSalary: 70000, maxSalary: 90000, currency: "GBP" })).toMatchObject({
      payMin: 70000,
      payMax: 90000,
      payCurrency: "GBP",
    });
  });

  test.each([
    [{ minSalary: 60, maxSalary: 80, salaryPeriod: "hourly" }, "$60 to $80 an hour"],
    [{ minSalary: 60, maxSalary: 60, salaryPeriod: "hourly" }, "$60 an hour"],
    [{ maxSalary: 9000, salaryPeriod: "monthly", currency: "EUR" }, "€9,000 a month"],
  ])("gives any other pay in its own currency and period: %j", (pay, paySaid) => {
    expect(read(pay)).toMatchObject({ payMin: null, payMax: null, paySaid });
  });

  test.each([
    [{ minSalary: 60, maxSalary: 80 }],
    [{ minSalary: 60, salaryPeriod: "daily" }],
    [{ minSalary: 100000, currency: null }],
    [{ minSalary: 100000, currency: "dollars" }],
    [{ minSalary: -5, maxSalary: 0 }],
    [{ minSalary: "120000" }],
  ])("gives no pay rather than a wrong one: %j", (pay) => {
    const job = read(pay)!;
    expect([job.payMin, job.payMax, job.paySaid]).toEqual([null, null, undefined]);
  });

  test("leaves out a job past its last day, and keeps one that gives none", () => {
    expect(read({ expiryDate: NOW.getTime() / 1000 - 1 })).toBeUndefined();
    expect(read({ expiryDate: undefined })).toMatchObject({ closesAt: undefined });
  });

  test.each([[0], [-5], ["2026-08-06"], [1785983902000], [null]])("ignores an update dated %j", (pubDate) => {
    expect(read({ pubDate })).toMatchObject({ updatedAt: undefined });
  });

  test("shows its words as words, whatever is in them", () => {
    const description = "<p>Sail &amp; code.</p><script>steal()</script><img src=x onerror=steal()>&lt;b&gt;";
    expect(read({ description })!.text).toBe("Sail & code.\n<b>");
  });
});

describe("an answer that is wrong or hostile", () => {
  test.each([
    ["http://himalayas.app/companies/a/jobs/b"],
    ["https://himalayas.app.evil.example/companies/a/jobs/b"],
    ["https://himalayas.app@evil.example/a"],
    ["https://evil.example/?https://himalayas.app/"],
    ["javascript:alert(1)//https://himalayas.app/"],
    ["file:///etc/passwd"],
    [""],
    [undefined],
  ])("can't send me to %j", (applicationLink) => {
    const jobs = readHimalayas(answer(EXAMPLE, { ...EXAMPLE, guid: "bad", applicationLink }), NOW);
    expect(jobs.map((job) => job.sourceId)).toEqual([EXAMPLE.guid]);
  });

  test("loses only the entries that can't be read", () => {
    const bad = [null, 5, {}, { ...EXAMPLE, title: " " }, { ...EXAMPLE, companyName: null }, { ...EXAMPLE, guid: "" }];
    expect(readHimalayas(answer(...bad, EXAMPLE), NOW)).toHaveLength(1);
  });

  test("can't make a name longer than a line", () => {
    expect(read({ title: "a".repeat(5000), companyName: "b".repeat(5000) })).toMatchObject({
      title: "a".repeat(200),
      company: "b".repeat(200),
    });
  });

  test.each(["", "<html>", "[]", "null", '{"jobs":{}}', '{"jobs":[{"name":"renamed"}]}'])(
    "in another shape says so: %j",
    (body) => {
      expect(() => readHimalayas(body, NOW)).toThrow("Himalayas sent a list Applitari can’t read.");
    },
  );
});

test.each([
  [EXAMPLE.applicationLink, { company: "example-company", job: "example-job" }],
  ["https://himalayas.app/companies/a%20b/jobs/c/", { company: "a b", job: "c" }],
  ["https://himalayas.app/jobs/c", null],
  ["https://himalayas.app/companies/%E0%A4%A/jobs/c", null],
])("the names to look a job up by, from %s", (link, names) => {
  expect(namesInLink(link)).toEqual(names);
});
