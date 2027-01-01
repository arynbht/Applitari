/**
 * A Word file with one column of text: real headings, real lists and links, and nothing a hiring
 * system could trip over. A .docx is a zip of a few XML files, which are written here by hand.
 */

import type { Paper } from "@/domain/country";
import { zip } from "./zip";

type Look = "Title" | "Subtitle" | "Heading1" | "Heading2" | "ListBullet" | "BodyText" | "Normal";

export interface WordParagraph {
  look: Look;
  /** Words with a space between them. A line end inside one stays. */
  words: { text: string; url?: string }[];
  /** Stays on the page of the paragraph after it. */
  keepNext?: boolean;
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const WORD_TYPES = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** Text as XML may hold it. What XML can't hold, and what nobody sees in pasted text, is dropped. */
function escaped(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffc\u{10000}-\u{10ffff}]|[\u00ad\u200b\u2060\ufeff]/gu, "")
    .replace(/[&<>"']/g, (letter) => ENTITIES[letter]!);
}

const run = (text: string) =>
  `<w:r>${escaped(text)
    .split(/\r?\n/)
    .map((line) => `<w:t xml:space="preserve">${line.replace(/[\t\r ]+/g, " ")}</w:t>`)
    .join("<w:br/>")}</w:r>`;

function paragraph({ look, words, keepNext }: WordParagraph, idOf: (url: string) => string): string {
  const runs = words.map(({ text, url }, i) => {
    const space = i < words.length - 1 ? run(" ") : "";
    return url ? `<w:hyperlink r:id="${idOf(url)}">${run(text)}</w:hyperlink>${space}` : `${run(text)}${space}`;
  });
  const about = `<w:pStyle w:val="${look}"/>${keepNext ? "<w:keepNext/>" : ""}`;
  return `<w:p><w:pPr>${about}</w:pPr>${runs.join("")}</w:p>`;
}

/** Half points for letters, twentieths of a point for space. */
function style(
  id: Look,
  name: string,
  { size, bold, above, more = "" }: { size?: number; bold?: boolean; above?: number; more?: string },
): string {
  const letters = `${bold ? "<w:b/>" : ""}${size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : ""}`;
  const space = above ? `<w:spacing w:before="${above}"/>` : "";
  return (
    `<w:style w:type="paragraph"${id === "Normal" ? ' w:default="1"' : ""} w:styleId="${id}"><w:name w:val="${name}"/>` +
    `${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/>'}<w:qFormat/>` +
    `<w:pPr>${more.replace("<space/>", space) || space}</w:pPr><w:rPr>${letters}</w:rPr></w:style>`
  );
}

const headed = (level: number) => `<w:keepNext/><space/><w:outlineLvl w:val="${level}"/>`;

const STYLES =
  `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>` +
  '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="21"/><w:szCs w:val="21"/>' +
  '<w:lang w:val="en-US"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
  "</w:docDefaults>" +
  style("Normal", "Normal", {}) +
  style("Title", "Title", { size: 40, bold: true }) +
  style("Subtitle", "Subtitle", { size: 24 }) +
  style("Heading1", "heading 1", { size: 24, bold: true, above: 240, more: headed(0) }) +
  style("Heading2", "heading 2", { size: 22, bold: true, above: 140, more: headed(1) }) +
  style("ListBullet", "List Bullet", {
    above: 40,
    more: '<w:numPr><w:numId w:val="1"/></w:numPr><space/>',
  }) +
  style("BodyText", "Body Text", { above: 180 }) +
  "</w:styles>";

const NUMBERING =
  `${HEAD}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>` +
  '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:pStyle w:val="ListBullet"/>' +
  '<w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="284" w:hanging="284"/></w:pPr>' +
  "</w:lvl></w:abstractNum>" +
  '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>';

/** Without this, Word opens the file as one from an older version. */
const SETTINGS =
  `${HEAD}<w:settings xmlns:w="${W}"><w:compat><w:compatSetting w:name="compatibilityMode" ` +
  'w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';

const TYPES =
  `${HEAD}<Types xmlns="${PACKAGE}/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  `<Override PartName="/word/document.xml" ContentType="${WORD_TYPES}.document.main+xml"/>` +
  ["styles", "numbering", "settings"]
    .map((part) => `<Override PartName="/word/${part}.xml" ContentType="${WORD_TYPES}.${part}+xml"/>`)
    .join("") +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  "</Types>";

const relationships = (links: string) =>
  `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${links}</Relationships>`;

const relationship = (id: string, type: string, target: string, more = "") =>
  `<Relationship Id="${id}" Type="${type}" Target="${target}"${more}/>`;

const PARTS = relationships(
  relationship("rId1", `${OFFICE}/officeDocument`, "word/document.xml") +
    relationship("rId2", `${PACKAGE}/relationships/metadata/core-properties`, "docProps/core.xml"),
);

const core = (title: string, author: string) =>
  `${HEAD}<cp:coreProperties xmlns:cp="${PACKAGE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">` +
  `<dc:title>${escaped(title)}</dc:title><dc:creator>${escaped(author)}</dc:creator></cp:coreProperties>`;

const SIZES: Record<Paper, string> = { letter: 'w:w="12240" w:h="15840"', a4: 'w:w="11906" w:h="16838"' };

/** The PDF's margins. */
const pageOf = (paper: Paper) =>
  `<w:sectPr><w:pgSz ${SIZES[paper]}/>` +
  '<w:pgMar w:top="1008" w:right="1008" w:bottom="1008" w:left="1008" w:header="504" w:footer="504" w:gutter="0"/></w:sectPr>';

type About = { title: string; author: string; paper: Paper };

export function wordFile({ title, author, paper }: About, page: WordParagraph[]): Uint8Array {
  const urls = [...new Set(page.flatMap((p) => p.words.flatMap(({ url }) => url ?? [])))];
  const idOf = (url: string) => `link${urls.indexOf(url) + 1}`;
  const body = page.map((p) => paragraph(p, idOf)).join("");
  const links = [
    ...["styles", "numbering", "settings"].map((part) => relationship(part, `${OFFICE}/${part}`, `${part}.xml`)),
    ...urls.map((url) => relationship(idOf(url), `${OFFICE}/hyperlink`, escaped(url), ' TargetMode="External"')),
  ];
  return zip([
    ["[Content_Types].xml", TYPES],
    ["_rels/.rels", PARTS],
    [
      "word/document.xml",
      `${HEAD}<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body}${pageOf(paper)}</w:body></w:document>`,
    ],
    ["word/_rels/document.xml.rels", relationships(links.join(""))],
    ["word/styles.xml", STYLES],
    ["word/numbering.xml", NUMBERING],
    ["word/settings.xml", SETTINGS],
    ["docProps/core.xml", core(title, author)],
  ]);
}
