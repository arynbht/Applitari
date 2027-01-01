import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { insert } from "@/data/db";
import { retireFact } from "@/data/facts";
import { dismissRole, otherRoles, searchForRole } from "@/data/roles";
import { saveSearch, savedSearches } from "@/data/searches";
import { fillSample } from "@/sample/fill";
import { findOtherRoles } from "./other-roles";

let app: FakeNative;
beforeEach(async () => {
  app = await fakeNative();
  await fillSample(app.db);
});

const role = (more: Record<string, unknown> = {}) => ({
  name: "Support engineer",
  titles: ["Support engineer", "technical support"],
  asks: [
    { text: "Be on call", skill: "AWS", fact: "booking" },
    { text: "Apps for the phone", skill: "React", fact: "stock" },
    { text: "Help desk tools", skill: "Help desk", fact: null },
  ],
  ...more,
});
const names = async () => (await otherRoles(app.db)).map((one) => one.name);

test("keeps each with the facts behind it and the gaps", async () => {
  app.answers = [{ roles: [role()] }];
  expect(await findOtherRoles(app)).toBe(1);
  const [found] = await otherRoles(app.db);
  expect(found).toMatchObject({ name: "Support engineer", titles: ["support engineer", "technical support"] });
  expect(found!.asks.map((ask) => [ask.text, ask.standing, ask.factId])).toEqual([
    ["Be on call", "word", "booking"],
    ["Apps for the phone", "proven", "stock"],
    ["Help desk tools", "gap", null],
  ]);
  expect(app.asked[0]!.model).toBe("sonnet");
  expect(app.asked[0]!.prompt).toContain('"id":"booking"');
});

test("shows a gap once the fact behind an ask is gone", async () => {
  app.answers = [{ roles: [role()] }];
  await findOtherRoles(app);
  await retireFact(app, "stock");
  expect((await otherRoles(app.db))[0]!.asks[1]).toMatchObject({ standing: "gap", fact: null });
});

describe("doesn't keep one", () => {
  const ask = (fact: string | null, text = "Something") => ({ text, skill: "", fact });
  test.each([
    ["that names a fact I don't have", role({ asks: [ask("booking"), ask("stock"), ask("made-up")] })],
    ["with a percentage", role({ asks: [ask("booking"), ask("stock"), ask(null, "An 80% match")] })],
    ["with a number in its name", role({ name: "Top 10 support engineer" })],
    ["with a single fact behind it", role({ asks: [ask("booking"), ask(null), ask(null)] })],
    ["with no name", role({ name: " " })],
  ])("%s", async (_why, wrong) => {
    app.answers = [{ roles: [wrong] }];
    await expect(findOtherRoles(app)).rejects.toThrow("Nothing Claude named was new and held up");
    expect(await names()).toEqual([]);
  });

  test("I search for already", async () => {
    await saveSearch(app, { id: null, name: "x", titles: ["support"], places: [], remote: true, minPay: null });
    app.answers = [{ roles: [role(), role({ name: "Data analyst" })] }];
    await findOtherRoles(app);
    expect(await names()).toEqual(["Data analyst"]);
    expect(app.asked[0]!.prompt).toContain('["support"]');
  });
});

test("dismissed, it is never put forward again", async () => {
  app.answers = [{ roles: [role()] }, { roles: [role({ name: "Support Engineers" }), role({ name: "Data analyst" })] }];
  await findOtherRoles(app);
  await dismissRole(app, (await otherRoles(app.db))[0]!.id);
  await findOtherRoles(app);
  expect(await names()).toEqual(["Data analyst"]);
  expect(app.asked[1]!.prompt).toContain('["Support engineer"]');
});

test("becomes a search in the same places and for the same pay as my first", async () => {
  const first = { id: "first", name: "Web", titles: ["web"], places: ["Boston"], remote: true, minPay: 100_000 };
  await saveSearch(app, first);
  app.answers = [{ roles: [role()] }];
  await findOtherRoles(app);
  await searchForRole(app, (await otherRoles(app.db))[0]!.id);
  expect((await savedSearches(app.db)).at(-1)).toMatchObject({
    name: "Support engineer",
    titles: ["support engineer", "technical support"],
    places: ["Boston"],
    remote: true,
    minPay: 100_000,
  });
  expect(await names()).toEqual([]);
});

test("needs proof to go by", async () => {
  const empty = await fakeNative();
  await expect(findOtherRoles(empty)).rejects.toThrow("Add a fact in My proof first.");
  expect(empty.asked).toEqual([]);
});

test("the database refuses a made-up fact and a number too", async () => {
  const at = "now";
  await app.db.batch([insert("other_roles", { id: "r", key: "r", name: "R", created_at: at })]);
  const ask = { role_id: "r", position: 1, text: "Something" };
  await expect(app.db.batch([insert("other_role_asks", { ...ask, fact_id: "nope" })])).rejects.toThrow();
  await expect(app.db.batch([insert("other_role_asks", { ...ask, text: "90% fit" })])).rejects.toThrow();
});
