/** The questions a job form asks: which are the same one, and which Applitari won't touch. */

import { ENGLISH_WORDS } from "./english-words";
import { NAMES, ORDINARY, SHARED_WORDS } from "./known-words";
import { PRIVATE_MONEY } from "./private-money";
import { PRIVATE_ABROAD, PRIVATE_AT_HOME } from "./private-names";
import { PRIVATE, words } from "./private-questions";

export const PRIVATE_QUESTION =
  "Applitari never saves or drafts answers to questions like this, so answer it on the form yourself.";

export const UNSURE_QUESTION =
  "Applitari can’t tell whether this asks something private, so say that it asks nothing private or answer it on the form.";

/** Labels made only of `SHARED_WORDS` that are English as a whole. */
const ENGLISH_PHRASES = words("cover letter", "full name", "last name", "start date", "^province$");
const ORDINARY_ANYWHERE = new RegExp(ORDINARY, "g");

/** Letters of other alphabets, and a few rare Latin ones, beside the plain letter each looks like. */
const LOOK_ALIKES = new Map(
  ["аa вb еe кk мm нh оo рp сc тt уy хx ѕs іi јj ԁd һh ԛq ԝw ӏl", "αa βb εe ηn ιi κk νv οo ρp τt υu χx γy", "ıi ɑa ɡg"]
    .join(" ")
    .split(" ")
    .map(([letter, plain]) => [letter!, plain!]),
);

const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;

/** Without what can't be seen, such as a soft hyphen in the middle of a word. */
function withoutInvisible(text: string): string {
  return text.replace(INVISIBLE, "").normalize("NFKC");
}

/** "r a c e" and "r.a.c.e" as "race", and "U.S." as "US". */
function joinLetters(text: string): string {
  return text
    .replace(/['’]/g, "")
    .replace(/(?<![\p{L}\p{N}])\p{L}(?:([^\p{L}\p{N}]{1,3})\p{L}(?:\1\p{L})+|\.\p{L})(?![\p{L}\p{N}])/gu, (letters) =>
      letters.replace(/[^\p{L}]/gu, ""),
    );
}

/**
 * One key for a question however it is typed: case, punctuation, "*" and "(required)" aside. A "+" or
 * "#" that ends a word is part of its name, so C, C++ and C# stay three questions.
 */
export function questionKey(text: string): string {
  return withoutInvisible(text)
    .toLowerCase()
    .replace(/\((required|optional)\)/g, " ")
    .replace(/['’]/g, "")
    .replace(/(?<=[\p{L}\p{N}+])\+/gu, " plus ")
    .replace(/(?<=[\p{L}\p{N}])#/gu, " sharp ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** True for what is never saved, answered or sent to Claude. When unsure, a question is private. */
export function isPrivate(text: string): boolean {
  // What can't be seen may be inside a word, or all that stands between two.
  return [text, text.replace(INVISIBLE, " ")].some((seen) => {
    // "License#" asks for a number here, where in a key "#" is the end of a name such as C#.
    const spelled = inPlainLetters(seen).replace(/\+/g, " plus ").replace(/#/g, " number ");
    return [spelled, splitFieldName(spelled), joinLetters(spelled)].some((asked) => {
      const key = questionKey(asked);
      return [...PRIVATE, ...PRIVATE_MONEY].some((pattern) => pattern.test(key));
    });
  });
}

/**
 * True for a question that isn't private but has a word Applitari doesn't know, or can't be told to be
 * English. `isPrivate` may have missed what it asks, so the person says whether it does. The name of the
 * `company` that asks is known, where it stands as a name.
 */
export function isUnsure(text: string, company = ""): boolean {
  if (isPrivate(text)) return false;
  if (/(?!\p{Script=Latin})\p{L}/u.test(withoutInvisible(text))) return true;
  const asked = wordsOf(withoutEmployer(withoutInvisible(text), withoutInvisible(company).trim())).join(" ");
  const left = asked.replace(ORDINARY_ANYWHERE, " ").split(" ").filter(Boolean);
  const english = left.some(isEnglish) || ENGLISH_PHRASES.test(asked) || ORDINARY.test(asked);
  return !english || !left.every(isKnown);
}

const isEnglish = (word: string) => [word, ...withoutEnding(word)].some((plain) => ENGLISH_WORDS.has(plain));

/** After these a name would be what is asked about: "What is your Konfession?" */
const ASKS_ABOUT = "(?:[Yy]ours?|[Yy]ou|[Mm]y|[Aa]n?|[Aa]ny|[Hh]ave)";
const IN_A_NAME = new Set("your yours you my is are".split(" "));

/** The question without the whole name of the employer that asks it. An employer chooses its own name. */
function withoutEmployer(question: string, company: string): string {
  if (!company || couldAsk(company)) return question;
  const name = company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const edge = String.raw`[\p{L}\p{M}\p{N}]`;
  return question.replace(
    new RegExp(String.raw`(?<!${edge})(?<!(?<!${edge})${ASKS_ABOUT}\P{L}+)${name}(?:['’]s)?(?!${edge})`, "gu"),
    " ",
  );
}

/** True for a name that could itself be what a question asks about, such as Konfession. */
function couldAsk(company: string): boolean {
  const asked = (text: string) => questionKey(joinLetters(inPlainLetters(text)));
  const name = asked(company).split(" ");
  const abroad = new Set(PRIVATE_ABROAD.map(asked));
  return (
    name.some((word) => abroad.has(word) || IN_A_NAME.has(word)) || name.every((word) => PRIVATE_AT_HOME.has(word))
  );
}

/** "2nd", "9am" and "50k" are numbers. */
const isKnown = (word: string) =>
  isEnglish(word) ||
  [word, ...withoutEnding(word)].some((plain) => SHARED_WORDS.has(plain)) ||
  NAMES.has(word) ||
  /^\d+(?:st|nd|rd|th|am|pm|k)$/.test(word);

/** What "teams", "matches", "studies", "asked", "using" and "planned" may be forms of. */
function withoutEnding(word: string): string[] {
  return [
    word.replace(/(?<=..[^s])s$/, ""),
    word.replace(/(?<=.(?:[sxzo]|ch|sh))es$/, ""),
    word.replace(/(?<=..)ie[sd]$/, "y"),
    word.replace(/(?<=..)(?:ed|ing)$/, ""),
    word.replace(/(?<=..)(?:ed|ing)$/, "e"),
    word.replace(/(?<=.)(\p{L})\1(?:ed|ing)$/u, "$1"),
  ];
}

/** A question's words, numbers and signs aside. A form field's name has its words run together. */
function wordsOf(text: string): string[] {
  const seen = withoutInvisible(text);
  const spaced = /\s/.test(seen.trim()) ? seen : splitFieldName(seen);
  return questionKey(joinLetters(spaced).replace(/[+#]/g, " "))
    .split(" ")
    .filter((word) => /\p{L}/u.test(word));
}

function inPlainLetters(text: string): string {
  const plain = withoutInvisible(text).normalize("NFKD").replace(/\p{M}/gu, "");
  return plain.replace(/\p{L}/gu, (letter) => {
    const alike = LOOK_ALIKES.get(letter.toLowerCase());
    return alike === undefined ? letter : letter === letter.toLowerCase() ? alike : alike.toUpperCase();
  });
}

/** "dateOfBirth" as "date Of Birth", "SSNLast4" as "SSN Last 4". */
function splitFieldName(text: string): string {
  return text
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/(\p{L})(\p{N})/gu, "$1 $2")
    .replace(/(\p{N})(\p{L})/gu, "$1 $2");
}
