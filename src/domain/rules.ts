import type { Posting, Rules } from "./posting";

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether the words are in the text, as whole words and whatever the case. */
function says(text: string, words: string): boolean {
  const phrase = words.trim().split(/\s+/).map(literal).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const written = (list: string[]) => list.filter((words) => words.trim());

const saysOneOf = (text: string, list: string[]) => written(list).some((words) => says(text, words));

const allows = (text: string, list: string[]) => written(list).length === 0 || saysOneOf(text, list);

function paysEnough({ payMin, payMax }: Posting, least: number | null): boolean {
  const most = payMax ?? payMin;
  return least === null || most === null || most >= least;
}

export const isAvoided = (company: string, { avoid }: Rules): boolean => saysOneOf(company, avoid);

/** Whether the person will consider this job, by their own rules. */
export function fits(posting: Posting, company: string, rules: Rules): boolean {
  return (
    allows(posting.title, rules.titles) &&
    ((rules.remote && posting.remote) || allows(posting.place, rules.places)) &&
    paysEnough(posting, rules.minPay) &&
    !isAvoided(company, rules)
  );
}
