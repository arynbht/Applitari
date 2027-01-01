/** What the font of the résumé's and the letter's PDF can write. */

/** Every sign both of its weights have, in ranges. src/work/resume-pdf.test.ts holds this to the font. */
const SIGNS = [
  String.raw`\u0021-\u007e\u00a1-\u00ac\u00ae-\u017e\u018f\u0192\u019d\u01a0\u01a1\u01af\u01b0\u01cd-\u01d4\u01e6`,
  String.raw`\u01e7\u01ea\u01eb\u01fa-\u01ff\u0218-\u021b\u0232\u0233\u0237\u0259\u0272\u02c6\u02c7\u02d8-\u02dd`,
  String.raw`\u02f5\u02f6\u0374\u0375\u037e\u0384\u0385\u0387\u0394\u03a9\u03bc\u03c0\u1e20\u1e21\u1e44\u1e45`,
  String.raw`\u1e80-\u1e85\u1e9e\u1ea0-\u1ef9\u2013-\u2015\u2018-\u201a\u201c-\u201e\u2020-\u2023\u2025\u2026`,
  String.raw`\u2030\u2031\u2039\u203a\u2044\u2074\u20ab\u20ac\u20b1\u20b3\u20b4\u20b8\u20bd\u2116\u2122\u2126`,
  String.raw`\u215b-\u215e\u2190\u2192\u2202\u2205\u2206\u220f\u2211\u2212\u2215\u221a\u221e\u222b\u2248\u2260`,
  String.raw`\u2264\u2265\u25ca\ufb01\ufb02`,
];
const IN_FONT = new RegExp(`[\\s${SIGNS.join("")}]`, "u");

/** Pasted text brings unseen characters and look-alike hyphens that break words for a hiring system. */
export const plainLetters = (text: string): string =>
  text
    .normalize("NFC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[\u2010\u2011]/g, "-");

/** The first sign in it that would print as an empty box, or an accent that stands alone. */
export const signNotInFont = (text: string): string | undefined =>
  [...plainLetters(text)].find((sign) => !IN_FONT.test(sign));

/** A letter, a number or an accent on one. Only the marks that colour an emoji or box it are none. */
const PART_OF_A_WORD = /[\p{L}\p{N}]|(?![\ufe00-\ufe0f\u20e3])\p{M}/u;

/** A name without its emoji and other signs the font lacks. Empty when letters would be missing from it. */
export function nameInFont(name: string): string {
  const lacking = [...plainLetters(name)].filter((sign) => !IN_FONT.test(sign));
  if (lacking.length === 0) return name.trim();
  if (lacking.some((sign) => PART_OF_A_WORD.test(sign))) return "";
  const kept = [...plainLetters(name)].filter((sign) => IN_FONT.test(sign)).join("");
  return PART_OF_A_WORD.test(kept) ? kept.replace(/\s+/g, " ").trim() : "";
}
