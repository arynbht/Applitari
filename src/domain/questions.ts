/** The questions a job form asks: which are the same one, and which Applitari won't touch. */

import { PRIVATE, words } from "./private-questions";

export const PRIVATE_QUESTION =
  "Applitari never saves or drafts answers to questions like this, so answer it on the form yourself.";

export const UNSURE_QUESTION =
  "Applitari can’t tell whether this asks something private, so say that it asks nothing private or answer it on the form.";

/** English words that forms use. None is also a common word in the languages of `SHARED_WORDS`. */
const ENGLISH_WORDS = new Set(
  `about accept additional address agnostic agree and any anyone anything applied apply are around
attached authorized available based be before being biggest both bring build building built by
cannot choose citizen city commute company could country county ctc current currently customers day days degree
deployed descent desired device did does drivers driving each earliest education eight eligible
eircode email employed employee employment enjoy enterprise examples expectations expected experience
explain family favorite first five forename forenames from give given have hear heard here highest hourly hours how if interest
interested interests its join know known lakh lakhs language languages latest learn least legally length
license like looking love make manage managed many may mean medical month months more most much must
my need new next now number offer one only other our out own people period phone pincode please postcode preferred
previous previously probation profile pronunciation proud provide query reason referral referred
references relocate relocation request require required requirements right salary say seeking select
served shift should slow solved some something speak street strength strengths string suburb supplier
suppliers surname systems telephone tell than thank that the their them there these they thing things think this those
three title today town travel two united university url us used using way weakness weeks were what whats
when where whether which who whom whose why willing with within without work worked working would
write year years yes yet you your youre yourself youve zip`.split(/\s+/),
);

/**
 * English words, and names used everywhere, that are also common in Spanish, French, German,
 * Portuguese, Italian or Dutch. They count as English only beside one of `ENGLISH_WORDS`.
 */
const SHARED_WORDS = new Set(
  `a all alter am an analytics as at background been benchmarks best bi business call can check cloud
code come cover customer cv data date dates describe description diagnose do dont driver e employer
en familiar fix for four full genre github gradient graduation had hard has he i in information
interview is job last letter level licence link linkedin links location long mail man manager me
minimum mobile model name native no notice of office on open or over page past per personal place
plan portfolio position postal problem product production province range rate record relevant resume résumé
role school see sex sexe show skills so source sponsorship start state team time to tools trace type
upload use valid vet want was we website week weekend weekends will zone`.split(/\s+/),
);

/** Labels made only of `SHARED_WORDS` that are English as a whole. */
const ENGLISH_PHRASES = words("cover letter", "full name", "last name", "start date", "^province$");

/**
 * One key for a question however it is typed: case, punctuation, "*" and "(required)" aside. A "+" or
 * "#" that ends a word is part of its name, so C, C++ and C# stay three questions.
 */
export function questionKey(text: string): string {
  return text
    .normalize("NFKC")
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
  // "License#" asks for a number here, where in a key "#" is the end of a name such as C#.
  const spelled = withoutAccents(text).replace(/\+/g, " plus ").replace(/#/g, " number ");
  return [spelled, splitFieldName(spelled)].some((asked) => {
    const key = questionKey(asked);
    return PRIVATE.some((pattern) => pattern.test(key));
  });
}

/**
 * True for a question that isn't private but can't be told to be English, so `isPrivate` may have
 * missed what it asks: the person says whether it does.
 */
export function isUnsure(text: string): boolean {
  if (isPrivate(text)) return false;
  if (/(?!\p{Script=Latin})\p{L}/u.test(text.normalize("NFKC"))) return true;
  const asked = wordsOf(text);
  const english = asked.some((word) => ENGLISH_WORDS.has(word)) || ENGLISH_PHRASES.test(asked.join(" "));
  const known = asked.filter((word) => ENGLISH_WORDS.has(word) || SHARED_WORDS.has(word)).length;
  return !english || known * 2 < asked.length;
}

/** A question's words, numbers and signs aside. A form field's name has its words run together. */
function wordsOf(text: string): string[] {
  const spaced = /\s/.test(text.trim()) ? text : splitFieldName(text);
  return questionKey(spaced.replace(/[+#]/g, " "))
    .split(" ")
    .filter((word) => /\p{L}/u.test(word));
}

function withoutAccents(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "");
}

/** "dateOfBirth" as "date Of Birth", "SSNLast4" as "SSN Last 4". */
function splitFieldName(text: string): string {
  return text
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/(\p{L})(\p{N})/gu, "$1 $2")
    .replace(/(\p{N})(\p{L})/gu, "$1 $2");
}
