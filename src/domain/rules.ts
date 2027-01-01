import type { Posting, Search } from "./posting";

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether the words are in the text, as whole words and whatever the case. */
export function says(text: string, words: string): boolean {
  const phrase = words.trim().split(/\s+/).map(literal).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const written = (list: string[]) => list.filter((words) => words.trim());

const saysOneOf = (text: string, list: string[]) => written(list).some((words) => says(text, words));

type Judged = Pick<Posting, "title" | "place" | "remote" | "payMin" | "payMax">;

function isWhere(posting: Judged, { places, remote }: Search): boolean {
  if (written(places).length === 0 && !remote) return true;
  return (remote && posting.remote) || saysOneOf(posting.place, places);
}

function paysEnough({ payMin, payMax }: Judged, least: number | null): boolean {
  const most = payMax ?? payMin;
  return least === null || most === null || most >= least;
}

/** Whether a job is what this search is looking for. */
export function fits(posting: Judged, search: Search): boolean {
  return (
    (written(search.titles).length === 0 || saysOneOf(posting.title, search.titles)) &&
    isWhere(posting, search) &&
    paysEnough(posting, search.minPay)
  );
}

export const fitsAny = (posting: Judged, searches: Search[]): boolean =>
  searches.some((search) => fits(posting, search));

const QUOTED = /^["“](.+)["”]$/;

/** A name in quotes stands for that company alone, and not for others whose names have it too. */
export const onlyNamed = (company: string): string => `"${company.trim()}"`;

/** Whether the company is one the person said never to show. */
export const isAvoided = (company: string, neverShow: string[]): boolean =>
  written(neverShow).some((name) => {
    const only = QUOTED.exec(name.trim())?.[1];
    return only ? only.trim().toLowerCase() === company.trim().toLowerCase() : says(company, name);
  });

/** How many of the person's own skills a posting names: a guess at the fit before anyone reads it. */
export const skillsNamed = (text: string, skills: string[]): number =>
  written(skills).filter((skill) => says(text, skill)).length;
