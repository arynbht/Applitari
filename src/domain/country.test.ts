import { afterEach, describe, expect, test } from "vitest";
import { countries, countryIn, numbersStartWith, paperOf, writeFor } from "./country";
import { longDate, numberDates, shortMoment } from "./dates";
import { clockTime } from "./days";

afterEach(() => void writeFor("US"));

const now = new Date(2026, 11, 14, 9, 30);

test.each([
  ["US", "December 9", "1:30 pm"],
  ["GB", "9 December", "13:30"],
  ["DE", "9 December", "13:30"],
  ["IN", "9 December", "1:30 pm"],
  ["CA", "December 9", "1:30 pm"],
  // The platform has no English of its own for these.
  ["BR", "9 December", "1:30 pm"],
])("someone in %s reads days and times their own way", (country, day, time) => {
  writeFor(country);
  expect(longDate(new Date(2026, 11, 9, 13, 30).toISOString(), now)).toBe(day);
  expect(clockTime("13:30")).toBe(time);
});

test("a moment has its day before the month where people write it so", () => {
  const at = new Date(2026, 11, 9, 15, 4).toISOString();
  expect(shortMoment(at)).toMatch(/^Dec 9, 3:04\sPM$/);
  writeFor("GB");
  expect(shortMoment(at)).toBe("9 Dec, 15:04");
});

test("the country only has to be set again when it changes", () => {
  expect(writeFor("GB")).toBe(true);
  expect(writeFor("GB")).toBe(false);
});

test.each([
  ["Leeds, UK", "GB"],
  ["Remote in Canada", "CA"],
  ["Remote (Germany)", "DE"],
  ["Dublin, Ireland", "IE"],
  ["Boston, MA", undefined],
  ["Atlanta, Georgia", undefined],
  ["", undefined],
])("%j is in %s", (place, country) => {
  expect(countryIn(place)).toBe(country);
});

test("the list of countries has each once, and none that isn't a country", () => {
  const codes = countries().map(([code]) => code);
  expect(new Set(codes).size).toBe(codes.length);
  expect(codes).toEqual(expect.arrayContaining(["US", "GB", "IE", "IN", "AU"]));
  expect(codes).not.toContain("EU");
});

test("paper is Letter in the United States and Canada, and A4 in most other places", () => {
  expect(["US", "CA", "GB", "IN", "AU", "DE"].map(paperOf)).toEqual(["letter", "letter", "a4", "a4", "a4", "a4"]);
});

describe("dates in numbers", () => {
  const months = (text: string, country: string) =>
    numberDates(text, numbersStartWith(country)).map(({ month }) => month);

  test("are read in the order of the country", () => {
    expect(months("03/04/2019 to 05.06.2021", "US")).toEqual(["2019-03", "2021-05"]);
    expect(months("03/04/2019 to 05.06.2021", "GB")).toEqual(["2019-04", "2021-06"]);
  });

  test("are read in the order the text shows, when one of them can only be a day", () => {
    expect(months("03/04/2019 to 31/12/2021", "US")).toEqual(["2019-04", "2021-12"]);
    expect(months("03/04/2019 to 12/31/2021", "GB")).toEqual(["2019-03", "2021-12"]);
  });

  test("are left out when nothing says which number is the month", () => {
    expect(months("03/04/2019, 05/05/2020", "CA")).toEqual(["2020-05"]);
  });

  test("aren't found in versions, phone numbers or impossible days", () => {
    expect(months("v1.2.2019.4, 99/99/2019, 1/2/2019/3", "GB")).toEqual([]);
  });
});
