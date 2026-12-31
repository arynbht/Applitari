import { expect, test } from "vitest";
import { sameJobKey } from "./same-job";

test.each([
  ["Quillon Labs, Inc.", "Engineer, Web", "quillon labs", "Engineer Web"],
  ["QuillonLabs", "Web engineer", "Quillon Labs LLC", "Web  Engineer"],
  ["Tallis & Rowe", "Développeur", "Tallis and Rowe Ltd", "Developpeur"],
])("%s, %s is the same job as %s, %s", (company, title, otherCompany, otherTitle) => {
  expect(sameJobKey(company, title)).toBe(sameJobKey(otherCompany, otherTitle));
});

test.each([
  ["Quillon Labs", "Senior engineer"],
  ["Quillon", "Engineer"],
  ["The Company", "Engineer"],
])("%s, %s is another job", (company, title) => {
  expect(sameJobKey(company, title)).not.toBe(sameJobKey("Quillon Labs", "Engineer"));
});

test("C, C++ and C# are three jobs", () => {
  const keys = ["C developer", "C++ developer", "C# developer"].map((title) => sameJobKey("Quillon", title));
  expect(new Set(keys).size).toBe(3);
});

test("a company named only by its legal form still has a name", () => {
  expect(sameJobKey("Company Co", "Engineer")).not.toBe(sameJobKey("Limited", "Engineer"));
});
