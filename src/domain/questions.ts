/** The questions a job form asks: which are the same one, and which Vocatari won't touch. */

export const PRIVATE_QUESTION =
  "Vocatari never saves or drafts answers to questions like this, so answer it on the form yourself.";

/** Each is matched against a question's key, so it is lower case with single spaces. */
const PRIVATE = [
  // Race and ethnicity
  /\b(race|racial|ethnic|ethnicity|hispanic|latino|latina|latinx)\b/,
  // Gender, pronouns and orientation
  /\b(gender|sex|sexual|sexuality|male|female|transgender|pronouns?|orientation|lgbt\w*|gay|lesbian|bisexual|queer)\b/,
  // Disability and veteran status
  /\b(disab\w+|veterans?|military|armed forces)\b/,
  // Age and birth date
  /\b(age|aged|birth|birthday|birthdate|born|how old|d ?o ?b)\b/,
  /\b(over|under|least) (16|18|21)\b|\b(16|18|21) (or|and) (over|older)\b/,
  // Religion
  /\b(religion|religious|faith)\b/,
  // Criminal record
  /\b(criminal|crimes?|convicted|convictions?|felony|felonies|misdemeanou?rs?|arrests?|arrested|offen[cs]es?)\b/,
  // Passwords
  /\b(password|passcode|pin)\b/,
  // Government numbers
  /\b(social security|social insurance|s ?s ?n|national insurance|passport|taxpayer|aadhaar)\b/,
  /\b(tax|national|government)( issued)? (id|identification|identity|number)\b/,
  /\b(drivers?|driving) licen[cs]e (number|no)\b/,
];

/** One key for a question however it is typed: case, punctuation, "*" and "(required)" aside. */
export function questionKey(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\((required|optional)\)/g, " ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** True for what is never saved, answered or sent to Claude. When unsure, a question is private. */
export function isPrivate(text: string): boolean {
  const key = questionKey(text);
  return PRIVATE.some((pattern) => pattern.test(key));
}
