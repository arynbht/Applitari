/** How a requirement stands. The database works it out in the view ask_standing. */
export type Standing = "proven" | "word" | "gap";

export const STANDING_LABEL: Record<Standing, string> = { proven: "Proven", word: "Your word", gap: "Not yet" };

export function tally(standings: Standing[]): Record<Standing, number> {
  const all = { proven: 0, word: 0, gap: 0 };
  for (const s of standings) all[s] += 1;
  return all;
}

/**
 * Which job is worth the person's hour first: the share of its asks they can answer, with a
 * proven one counting half as much again as one on their word.
 */
export function fit(standings: Standing[]): number {
  if (standings.length === 0) return 0;
  const { proven, word } = tally(standings);
  return (proven * 1.5 + word) / (standings.length * 1.5);
}

const SAID: Partial<Record<string, string>> = { "2x": "double", "3x": "triple", half: "“half”" };

/** What to ask for next when a fact is only on the person's word. */
export const nextProof = (openNumber: string | null): string =>
  openNumber ? `Where does ${SAID[openNumber] ?? openNumber} come from?` : "Add proof";

/** The words around a number in a fact, to underline when it needs explaining. */
export function around(text: string, number: string): [before: string, marked: string, after: string] {
  const digits = number.replace(/[%x]$/, "");
  const at = text.replaceAll(",", "").toLowerCase().indexOf(digits);
  if (at < 0) return [text, "", ""];
  // Walk the real text, so commas inside a number don't shift the place.
  let real = 0;
  for (let plain = 0; plain < at; real++) if (text[real] !== ",") plain++;
  const end = /[\d,.]*\d(?:\s?%|\s?per ?cent|[a-z]*)?\+?/i.exec(text.slice(real))?.[0].length ?? digits.length;
  return [text.slice(0, real), text.slice(real, real + end), text.slice(real + end)];
}
