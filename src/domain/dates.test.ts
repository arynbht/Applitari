import { describe, expect, test } from "vitest";
import { dateGiven, dayInWords, daysSince, localDay, longDate } from "./dates";

const NOW = new Date(2026, 11, 9, 9);

describe("a date a source gives", () => {
  test("is kept as a time, from words or milliseconds", () => {
    expect(dateGiven("2026-11-01T10:00:00-04:00", NOW)).toBe("2026-11-01T14:00:00.000Z");
    expect(dateGiven(Date.UTC(2026, 10, 1), NOW)).toBe("2026-11-01T00:00:00.000Z");
  });

  test.each([
    [undefined],
    [null],
    [""],
    ["soon"],
    [0],
    [-1],
    [Number.NaN],
    [1e20],
    ["1970-01-01"],
    ["2027-06-01"],
    [{}],
    [[2026]],
  ])("is left out when it is %j", (given) => {
    expect(dateGiven(given, NOW)).toBeUndefined();
  });

  test("may be ahead when it says when the job closes, but not by ten years", () => {
    expect(dateGiven("2027-06-01", NOW, "closing")).toBe("2027-06-01T00:00:00.000Z");
    expect(dateGiven("2036-06-01", NOW, "closing")).toBeUndefined();
  });
});

test("a day is the one on the person's own clock", () => {
  expect(localDay(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
  expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});

test.each([
  ["2026-12-09", "today"],
  ["2026-12-08", "yesterday"],
  ["2026-12-04", "Friday"],
  ["2026-12-02", "December 2"],
  ["2025-12-02", "December 2, 2025"],
])("%s is %s", (day, words) => {
  expect(dayInWords(day, NOW)).toBe(words);
});

test("days are whole ones", () => {
  expect(daysSince(new Date(2026, 11, 8, 10).toISOString(), NOW)).toBe(0);
  expect(daysSince(new Date(2026, 11, 8, 9).toISOString(), NOW)).toBe(1);
  expect(longDate(new Date(2026, 8, 26).toISOString(), NOW)).toBe("September 26");
});
