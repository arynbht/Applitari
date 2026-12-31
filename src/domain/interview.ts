/** Getting ready for an interview: the questions a posting leads to, and what to say to each. */

import { nextProof, type Standing } from "./standing";

/** Claude's wording for one question. Each part may be missing. */
export interface Notes {
  start?: string;
  then?: string;
  missing?: string;
}

/** Works for any ask, "Python services" and "Make slow pages fast" alike. */
export const plainQuestion = (ask: string, standing: Standing): string =>
  standing === "gap" ? `What do you know about “${ask}”?` : `What have you done that shows “${ask}”?`;

/** Things worth asking them, from what they asked for: first what the person can do, then what they can't. */
export function plainToAsk(asks: { text: string; standing: Standing }[]): string[] {
  const shown = asks.filter((a) => a.standing !== "gap").slice(0, 2);
  const gap = asks.find((a) => a.standing === "gap");
  return [
    ...shown.map((a) => `Where does “${a.text}” come up in this job?`),
    ...(gap ? [`How soon would I need “${gap.text}”, and who would I learn it from?`] : []),
  ];
}

export interface Backing {
  text: string;
  place: string;
  standing: "proven" | "word";
  openNumber: string | null;
  proofs: { kind: string; label: string; url: string }[];
}

export interface Point {
  label: string;
  text: string;
  link?: { label: string; url: string };
}

const NEAREST = "Say no plainly, then the nearest true thing: ";

/** What to say when there is nothing to show: the person's own plan, else the nearest thing they did. */
export function gapAnswer(notes: Notes, plan: string): string {
  if (plan) return plan;
  return notes.start ? `${NEAREST}${notes.start}` : "Say no plainly, then how you would learn it.";
}

/** The points to talk from. Anything Claude didn't word is in the fact's own words. */
export function points(
  { notes, plan }: { notes: Notes; plan: string },
  fact: Backing | null,
  second: Backing | null,
): Point[] {
  const planned = plan ? [{ label: "Your plan", text: plan }] : [];
  if (!fact) return planned.length > 0 ? planned : [{ label: "Start with", text: gapAnswer(notes, "") }];
  const link = fact.proofs.find((p) => p.kind === "link");
  const missing = fact.openNumber
    ? `${nextProof(fact.openNumber)} Say it, or leave the number out.`
    : (notes.missing ?? "");
  return [
    ...planned,
    { label: "Start with", text: notes.start ?? fact.text },
    ...(notes.then ? [{ label: "Then what it had to do", text: notes.then }] : []),
    ...(link
      ? [
          {
            label: "Offer to show it",
            text: "Have it open before you talk:",
            link: { label: link.label, url: link.url },
          },
        ]
      : []),
    ...(second ? [{ label: "If they want a second one", text: secondOne(second) }] : []),
    ...(missing ? [{ label: "What your proof doesn’t say", text: missing }] : []),
  ];
}

function secondOne({ place, text, standing }: Backing): string {
  const onWord = standing === "word" ? " That is on your word, so be ready to say how." : "";
  return `${place}: ${text}${onWord}`;
}
