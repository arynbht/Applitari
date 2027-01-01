import { afterEach, describe, expect, test } from "vitest";
import { writeFor } from "./country";
import { notCompared, readPay } from "./pay";
import { pay } from "./words";

afterEach(() => void writeFor("US"));

const yearly = (min: number, max = min, currency = "USD") => ({ min, max, currency, said: "" });

describe("pay a person types", () => {
  test.each(["$110k to $130k", "110,000 - 130,000", "110 to 130k", "130k, 110k"])("%j is a range", (typed) => {
    expect(readPay(typed)).toEqual(yearly(110_000, 130_000));
  });

  test.each([
    ["£35,000 a year", yearly(35_000, 35_000, "GBP")],
    ["€48k", yearly(48_000, 48_000, "EUR")],
    ["48.000 €", yearly(48_000, 48_000, "EUR")],
    ["48 000 € par an", yearly(48_000, 48_000, "EUR")],
    ["CHF 95'000", yearly(95_000, 95_000, "CHF")],
    ["CHF 95’000 – 110’000", yearly(95_000, 110_000, "CHF")],
    ["₹12 LPA", yearly(1_200_000, 1_200_000, "INR")],
    ["12-15 LPA", yearly(1_200_000, 1_500_000, "INR")],
    ["₹12,50,000", yearly(1_250_000, 1_250_000, "INR")],
    ["1.2 crore", yearly(12_000_000, 12_000_000, "INR")],
    ["CA$90k to CA$100k", yearly(90_000, 100_000, "CAD")],
    ["A$120,000", yearly(120_000, 120_000, "AUD")],
    ["$120,000 AUD", yearly(120_000, 120_000, "AUD")],
    ["35000 pounds", yearly(35_000, 35_000, "GBP")],
    ["£42,500.50", yearly(42_501, 42_501, "GBP")],
  ])("%j is a year's pay", (typed, read) => {
    expect(readPay(typed)).toEqual(read);
  });

  test.each([
    "£2,900 per month",
    "€20 per hour",
    "$60/hr",
    "£450 p/d",
    "₹90,000 monthly",
    "£2,900 pcm",
    "$50k or €45k",
    "500,000 kr",
  ])("%j stays in its own words, since it can't be compared", (typed) => {
    expect(readPay(typed)).toMatchObject({ min: null, max: null, said: typed });
  });

  test("with no currency, or a bare dollar sign, is in the money of the place or of the person's country", () => {
    expect(readPay("50k", "Leeds, UK").currency).toBe("GBP");
    expect(readPay("$90k", "Toronto, Canada").currency).toBe("CAD");
    writeFor("AU");
    expect(readPay("$90k").currency).toBe("AUD");
    writeFor("IE");
    expect(readPay("50k").currency).toBe("EUR");
    expect(readPay("$90k").currency).toBe("USD");
  });

  test("is empty, or refused with an example in the person's own money", () => {
    expect(readPay(" ")).toEqual({ min: null, max: null, currency: "USD", said: "" });
    writeFor("GB");
    for (const typed of ["a lot", "1 2 3"]) {
      expect(() => readPay(typed)).toThrow("Write the pay like £110k to £130k, or £60 an hour.");
    }
  });
});

test.each([
  ["US", "USD", "$135k"],
  ["US", "GBP", "£135k"],
  ["US", "CAD", "CA$135k"],
  ["GB", "USD", "US$135k"],
  ["DE", "EUR", "€135k"],
  ["CH", "CHF", "CHF 135k"],
  ["IN", "INR", "₹1.35 lakh"],
])("someone in %s sees 135000 %s as %s, and it reads back the same", (country, currency, shown) => {
  writeFor(country);
  expect(pay(135_000, null, currency)).toBe(shown);
  expect(readPay(shown)).toEqual(yearly(135_000, 135_000, currency));
});

describe("the note beside pay that wasn't compared", () => {
  const job = { payMin: 50_000, payMax: 60_000, payCurrency: "GBP", paySaid: "" };
  const least = (payCurrency: string, minPay: number | null = 40_000) => ({ minPay, payCurrency });

  test("names both currencies", () => {
    expect(notCompared(job, [least("USD")])).toBe(
      "Your least pay is in USD and theirs is in GBP, so they weren’t compared.",
    );
  });

  test("says so when the pay isn't by the year", () => {
    expect(notCompared({ ...job, payMin: null, payMax: null, paySaid: "£20 an hour" }, [least("GBP")])).toBe(
      "That isn’t by the year, so it wasn’t compared with your least pay.",
    );
  });

  test("is left out when it was compared, or there is nothing to compare", () => {
    expect(notCompared(job, [least("USD"), least("GBP")])).toBeNull();
    expect(notCompared(job, [least("USD", null)])).toBeNull();
    expect(notCompared({ ...job, payMin: null, payMax: null }, [least("GBP")])).toBeNull();
  });
});
