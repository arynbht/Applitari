import type { Search } from "./posting";
import { pay } from "./words";

/** "a", "a or b", "a, b or c". */
export const either = (words: string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;

/** "Remote or Boston, from $125k", "Anywhere, any pay". */
export function whereAndPay({ places, remote, minPay, payCurrency }: Search): string {
  const where = [...(remote ? ["Remote"] : []), ...places];
  return `${either(where) || "Anywhere"}, ${minPay === null ? "any pay" : `from ${pay(minPay, null, payCurrency)}`}`;
}

/** "Titles with web, frontend or accessibility". */
export const whichTitles = ({ titles }: Pick<Search, "titles">): string =>
  titles.length > 0 ? `Titles with ${either(titles)}` : "Any job title";
