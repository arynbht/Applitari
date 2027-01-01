/** What goes on a one-page résumé, and what a line on it may say. */

import { numbersIn } from "./numbers";

const MOST_ON_A_PAGE = 14;
const MOST_FOR_A_PLACE = 4;
const KINDS = ["work", "project", "study"];

interface When {
  started: string | null;
  ended: string | null;
}

interface PlaceWithFacts extends When {
  kind: "work" | "project" | "study";
  facts: { id: string; createdAt: string }[];
}

/** Still going counts as the latest end. */
function mostRecentFirst(a: When, b: When): number {
  const key = (w: When) => `${w.ended ?? "9999-99"} ${w.started ?? ""}`;
  return key(b).localeCompare(key(a));
}

/** Work first, then projects, then study. Inside each, the most recent first. */
export function inResumeOrder(a: When & { kind: string }, b: When & { kind: string }): number {
  return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || mostRecentFirst(a, b);
}

/**
 * The facts for one page, by id, in the order they are read. Every work place gets a line first,
 * then the facts in `wanted`, then the newest of the rest.
 */
export function chooseFacts(places: PlaceWithFacts[], wanted: ReadonlySet<string>): string[] {
  const ranked = places
    .flatMap((place) => place.facts.map((fact) => ({ ...fact, place })))
    .sort(
      (a, b) =>
        Number(wanted.has(b.id)) - Number(wanted.has(a.id)) ||
        mostRecentFirst(a.place, b.place) ||
        b.createdAt.localeCompare(a.createdAt),
    );
  const oneForEachJob = places
    .filter((place) => place.kind === "work")
    .sort(mostRecentFirst)
    .flatMap((place) => ranked.find((fact) => fact.place === place) ?? []);

  const chosen = new Set<(typeof ranked)[number]>();
  for (const fact of [...oneForEachJob, ...ranked]) {
    const fromSamePlace = [...chosen].filter((c) => c.place === fact.place).length;
    if (chosen.size < MOST_ON_A_PAGE && fromSamePlace < MOST_FOR_A_PLACE) chosen.add(fact);
  }
  return ranked
    .filter((fact) => chosen.has(fact))
    .sort((a, b) => inResumeOrder(a.place, b.place))
    .map((fact) => fact.id);
}

const asPattern = (words: string) => words.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/\s+/g, "\\s+");

/** A pattern for a skill's name in the singular and the plural, whichever of the two it is kept in. */
function oneOrMany(skill: string): string {
  if (/([b-df-hj-np-tv-z]y|ies)$/i.test(skill)) return `${asPattern(skill.replace(/(y|ies)$/i, ""))}(?:ys?|ies?)`;
  // Two letters have to come before the ending, or SES would be cut to "S" and match "team's".
  if (/\p{L}{2}(ch|sh|x|s|zz)es$/iu.test(skill)) return `${asPattern(skill.slice(0, -2))}(?:es?)?`;
  // A final small "s" marks a plural, but not in Sass, Kubernetes or a short name like "aws".
  if (/(?<=..[^sS]|[A-Z]{2})s$/.test(skill) && !/kubernetes$/i.test(skill))
    return `${asPattern(skill.slice(0, -1))}(?:s(?:es)?)?`;
  return `${asPattern(skill)}${/(s|x|ch|sh|zz)$/i.test(skill) ? "(?:es|s)?" : "s?"}`;
}

function names(text: string, skill: string): boolean {
  // A version belongs to the name, and so does the "+" after it (Python3+). "++" and "#" are part of
  // the name (C++, C#) unless a letter or digit follows the "#" (AWS#1), though after a single
  // letter a number is a version (C#12). A single "+" joins two skills if a space or a name follows.
  const end = "(?![\\p{L}\\p{N}]|\\+\\+|\\+(?![\\p{L}\\p{N}\\s])|#(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}]{2})#\\d)";
  return new RegExp(`(?<![\\p{L}\\p{N}])${oneOrMany(skill.trim())}(?:\\d+\\+?)?${end}`, "iu").test(text);
}

/**
 * Whether new wording says more than its fact: a number the fact doesn't state, or a skill from
 * `known` that neither the fact nor its own skills name.
 */
export function addsClaims(text: string, fact: string, ownSkills: string[], known: string[]): boolean {
  const numbers = new Set(numbersIn(fact));
  const backing = [fact, ...ownSkills].join("\n");
  return (
    numbersIn(text).some((n) => !numbers.has(n)) || known.some((skill) => names(text, skill) && !names(backing, skill))
  );
}
