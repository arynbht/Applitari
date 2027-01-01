// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { dialogsOpen, show } from "@test/screen";
import { savedSearches } from "@/data/searches";
import { fillSample } from "@/sample/fill";
import { fillRoles } from "@/sample/roles";
import { RolesScreen } from "./roles-screen";

beforeAll(dialogsOpen);
afterEach(cleanup);

let native: FakeNative;
beforeEach(async () => {
  native = await fakeNative();
  await fillSample(native.db);
});

const headline = async (said: string) =>
  waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent.trim()).toBe(said));

test("shows each kind with the facts behind it and the gaps, and no number for how well it fits", async () => {
  await fillRoles(native.db);
  show(native, <RolesScreen />);
  await headline("Two other kinds of work your proof would fit.");
  const support = within(screen.getByRole("region", { name: "Support engineer" }));
  const rows = support.getAllByRole("listitem");
  expect(rows[0]!.textContent).toContain("Runs the booking APIs on AWS");
  expect(rows[2]!.textContent).toContain("Nothing to show yet.");
  expect(document.body.textContent).not.toMatch(/\d+% (fit|match)|score/i);
});

test("turns one into a search and dismisses the other", async () => {
  await fillRoles(native.db);
  const user = show(native, <RolesScreen />);
  await user.click(await screen.findByRole("button", { name: "Search for Support engineer" }));
  expect(await screen.findByText(/^Support engineer is one of your searches now/)).toBeTruthy();
  expect((await savedSearches(native.db)).map((search) => search.name)).toContain("Support engineer");
  await user.click(await screen.findByRole("button", { name: "Never show Accessibility tester" }));
  await headline("See what else your proof would fit.");
});

test("asks Claude only when I press, and says when there is nothing", async () => {
  native.answers = [{ roles: [] }];
  const user = show(native, <RolesScreen />);
  const look = await screen.findByRole("button", { name: "Look for other kinds of work" });
  expect(native.asked).toEqual([]);
  await user.click(look);
  expect(await screen.findByText(/^Claude found no other kind of work/)).toBeTruthy();
});
