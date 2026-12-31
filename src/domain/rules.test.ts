import { describe, expect, test } from "vitest";
import type { Posting, Rules } from "./posting";
import { fits } from "./rules";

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
const rules = (more: Partial<Rules> = {}): Rules => ({
  titles: [],
  places: [],
  remote: true,
  minPay: null,
  avoid: [],
  ...more,
});
const passes = (r: Partial<Rules>, p: Partial<Posting> = {}, company = "Tidewell Labs") =>
  fits(job(p), company, rules(r));

describe("what fits", () => {
  test("is any job when I set no rules", () => {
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

  test("may be anywhere when it is remote and I take remote jobs", () => {
    const away = { place: "Remote in the US", remote: true };
    expect(passes({ places: ["Denver"] }, away)).toBe(true);
    expect(passes({ places: ["Denver"], remote: false }, away)).toBe(false);
  });

  test("pays at least my least, or says nothing about pay", () => {
    expect(passes({ minPay: 150_000 })).toBe(true);
    expect(passes({ minPay: 150_001 })).toBe(false);
    expect(passes({ minPay: 130_000 }, { payMin: 120_000, payMax: null })).toBe(false);
    expect(passes({ minPay: 500_000 }, { payMin: null, payMax: null })).toBe(true);
  });

  test("is not at a company I avoid, matched on whole words", () => {
    expect(passes({ avoid: ["tidewell"] })).toBe(false);
    expect(passes({ avoid: ["Tide"] })).toBe(true);
    expect(passes({ avoid: ["Acme (US)"] }, {}, "acme (us)")).toBe(false);
  });

  test("ignores a blank word in my rules", () => {
    expect(passes({ titles: [" "], places: [""], avoid: [""] })).toBe(true);
  });
});
