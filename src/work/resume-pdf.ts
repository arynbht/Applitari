/** The résumé as a file: what goes on the page, in the order it is read. */

import { countryIn, paperOf, personCountry } from "@/domain/country";
import { RESUME_SECTIONS, shortLink, type Resume, type ResumePlace } from "@/domain/resume";
import { span } from "@/domain/words";
import { writePages, type Paragraph, type Word } from "./pdf-page";

const BODY = 10.5;

const text = (words: string, more?: Partial<Paragraph>): Paragraph => ({
  words: [{ text: words }],
  size: BODY,
  ...more,
});

const heading = (words: string) => text(words, { size: 12, bold: true, above: 12 });

function link(url: string): Word {
  const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return {
    text: shortLink(url),
    url: URL.canParse(full) ? new URL(full).href : undefined,
  };
}

function contactLine({ email, phone, place, links }: Resume["person"]): Paragraph {
  const items: Word[] = [
    ...[email, phone, place].filter(Boolean).map((item) => ({ text: item })),
    ...links.map((l) => link(l.url)),
  ];
  const words = items.map((item, i) => (i < items.length - 1 ? { ...item, text: `${item.text},` } : item));
  return { words, size: BODY };
}

function top(person: Resume["person"]): Paragraph[] {
  return [
    text(person.name, { size: 20, bold: true }),
    ...(person.headline ? [text(person.headline, { size: 12 })] : []),
    contactLine(person),
  ];
}

/** A place's name and dates stay with its first line. */
function placeGroups(place: ResumePlace): Paragraph[][] {
  const [first, ...rest] = place.lines.map((line) => text(line.text, { bullet: true, above: 2 }));
  const details = [place.role, place.town, span(place.started, place.ended)].filter(Boolean).join(". ");
  const opening = [text(place.name, { size: 11, bold: true, above: 7 }), text(details), ...(first ? [first] : [])];
  return [opening, ...rest.map((line) => [line])];
}

function section(title: string, places: ResumePlace[]): Paragraph[][] {
  const [opening, ...rest] = places.flatMap(placeGroups);
  return opening ? [[heading(title), ...opening], ...rest] : [];
}

/** On the paper of the country the person wrote under their name, or else of the one they are in. */
export function resumePdf(resume: Resume, font: Uint8Array, bold: Uint8Array): Promise<Uint8Array> {
  const groups = [
    top(resume.person),
    ...RESUME_SECTIONS.flatMap(([kind, title]) =>
      section(
        title,
        resume.places.filter((place) => place.kind === kind),
      ),
    ),
    ...(resume.skills.length > 0 ? [[heading("Skills"), text(resume.skills.join(", "), { above: 2 })]] : []),
  ];
  return writePages(
    resume.person.name,
    groups,
    { regular: font, bold },
    paperOf(countryIn(resume.person.place) ?? personCountry()),
  );
}
