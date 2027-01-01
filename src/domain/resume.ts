import type { Standing } from "./standing";
import { capital, count, span } from "./words";

/** A résumé for one job, ready to read or print. Every line carries the fact it came from. */
export interface Resume {
  person: {
    name: string;
    headline: string;
    email: string;
    phone: string;
    place: string;
    links: { label: string; url: string }[];
  };
  /** Work first, then projects, then study. Inside each, the most recent first. */
  places: ResumePlace[];
  /** Only skills some line's fact names. */
  skills: string[];
}

export interface ResumePlace {
  id: string;
  kind: "work" | "project" | "study";
  name: string;
  role: string;
  town: string;
  started: string | null;
  ended: string | null;
  lines: ResumeLine[];
}

export interface ResumeLine {
  id: string;
  text: string;
  factId: string;
  /** The fact in the person's own words. The line may be worded differently, never claim more. */
  fact: string;
  /** The person wrote these words. A résumé saved as sent may not say. */
  yours?: boolean;
  standing: Exclude<Standing, "gap">;
}

/** A résumé's places by kind, in the order they are read, with each section's title. */
export const RESUME_SECTIONS = [
  ["work", "Work"],
  ["project", "Projects"],
  ["study", "Study"],
] as const;

/** Without "https://", so that a printed page still gives the address. */
export function shortLink(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** What to say once Claude has worded a résumé. */
export function wordingResult({ changed, kept }: { changed: number; kept: number }): string {
  const lines = changed === 0 ? "No lines" : `${capital(count(changed))} ${changed === 1 ? "line" : "lines"}`;
  if (changed === 0 && kept > 1) return `${lines} changed. All ${count(kept)} kept their words.`;
  return `${lines} changed. ${capital(count(kept))} kept ${kept === 1 ? "its" : "their"} words.`;
}

/** The top of the page under the name. An address is clickable when it leads to a web page. */
export function contactWords({ email, phone, place, links }: Resume["person"]): { text: string; url?: string }[] {
  const items = [...[email, phone, place].filter(Boolean).map((text) => ({ text })), ...links.map((l) => link(l.url))];
  return items.map((item, i) => (i < items.length - 1 ? { ...item, text: `${item.text},` } : item));
}

function link(url: string) {
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return { text: shortLink(url), url: URL.canParse(full) ? new URL(full).href : undefined };
}

/** "Software engineer. Portland, Maine. Jun 2023 to now". */
export const placeDetails = ({ role, town, started, ended }: ResumePlace): string =>
  [role, town, span(started, ended)].filter(Boolean).join(". ");

/** Every word on the page. */
export const wordsOn = ({ person, places, skills }: Resume): string =>
  [
    person.name,
    person.headline,
    ...contactWords(person).map((item) => item.text),
    ...places.flatMap((place) => [place.name, placeDetails(place), ...place.lines.map((line) => line.text)]),
    ...skills,
  ].join("\n");

/** What a résumé or letter is saved and uploaded as. */
export type FileKind = "pdf" | "docx";

/** "Ines Calder, Tidewell Energy.pdf", without what a computer refuses in a file name. */
export function resumeFileName(person: string, company: string, kind: FileKind = "pdf"): string {
  const name = [safeInName(person), safeInName(company)].filter(Boolean).join(", ");
  return `${name || "Résumé"}.${kind}`;
}

/** "Ines Calder, Tidewell Energy, cover letter.pdf". */
export const letterFileName = (person: string, company: string, kind: FileKind): string =>
  `${[safeInName(person), safeInName(company), "cover letter"].filter(Boolean).join(", ")}.${kind}`;

function safeInName(part: string): string {
  const allowed = part
    .normalize("NFC")
    .replace(/[\p{Cc}<>:"/\\|?*]/gu, " ")
    .replace(/\s+/g, " ");
  return [...allowed]
    .slice(0, 39)
    .join("")
    .replace(/^[ .]+|[ .]+$/g, "");
}
