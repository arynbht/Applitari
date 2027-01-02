import { describe, expect, test } from "vitest";
import { addsClaims, chooseFacts } from "./compose";

type Kind = "work" | "project" | "study";

const place = (kind: Kind, started: string, ended: string | null, ...ids: string[]) => ({
  kind,
  started,
  ended,
  facts: ids.map((id, i) => ({ id, createdAt: `2026-01-${String(i + 1).padStart(2, "0")}` })),
});
const many = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

describe("the lines that go on one page", () => {
  test("a fact the job asks for comes first, then the newest others, four to a place", () => {
    const places = [place("work", "2023-01", null, ...many("a", 6))];
    expect(chooseFacts(places, new Set(["a1"]))).toEqual(["a1", "a6", "a5", "a4"]);
  });

  test("work comes first, then projects, then study, the most recent first", () => {
    const places = [
      place("study", "2017-09", "2021-05", "uni"),
      place("project", "2024-02", null, "side"),
      place("work", "2019-01", "2021-01", "old"),
      place("work", "2023-06", null, "now"),
    ];
    expect(chooseFacts(places, new Set())).toEqual(["now", "old", "side", "uni"]);
  });

  test("never more than fourteen, and what the job asks for is never left out for something newer", () => {
    const places = [
      ...["2025", "2024", "2023", "2022"].map((year) => place("project", `${year}-01`, null, ...many(year, 4))),
      place("study", "2010-09", "2014-05", "asked1", "asked2"),
    ];
    const chosen = chooseFacts(places, new Set(["asked1", "asked2"]));
    expect(chosen).toHaveLength(14);
    expect(chosen).toEqual(expect.arrayContaining(["asked1", "asked2", "20254", "20231"]));
    expect(chosen.filter((id) => id.startsWith("2022"))).toEqual([]);
  });

  test("every job held keeps a line, however much else the job asks for", () => {
    const projects = [1, 2, 3, 4].map((n) => place("project", "2025-01", null, ...many(`p${n}-`, 4)));
    const places = [...projects, place("work", "2012-01", "2013-01", "first", "second")];
    const chosen = chooseFacts(places, new Set(projects.flatMap((p) => p.facts.map((f) => f.id))));
    expect(chosen).toHaveLength(14);
    expect(chosen[0]).toBe("second");
  });
});

describe("new wording for a line", () => {
  const fact = "Cut load time by 60% with PostgreSQL.";
  const known = ["PostgreSQL", "Redis", "Java", "C", "C++", "REST API"];
  const adds = (text: string, own: string[] = []) => addsClaims(text, fact, own, known);

  test("may say what the fact says in other words", () => {
    expect(adds("Made pages load 60 percent faster using PostgreSQL")).toBe(false);
  });

  test("may name a skill the fact was tagged with", () => {
    expect(adds("Cached in Redis, cutting load time by 60%", ["Redis"])).toBe(false);
  });

  test("may not state another number", () => {
    expect(adds("Cut load time by 65%")).toBe(true);
  });

  test("may not name a skill the fact lacks, in any case or in the plural", () => {
    for (const text of ["Used redis", "Wrote Java", "Wrote C++", "Built REST APIs"])
      expect(adds(text), text).toBe(true);
  });

  test("may not slip a skill in with a version number or a joining sign", () => {
    for (const text of ["Used Python3", "Used AWS+Redis", "Used AWS#1 tools"])
      expect(addsClaims(text, fact, [], ["Python", "AWS"]), text).toBe(true);
  });

  test("reads a name with a version as that name, with or without a plus", () => {
    for (const written of ["Python3", "Python3+", "Python 3.12", "Python3.12+"]) {
      expect(addsClaims("Wrote Python", `Wrote ${written}`, [], ["Python"]), written).toBe(false);
      expect(addsClaims(`Wrote ${written}`, "Wrote scripts 3.12 3", [], ["Python"]), written).toBe(true);
    }
  });

  test("tells C, C++ and C# apart, with a version or without", () => {
    const languages = ["C", "C++", "C#"];
    for (const [had, written] of [
      ["C", "C++"],
      ["C++17+", "C"],
      ["C#", "C"],
      ["C3+", "C#"],
    ])
      expect(addsClaims(`Wrote ${written}`, `Wrote ${had}`, [], languages), `${had} ${written}`).toBe(true);
    expect(addsClaims("Wrote C++", "Wrote C++17+", [], languages)).toBe(false);
    expect(addsClaims("Wrote C", "Wrote C3+", [], languages)).toBe(false);
  });

  test("is not caught by a skill that only sits inside a longer word", () => {
    expect(adds("Cut JavaScript load time")).toBe(false);
    expect(addsClaims("Wrote C++", "Wrote C++", [], known)).toBe(false);
    expect(addsClaims("Wrote C#", "Wrote C#", [], known)).toBe(false);
  });

  test("reads a skill kept in the plural and one kept in the singular as the same skill", () => {
    for (const [one, many] of [
      ["REST API", "REST APIs"],
      ["UI", "UIs"],
      ["unit test", "unit tests"],
      ["library", "libraries"],
      ["cookie", "cookies"],
      ["batch", "batches"],
      ["cache", "caches"],
      ["class", "classes"],
      ["status", "statuses"],
      ["alias", "aliases"],
      ["lens", "lenses"],
      ["database", "databases"],
      ["query", "queries"],
    ] as const)
      for (const [kept, written] of [
        [one, many],
        [many, one],
      ] as const) {
        expect(addsClaims(`Built a ${written}`, fact, [], [kept]), `${kept}: ${written}`).toBe(true);
        expect(addsClaims(`Built a ${written}`, fact, [kept], [kept]), `has ${kept}: ${written}`).toBe(false);
      }
  });

  test("does not cut short a name that only looks like a plural", () => {
    for (const [skill, short] of [
      ["Kubernetes", "Kubernete"],
      ["AWS", "AW"],
      ["aws", "aw"],
      ["Sass", "Sas"],
      ["CSS", "CS"],
    ] as const)
      expect(addsClaims(`Wrote ${short}`, fact, [], [skill]), skill).toBe(false);
    expect(addsClaims("Sent the team's mail", "Sent mail for the team", [], ["SES"]), "reworded").toBe(false);
    expect(addsClaims("Sent mail with SES", "Sent the team's mail", [], ["SES"]), "claimed").toBe(true);
  });

  test("never reads a name that ends in s without its s", () => {
    for (const [skill, short] of [
      ["Windows", "window"],
      ["Microsoft Windows", "Microsoft window"],
      ["Rails", "rail"],
      ["Ruby on Rails", "Ruby on Rail"],
      ["Pandas", "panda"],
      ["Jenkins", "Jenkin"],
      ["Kubernetes", "Kubernete"],
      ["Redis", "Redi"],
      ["Postgres", "Postgre"],
      ["Sass", "Sas"],
    ] as const) {
      expect(addsClaims(`Wrote ${short} functions`, fact, [], [skill]), skill).toBe(false);
      expect(addsClaims(`Wrote ${skill}`, `Wrote ${short}`, [], [skill]), `${skill} backed`).toBe(true);
    }
  });

  test("still reads the singular of a plural that only ends in the same word as such a name", () => {
    expect(addsClaims("Fitted a guard rail", fact, [], ["guard rails"])).toBe(true);
  });

  test("reads a name with a plus and nothing after it as that name", () => {
    for (const text of [
      "Used AWS+",
      "Used AWS+\nand more",
      "Used AWS+, daily",
      "Used AWS+.",
      "Used (AWS+)",
      "Used [AWS+]",
      "Used {AWS+}",
      "Used AWS+; daily",
    ]) {
      expect(addsClaims(text, fact, [], ["AWS"]), text).toBe(true);
      expect(addsClaims("Used AWS", text, [], ["AWS"]), `backed by ${text}`).toBe(false);
    }
  });

  test("reads C, C++, C#, Python3+ and AWS#1 the same before punctuation and at the end", () => {
    const skills = ["C", "C++", "C#", "Python", "AWS"];
    for (const after of ["", ".", ",", ")"]) {
      for (const [had, written] of [
        ["C++", "C"],
        ["C3++", "C"],
        ["C#", "C"],
        ["AWS#1", "C"],
        ["C", "C++"],
        ["C", "C#"],
      ])
        expect(addsClaims(`Wrote ${written}`, `Wrote ${had}${after}`, [], skills), `${had}${after} ${written}`).toBe(
          true,
        );
      for (const [had, written] of [
        ["C++", "C++"],
        ["C#", "C#"],
        ["Python3+", "Python"],
        ["AWS#1", "AWS"],
      ])
        expect(addsClaims(`Wrote ${written}${after}`, `Wrote ${had}${after}`, [], skills), `${had}${after}`).toBe(
          false,
        );
    }
  });

  test("reads a plus before a space as joining two skills, and C++ still as one", () => {
    for (const text of ["Used AWS+ Redis", "Used AWS + Redis"])
      expect(addsClaims(text, fact, [], ["AWS"]), text).toBe(true);
    expect(addsClaims("Wrote C++ and Redis", fact, [], ["C"])).toBe(false);
  });

  test("reads a number right after C# or C++ as the version of that language", () => {
    const languages = ["C", "C++", "C#"];
    for (const had of ["C#12", "C++17"]) expect(addsClaims("Wrote C", `Wrote ${had}`, [], languages), had).toBe(true);
    expect(addsClaims("Wrote C#", "Wrote C#12", [], languages)).toBe(false);
  });
});
