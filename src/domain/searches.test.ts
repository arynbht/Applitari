import { expect, test } from "vitest";
import type { Search } from "./posting";
import { whereAndPay, whichTitles } from "./searches";

const search = (more: Partial<Search> = {}): Search => ({
  id: "s",
  name: "S",
  titles: [],
  places: [],
  remote: false,
  minPay: null,
  payCurrency: "USD",
  ...more,
});

test.each([
  [{}, "Anywhere, any pay"],
  [{ remote: true, minPay: 120000 }, "Remote, from $120k"],
  [{ remote: true, places: ["Boston"], minPay: 87500 }, "Remote or Boston, from $87,500"],
  [{ minPay: 35000, payCurrency: "GBP" }, "Anywhere, from £35k"],
  [{ places: ["Portland", "Portsmouth", "Bath"] }, "Portland, Portsmouth or Bath, any pay"],
])("%j reads as %s", (more, words) => {
  expect(whereAndPay(search(more))).toBe(words);
});

test("titles read as a choice", () => {
  expect(whichTitles(search({ titles: ["web", "data"] }))).toBe("Titles with web or data");
  expect(whichTitles(search())).toBe("Any job title");
});
