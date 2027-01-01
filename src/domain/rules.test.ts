import { describe, expect, test } from "vitest";
import type { Posting, Search } from "./posting";
import { fits, fitsAny, isAvoided, skillsNamed } from "./rules";

const job = (more: Partial<Posting> = {}): Posting => ({
  sourceId: "1",
  url: "https://jobs.example/1",
  title: "Senior Software Engineer",
  place: "Boston, MA",
  remote: false,
  payMin: 120_000,
  payMax: 150_000,
  text: "",
  ...more,
});
const search = (more: Partial<Search> = {}): Search => ({
  id: "s",
  name: "My search",
  titles: [],
  places: [],
  remote: false,
  minPay: null,
  payCurrency: "USD",
  ...more,
});
const passes = (s: Partial<Search>, p: Partial<Posting> = {}) => fits(job(p), search(s));

describe("what fits", () => {
  test("is any job when a search says nothing", () => {
    expect(passes({})).toBe(true);
  });

  test("has one of my title words, as a whole word, whatever the case", () => {
    expect(passes({ titles: ["designer", "ENGINEER"] })).toBe(true);
    expect(passes({ titles: ["software engineer"] })).toBe(true);
    expect(passes({ titles: ["engine"] })).toBe(false);
    expect(passes({ titles: ["designer"] })).toBe(false);
  });

  test("has one of my place words", () => {
    expect(passes({ places: ["boston"] })).toBe(true);
    expect(passes({ places: ["York"] }, { place: "Yorkshire" })).toBe(false);
    expect(passes({ places: ["Denver"] })).toBe(false);
  });

  test("may be anywhere when it is remote and the search takes remote jobs", () => {
    const away = { place: "Remote in the US", remote: true };
    expect(passes({ places: ["Denver"], remote: true }, away)).toBe(true);
    expect(passes({ places: ["Denver"] }, away)).toBe(false);
  });

  test("is only remote when the search says remote and names no place", () => {
    expect(passes({ remote: true })).toBe(false);
    expect(passes({ remote: true }, { remote: true })).toBe(true);
  });

  test("pays at least my least, or says nothing about pay", () => {
    expect(passes({ minPay: 150_000 })).toBe(true);
    expect(passes({ minPay: 150_001 })).toBe(false);
    expect(passes({ minPay: 130_000 }, { payMin: 120_000, payMax: null })).toBe(false);
    expect(passes({ minPay: 500_000 }, { payMin: null, payMax: null })).toBe(true);
    expect(passes({ minPay: 500_000 }, { payCurrency: "GBP" })).toBe(true);
    expect(passes({ minPay: 500_000, payCurrency: "GBP" }, { payCurrency: "GBP" })).toBe(false);
  });

  test("ignores a blank word", () => {
    expect(passes({ titles: [" "], places: [""] })).toBe(true);
  });

  test("is enough for one of several searches, and nothing fits none", () => {
    const [baker, engineer] = [search({ titles: ["baker"] }), search({ titles: ["engineer"] })];
    expect(fitsAny(job(), [baker, engineer])).toBe(true);
    expect(fitsAny(job(), [baker])).toBe(false);
    expect(fitsAny(job(), [])).toBe(false);
  });
});

test("a company never to show is matched on whole words", () => {
  expect(isAvoided("Tidewell Labs", ["tidewell"])).toBe(true);
  expect(isAvoided("Tidewell Labs", ["Tide"])).toBe(false);
  expect(isAvoided("acme (us)", ["Acme (US)"])).toBe(true);
  expect(isAvoided("Tidewell Labs", [""])).toBe(false);
  expect(isAvoided("tidewell", ['"Tidewell"'])).toBe(true);
  expect(isAvoided("Tidewell Labs", ["“Tidewell”"])).toBe(false);
});

test("my skills are counted where a posting names them", () => {
  const skills = ["C++", "PostgreSQL", "Go", " "];
  expect(skillsNamed("You write C++ and postgresql. Good going.", skills)).toBe(2);
});
