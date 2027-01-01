/** The résumé and the cover letter as files: what goes on the page, in the order it is read. */

import { paperAt } from "@/domain/country";
import { letterParagraphs, type Letter } from "@/domain/letter";
import { contactWords, placeDetails, RESUME_SECTIONS, type Resume, type ResumePlace } from "@/domain/resume";
import { writePages, type Paragraph } from "./pdf-page";

const BODY = 10.5;

const text = (words: string, more?: Partial<Paragraph>): Paragraph => ({
  words: [{ text: words }],
  size: BODY,
  ...more,
});

const heading = (words: string) => text(words, { size: 12, bold: true, above: 12 });

function top(person: Resume["person"]): Paragraph[] {
  return [
    text(person.name, { size: 20, bold: true }),
    ...(person.headline ? [text(person.headline, { size: 12 })] : []),
    { words: contactWords(person), size: BODY },
  ];
}

/** A place's name and dates stay with its first line. */
function placeGroups(place: ResumePlace): Paragraph[][] {
  const [first, ...rest] = place.lines.map((line) => text(line.text, { bullet: true, above: 2 }));
  const opening = [
    text(place.name, { size: 11, bold: true, above: 7 }),
    text(placeDetails(place)),
    ...(first ? [first] : []),
  ];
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
  return writePages(resume.person.name, groups, { regular: font, bold }, paperAt(resume.person.place));
}

/** The letter under the same name and contact line as the résumé. Its sign-off stays with what comes before. */
export function letterPdf({ person, text: letter }: Letter, font: Uint8Array, bold: Uint8Array): Promise<Uint8Array> {
  const written = letterParagraphs(letter).map((lines, p) =>
    lines.map((line, i) => text(line, { above: i > 0 ? 0 : p === 0 ? 24 : 9 })),
  );
  const groups = [...written.slice(0, -2), written.slice(-2).flat()];
  return writePages(
    `${person.name}, cover letter`,
    [top(person), ...groups],
    { regular: font, bold },
    paperAt(person.place),
  );
}
