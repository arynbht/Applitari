import { expect, test } from "vitest";
import { isSearchedFor, roleKey } from "./roles";

test("knows a name again however it is written", () => {
  expect(roleKey("Support Engineers")).toBe(roleKey("Engineer, support"));
  expect(roleKey("Data analyst")).not.toBe(roleKey("Data engineer"));
  expect(roleKey("  ")).toBe("");
});

test("knows what is searched for already", () => {
  const searches = [{ titles: ["support"] }, { titles: [] }];
  expect(isSearchedFor("Support engineer", searches)).toBe(true);
  expect(isSearchedFor("Data analyst", searches)).toBe(false);
});
