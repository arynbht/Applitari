/** A résumé or a cover letter as the file the person chose. Word says what the PDF says, in the same order. */

import { paperAt } from "@/domain/country";
import { isLetter, letterParagraphs, type Letter, type Paper } from "@/domain/letter";
import { contactWords, placeDetails, RESUME_SECTIONS, type FileKind, type Resume } from "@/domain/resume";
import { wordFile, type WordParagraph } from "./word-page";

export type MakePdf = (paper: Paper) => Promise<Uint8Array>;

/** The PDF needs the screen's fonts, so it is handed in. */
export async function makeFile(paper: Paper, kind: FileKind, makePdf: MakePdf): Promise<Uint8Array> {
  if (kind === "pdf") return makePdf(paper);
  return isLetter(paper) ? letterWord(paper) : resumeWord(paper);
}

const said = (look: WordParagraph["look"], text: string, keepNext = false): WordParagraph[] =>
  text ? [{ look, words: [{ text }], keepNext }] : [];

const top = (person: Resume["person"]): WordParagraph[] => [
  ...said("Title", person.name),
  ...said("Subtitle", person.headline),
  { look: "Normal", words: contactWords(person) },
];

export function resumeWord({ person, places, skills }: Resume): Uint8Array {
  return wordFile({ title: `${person.name}, résumé`, author: person.name, paper: paperAt(person.place) }, [
    ...top(person),
    ...RESUME_SECTIONS.flatMap(([kind, title]) => {
      const own = places.filter((place) => place.kind === kind);
      if (own.length === 0) return [];
      return [
        ...said("Heading1", title),
        ...own.flatMap((place) => [
          ...said("Heading2", place.name),
          ...said("Normal", placeDetails(place), true),
          ...place.lines.flatMap((line) => said("ListBullet", line.text)),
        ]),
      ];
    }),
    ...(skills.length > 0 ? [...said("Heading1", "Skills"), ...said("Normal", skills.join(", "))] : []),
  ]);
}

export function letterWord({ person, text }: Letter): Uint8Array {
  return wordFile({ title: `${person.name}, cover letter`, author: person.name, paper: paperAt(person.place) }, [
    ...top(person),
    ...letterParagraphs(text).flatMap((lines) => said("BodyText", lines.join("\n"))),
  ]);
}
