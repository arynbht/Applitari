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
};

function character(written: string, name: string): string {
  if (!name.startsWith("#")) return NAMED[name] ?? written;
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : written;
}

export const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, character);

/** Trims each line and leaves at most one blank line between them. */
export const tidyLines = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const UNSEEN = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?(<\/\1\s*>|$)/gi;
const TAG = /<(\/?)([a-z][a-z0-9-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const OWN_LINE = new Set(
  "address article aside blockquote br dd div dl dt footer h1 h2 h3 h4 h5 h6 header hr li ol p pre section table tr ul".split(
    " ",
  ),
);

function lineBreakFor(_tag: string, closing: string, name: string): string {
  const tag = name.toLowerCase();
  if (tag === "li" && closing) return "";
  return OWN_LINE.has(tag) ? "\n" : "";
}

/** HTML as the plain text a person would read, with paragraphs and list items on their own lines. */
export function htmlText(html: string): string {
  const oneLine = html.replace(UNSEEN, "").replace(/\s+/g, " ");
  return tidyLines(decodeEntities(oneLine.replace(TAG, lineBreakFor)));
}
