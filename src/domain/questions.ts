/** The questions a job form asks: which are the same one, and which Vocatari won't touch. */

export const PRIVATE_QUESTION =
  "Vocatari never saves or drafts answers to questions like this, so answer it on the form yourself.";

/** Each is matched against a question's key, so it is lower case with single spaces. */
const PRIVATE = [
  // Race, ethnicity and national origin
  /\b(races?|racial|ethnic|ethnicit(y|ies)|hispanic|latino|latina|latinx)\b/,
  /\b(black|white|asian|african|nationalit(y|ies)|national origins?)\b/,
  // Gender, pronouns and orientation
  /\b(genders?|sex|sexes|sexual|sexuality|males?|females?|man|men|woman|women|transgender|non ?binary)\b/,
  /\b(pronouns?|orientations?|lgbt\w*|gay|lesbian|bisexual|heterosexual|homosexual|queer)\b/,
  // Disability and veteran status
  /\b(disab\w+|handicap\w*|veterans?|military|armed (forces|services))\b/,
  // Age and birth date
  /\b(ages?|aged|birth|birthdays?|birthdates?|born|how old|d ?o ?b)\b/,
  /\b(over|under|above|below|least|older than|younger than) (16|18|21)\b/,
  /\b(16|18|21)( years?)?( old| of age)?( or| and)? (older|over|above|plus)\b|\b(16|18|21) years? old\b/,
  // Religion
  /\b(religions?|religious|faiths?|church(es)?|mosques?|synagogues?)\b/,
  // Criminal record
  /\b(criminal|crimes?|convicted|convictions?|felony|felonies|misdemeanou?rs?|arrests?|arrested|offen[cs]es?|prisons?|jail)\b/,
  // Passwords
  /\b(passwords?|passcodes?|pins?)\b/,
  // Government numbers
  /\b(social security|social insurance|s ?s ?ns?|sins?|itins?|national insurance|passports?|taxpayer|aadhaar)\b/,
  /\b(tax|national|government)( issued)? (ids?|identification|identity|numbers?)\b/,
  /\bstate( issued)? (ids?|identification)\b/,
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
  // A key drops "+", which is all that says "18+" asks about age.
  const key = questionKey(text.replace(/\+/g, " plus "));
  return PRIVATE.some((pattern) => pattern.test(key));
}
