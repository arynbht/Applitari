import { describe, expect, test } from "vitest";
import { checkedRule, isSo, ruleSaid, type RuledJob, type RuleDraft } from "./own-rules";

const rule = (more: Partial<RuleDraft>): RuleDraft => ({
  when: "names_word",
  about: "",
  days: null,
  deed: "read",
  reason: "",
  ...more,
});
const job: RuledJob = {
  title: "Backend engineer",
  company: "Ashgrove Parks",
  place: "Boston",
  remote: false,
  payMin: null,
  payMax: null,
  posting: "We use Go. On-call one week in six.",
  foundAt: "2026-12-09T11:00:00Z",
  asks: 3,
  gaps: 0,
};
const search = {
  id: "s",
  name: "Backend",
  titles: ["backend"],
  places: [],
  remote: false,
  minPay: null,
  payCurrency: "USD",
};
const around = { searches: [search], now: new Date("2026-12-09T15:00:00Z"), since: "2026-12-09T14:00:00Z" };

describe("whether it is so", () => {
  test.each([
    ["any search", { when: "new_in_search" }, {}, true],
    ["that search", { when: "new_in_search", about: "s" }, {}, true],
    ["a search that is gone", { when: "new_in_search", about: "gone" }, {}, false],
    ["a job from before the rule", { when: "new_in_search" }, { foundAt: "2026-12-07T11:00:00Z" }, false],
    ["a job that fits no search", { when: "new_in_search" }, { title: "Driver" }, false],
    ["no gaps", { when: "nothing_missing" }, {}, true],
    ["a gap", { when: "nothing_missing" }, { gaps: 1 }, false],
    ["an unread job", { when: "nothing_missing" }, { asks: 0 }, false],
    ["a word, in any case", { about: "ON-CALL" }, {}, true],
    ["a word inside another", { about: "week in s" }, {}, false],
    ["the company", { when: "at_company", about: "ashgrove" }, {}, true],
    ["another company", { when: "at_company", about: "Ash" }, {}, false],
    ["long enough", { when: "waiting", days: 7 }, { foundAt: "2026-12-01T11:00:00Z" }, true],
    ["not long enough", { when: "waiting", days: 7 }, {}, false],
  ] as const)("%s", (_what, draft, more, expected) => {
    expect(isSo(rule(draft), { ...job, ...more }, around)).toBe(expected);
  });
});

test("says a rule as a sentence", () => {
  expect(ruleSaid(rule({ about: "on-call", deed: "skip", reason: "I can’t do nights." }), null)).toBe(
    "When a posting names “on-call”, skip it, because: I can’t do nights.",
  );
  expect(ruleSaid(rule({ when: "new_in_search", about: "s", deed: "resume" }), "Backend")).toBe(
    "When a new job matches “Backend”, make the résumé.",
  );
  expect(ruleSaid(rule({ when: "no_answer", days: 10, deed: "follow_up" }), null)).toBe(
    "When an application had no answer for ten days, remind you to follow up.",
  );
});

test.each([
  [{}, "Write the word to look for."],
  [{ when: "at_company" }, "Say which company."],
  [{ when: "waiting", deed: "first" }, "Choose how many days."],
  [{ about: "nights", deed: "skip" }, "Say why it skips them"],
  [{ when: "no_answer", days: 10, deed: "skip", reason: "Old" }, "Choose what to do from the list."],
  [{ when: "nothing_missing", deed: "read" }, "Choose what to do from the list."],
] as const)("won't keep %o", (draft, why) => {
  expect(() => checkedRule(rule(draft))).toThrow(why);
});
