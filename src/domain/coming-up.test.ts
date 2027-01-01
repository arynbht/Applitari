import { describe, expect, test } from "vitest";
import { plainThanks, signedThanks, upNext, whoAndWhen, type KnownInterview } from "./coming-up";

const CLOCK = "2026-12-09T09:10";

const one = (more: Partial<KnownInterview>): KnownInterview => ({
  id: "i",
  jobId: "fennick",
  company: "Fennick Health",
  title: "Web engineer",
  state: "interview",
  contact: "",
  day: "2026-12-14",
  at: "10:00",
  minutes: 45,
  how: "video",
  withWhom: "",
  place: "",
  link: "",
  went: null,
  thanked: null,
  ...more,
});
const kinds = (...interviews: KnownInterview[]) => upNext(interviews, CLOCK).map((next) => next.kind);

describe("what an interview needs now", () => {
  test.each([
    ["later today", { day: "2026-12-09", at: "15:00" }, ["coming"]],
    ["in six days", { day: "2026-12-15" }, ["coming"]],
    ["in a week", { day: "2026-12-16" }, []],
    ["going on now", { day: "2026-12-09", at: "08:30" }, ["coming"]],
    ["just over", { day: "2026-12-09", at: "08:20" }, ["how"]],
    ["today with no time", { day: "2026-12-09", at: null }, ["coming"]],
    ["yesterday with no time", { day: "2026-12-08", at: null }, ["how"]],
    ["three weeks ago", { day: "2026-11-18" }, []],
    ["over, and it went well", { day: "2026-12-08", went: "well" }, ["thank"]],
    ["over, and thanked", { day: "2026-12-08", went: "well", thanked: "sent" }, []],
    ["over for five days", { day: "2026-12-04", went: "well" }, []],
    ["over, and they said no", { day: "2026-12-08", state: "rejected" }, []],
    ["called off by a no", { day: "2026-12-11", state: "rejected" }, []],
  ] as const)("%s", (_when, more, expected) => {
    expect(kinds(one(more))).toEqual(expected);
  });

  test("asks nothing about a first one once there is a second", () => {
    expect(kinds(one({ id: "a", day: "2026-12-03" }), one({ id: "b", day: "2026-12-11" }))).toEqual(["coming"]);
  });

  test("puts today's first, then those just over, then the week's", () => {
    const list = upNext(
      [
        one({ id: "week", jobId: "a" }),
        one({ id: "over", jobId: "b", day: "2026-12-08" }),
        one({ id: "today", jobId: "c", day: "2026-12-09", at: "16:00" }),
      ],
      CLOCK,
    );
    expect(list.map((next) => next.interview.id)).toEqual(["today", "over", "week"]);
  });
});

test("says with whom and when", () => {
  expect(whoAndWhen(one({}), "2026-12-09")).toBe("Fennick Health on Monday at 10 am");
  expect(whoAndWhen(one({ day: "2026-12-10", at: null }), "2026-12-09")).toBe("Fennick Health tomorrow");
});

test("starts a thank-you that claims nothing but that they talked", () => {
  const text = plainThanks(one({ withWhom: "Dara Finch, team lead" }), "Ines Calder");
  expect(text).toMatch(/^Hello Dara Finch,\n\nThank you for your time/);
  expect(text).toMatch(/Ines Calder$/);
  expect(plainThanks(one({}), "")).toMatch(/^Hello,\n/);
});

describe("a thank-you around drafted words", () => {
  const words = "Thank you for your time. I built the stock app.";
  const letter = (withWhom: string, said = words) => signedThanks({ withWhom }, "Ines Calder", said);

  test("greets the person they spoke with and ends with their own name", () => {
    expect(letter("Dara Finch, team lead")).toBe(`Hello Dara Finch,\n\n${words}\n\nInes Calder`);
    expect(letter("Dara Finch - team lead")).toMatch(/^Hello Dara Finch,\n/);
  });

  test.each(["", "the hiring manager", "Two engineers", "Someone from HR"])("greets nobody by “%s”", (withWhom) => {
    expect(letter(withWhom)).toBe(`Hello,\n\n${words}\n\nInes Calder`);
  });

  test("has one greeting and one closing when the draft brought its own", () => {
    expect(letter("Dara Finch", `Dear hiring team,\n\n${words}\n\nKind regards,\n[Your name]`)).toBe(
      letter("Dara Finch"),
    );
    const thanks = "Hello again was good to hear. Thank you, and until soon.";
    expect(letter("", thanks)).toContain(thanks);
  });
});
