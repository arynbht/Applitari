const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  deg: "°",
  times: "×",
  frac12: "½",
  frac14: "¼",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  aacute: "á",
  acirc: "â",
  auml: "ä",
  aring: "å",
  ccedil: "ç",
  iacute: "í",
  ntilde: "ñ",
  oacute: "ó",
  ocirc: "ô",
  ouml: "ö",
  oslash: "ø",
  uacute: "ú",
  uuml: "ü",
  szlig: "ß",
};

function character(written: string, name: string): string {
  if (!name.startsWith("#")) {
    if (!Object.hasOwn(NAMED, name.toLowerCase())) return written;
    const letter = NAMED[name.toLowerCase()]!;
    // &Eacute; is the capital of &eacute;.
    return /^[A-Z][a-z]/.test(name) ? letter.toUpperCase() : letter;
  }
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : written;
}

export const decodeEntities = (text: string): string => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, character);

/** Trims each line and leaves at most one blank line between them. */
export const tidyLines = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const UNSEEN = /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?(<\/\1\s*>|$)/gi;
const TAG = /<(\/?)([a-z][a-z0-9-]*)(?:"[^"<]*"|'[^'<]*'|[^'"<>])*>/gi;
const OWN_LINE = new Set(
  "address article aside blockquote br dd div dl dt footer h1 h2 h3 h4 h5 h6 header hr li ol p pre section table tr ul".split(
    " ",
  ),
);

function lineBreakFor(_tag: string, closing: string, name: string): string {
  const tag = name.toLowerCase();
  if (tag === "li" && closing) return "";
  if (tag === "td" || tag === "th") return closing ? " " : "";
  return OWN_LINE.has(tag) ? "\n" : "";
}

/** Far more than a posting. What comes after would only slow the reading down. */
const LONGEST_HTML = 200_000;

/** HTML as the plain text a person would read, with paragraphs and list items on their own lines. */
export function htmlText(html: string): string {
  const oneLine = html.slice(0, LONGEST_HTML).replace(UNSEEN, "").replace(/\s+/g, " ");
  return tidyLines(decodeEntities(oneLine.replace(TAG, lineBreakFor)));
}
