import { describe, expect, test } from "vitest";
import { numberInLink, readPlatsbanken, titleAndPlaces } from "./platsbanken";

const NOW = new Date("2026-12-09T15:00:00Z");

const ad = (more: Record<string, unknown> = {}) => ({
  id: "30001234",
  webpage_url: "https://arbetsformedlingen.se/platsbanken/annonser/30001234",
  headline: "Sjuksköterska till nattlaget",
  employer: { name: "Björkdalens kommun", workplace: "Hemvården" },
  description: { text: "Vi söker dig.\r\n\r\nDu har körkort.", text_formatted: "<p>Vi söker dig.</p>" },
  workplace_address: { municipality: "Umeå", region: "Västerbottens län", country: "Sverige", city: "UMEÅ" },
  salary_description: "Fast lön",
  publication_date: "2026-12-01T00:00:00",
  application_deadline: "2026-12-31T23:59:59",
  removed: false,
  ...more,
});
const read = (...ads: unknown[]) => readPlatsbanken(JSON.stringify({ total: { value: 1 }, hits: ads }), NOW);

test("an ad keeps its own words, its place and the day it closes", () => {
  expect(read(ad())).toEqual([
    {
      sourceId: "30001234",
      url: "https://arbetsformedlingen.se/platsbanken/annonser/30001234",
      company: "Björkdalens kommun",
      title: "Sjuksköterska till nattlaget",
      place: "Umeå, Västerbottens län, Sweden",
      remote: false,
      payMin: null,
      payMax: null,
      payCurrency: "SEK",
      updatedAt: new Date("2026-12-01T00:00:00").toISOString(),
      closesAt: new Date("2026-12-31T23:59:59").toISOString(),
      text: "Vi söker dig.\n\nDu har körkort.",
    },
  ]);
});

test.each(["Du kan jobba på distans.", "Delvis på distans", "Arbetar hemifrån ibland", "Remote work"])(
  "one that says “%s” says so beside its place",
  (text) => {
    expect(read(ad({ description: { text } }))[0]).toMatchObject({
      remote: true,
      place: "Umeå, Västerbottens län, Sweden, with some work from home",
    });
  },
);

test("pay is there only when the employer gives an amount, in their words", () => {
  expect(read(ad())[0]).not.toHaveProperty("paySaid");
  expect(read(ad({ salary_description: "32 000 kr i  månaden." }))[0]).toMatchObject({
    paySaid: "32 000 kr i månaden",
    payMin: null,
  });
});

test("an ad with no employer's name goes by the workplace, and words that come only as HTML are read", () => {
  const [job] = read(
    ad({
      employer: { name: null, workplace: "Hemvården" },
      description: { text: null, text_formatted: "<p>Vi söker dig.</p><ul><li>Körkort</li></ul>" },
    }),
  );
  expect(job).toMatchObject({ company: "Hemvården", text: "Vi söker dig.\n\nKörkort" });
});

test("what is over, taken down or not on its own pages is left out", () => {
  const gone = [
    ad({ application_deadline: "2026-12-01T23:59:59" }),
    ad({ removed: true }),
    ad({ webpage_url: "https://elsewhere.example/1" }),
    ad({ headline: " " }),
    ad({ employer: {} }),
  ];
  expect(read(ad(), ...gone)).toHaveLength(1);
});

test.each(["<html>", "[]", '{"hits":[{"rubrik":"x"}]}'])("another shape is a sentence (%s)", (body) => {
  expect(() => readPlatsbanken(body, NOW)).toThrow("Platsbanken sent a list Applitari can’t read.");
});

describe("the question", () => {
  test("has the title and its places, and never more than a question may have", () => {
    expect(titleAndPlaces("kock", ["Umeå", " Skellefteå "])).toBe("kock Umeå Skellefteå");
    const long = titleAndPlaces("kock", ["a".repeat(99), "Umeå"]);
    expect(long).toBe("kock Umeå");
  });

  test("about one ad goes by its number", () => {
    expect(numberInLink("https://arbetsformedlingen.se/platsbanken/annonser/30001234")).toEqual({
      company: "annonser",
      job: "30001234",
    });
    expect(numberInLink("https://arbetsformedlingen.se/platsbanken")).toBeNull();
  });
});
