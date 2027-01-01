/** Pages of black text in one column: fonts, wrapping, page breaks and links. */

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFString, type PDFFont, type PDFPage } from "pdf-lib";
import type { Paper } from "@/domain/country";

const SIZES: Record<Paper, [width: number, height: number]> = { letter: [612, 792], a4: [595.28, 841.89] };
const MARGIN = 0.7 * 72;
const LINE_HEIGHT = 1.35;
const BULLET_INDENT = 10;

export interface Word {
  text: string;
  url?: string;
}

export interface Paragraph {
  words: Word[];
  size: number;
  bold?: boolean;
  bullet?: boolean;
  /** Space before it, left out at the top of a page. */
  above?: number;
}

interface SetParagraph extends Paragraph {
  font: PDFFont;
  indent: number;
  rows: Word[][];
}

const joined = (row: Word[]) => row.map((word) => word.text).join(" ");

/** A word wider than the column, such as a long address, is cut where it has to be. */
function pieces(word: Word, fits: (text: string) => boolean): Word[] {
  const cut: string[] = [];
  let piece = "";
  for (const letter of word.text) {
    if (piece && !fits(piece + letter)) {
      cut.push(piece);
      piece = "";
    }
    piece += letter;
  }
  return [...cut, piece].map((text) => ({ ...word, text }));
}

function wrap(words: Word[], fits: (text: string) => boolean): Word[][] {
  const rows: Word[][] = [];
  for (const word of words.flatMap((w) => pieces(w, fits))) {
    const row = rows.at(-1);
    if (row && fits(joined([...row, word]))) row.push(word);
    else rows.push([word]);
  }
  return rows;
}

/** Pasted text brings unseen characters and look-alike hyphens that break words for a hiring system. */
const plainLetters = (text: string) =>
  text
    .normalize("NFC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[\u2010\u2011]/g, "-");

/** A letter the font lacks would print as an empty box, and a loose accent as another letter. */
function checkLetters(text: string, font: PDFFont) {
  const has = new Set(font.getCharacterSet());
  const missing = [...text].find((letter) => !has.has(letter.codePointAt(0)!) || /\p{M}/u.test(letter));
  if (missing) throw new Error(`The résumé font can’t write “${missing}”. Take it out and try again.`);
}

function setParagraph(paragraph: Paragraph, font: PDFFont, width: number): SetParagraph {
  const words = paragraph.words.flatMap((word) =>
    plainLetters(word.text)
      .split(/\s+/)
      .filter(Boolean)
      .map((text) => ({ ...word, text })),
  );
  checkLetters(words.map((w) => w.text).join(""), font);
  const indent = paragraph.bullet ? BULLET_INDENT : 0;
  const fits = (text: string) => font.widthOfTextAtSize(text, paragraph.size) <= width - 2 * MARGIN - indent;
  return { ...paragraph, font, indent, rows: wrap(words, fits) };
}

const heightOf = (p: SetParagraph) => (p.above ?? 0) + p.rows.length * p.size * LINE_HEIGHT;

function addLink(page: PDFPage, url: string, [x, y, width, height]: [number, number, number, number]) {
  const { context } = page.doc;
  const link = context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [x, y, x + width, y + height],
    Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url.replace(/[()\\]/g, "\\$&")) },
  });
  page.node.addAnnot(context.register(link));
}

function drawRow(page: PDFPage, row: Word[], { font, size, indent }: SetParagraph, y: number) {
  const x = MARGIN + indent;
  page.drawText(joined(row), { x, y, size, font });
  row.forEach((word, i) => {
    if (!word.url) return;
    const before = i > 0 ? `${joined(row.slice(0, i))} ` : "";
    const widthOf = (text: string) => font.widthOfTextAtSize(text, size);
    addLink(page, word.url, [x + widthOf(before), y - size * 0.25, widthOf(word.text), size * 1.2]);
  });
}

/** Draws the groups down as many pages as they need. A group starts a new page before it is split. */
function draw(pdf: PDFDocument, groups: SetParagraph[][], paper: Paper) {
  const highest = SIZES[paper][1] - MARGIN;
  let page = pdf.addPage(SIZES[paper]);
  let top = highest;
  const atTop = () => top === highest;
  const turnUnlessFits = (height: number) => {
    if (atTop() || top - height >= MARGIN) return;
    page = pdf.addPage(SIZES[paper]);
    top = highest;
  };

  for (const group of groups) {
    turnUnlessFits(group.reduce((sum, p) => sum + heightOf(p), 0));
    for (const paragraph of group) {
      if (!atTop()) top -= paragraph.above ?? 0;
      paragraph.rows.forEach((row, i) => {
        turnUnlessFits(paragraph.size * LINE_HEIGHT);
        const y = top - paragraph.size;
        if (i === 0 && paragraph.bullet) {
          page.drawText("•", { x: MARGIN, y, size: paragraph.size, font: paragraph.font });
        }
        drawRow(page, row, paragraph, y);
        top -= paragraph.size * LINE_HEIGHT;
      });
    }
  }
}

/** Each group of paragraphs stays together on one page. */
export async function writePages(
  title: string,
  groups: Paragraph[][],
  fonts: { regular: Uint8Array; bold: Uint8Array },
  paper: Paper = "letter",
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  // Joined letters have no character of their own to be read back as, so they are switched off.
  const embed = (bytes: Uint8Array) => pdf.embedFont(bytes, { features: { liga: false, clig: false, calt: false } });
  const regular = await embed(fonts.regular);
  const bold = await embed(fonts.bold);
  draw(
    pdf,
    groups.map((group) => group.map((p) => setParagraph(p, p.bold ? bold : regular, SIZES[paper][0]))),
    paper,
  );
  return pdf.save();
}
