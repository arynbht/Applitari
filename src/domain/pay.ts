export interface Pay {
  /** Dollars a year. */
  min: number | null;
  max: number | null;
  /** The words themselves, when they aren't dollars a year. */
  said: string;
}

const NOT_DOLLARS_A_YEAR =
  /[€£¥₹]|\b(?:eur|euros?|gbp|pounds?|cad|aud|inr|chf)\b|\b(?:hour(?:ly|s)?|hrs?|da(?:y|ys|ily)|week(?:ly|s)?|month(?:ly|s)?)\b|\/ ?(?:h|d|wk|mo)\b/i;

/** Reads pay a person typed, such as "$110k to $130k", "110,000 - 130,000" or "$60 an hour". */
export function readPay(typed: string): Pay {
  if (!typed.trim()) return { min: null, max: null, said: "" };
  const found = [...typed.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/gi)];
  if (found.length === 0 || found.length > 2) throw new Error("Write the pay like $110k to $130k, or $60 an hour.");
  if (NOT_DOLLARS_A_YEAR.test(typed)) return { min: null, max: null, said: typed.trim().slice(0, 100) };
  const last = found.at(-1)!;
  const amounts = found.map(([, digits = "", k]) => {
    const amount = Number(digits.replaceAll(",", ""));
    // "110 to 130k" means thousands both times.
    return Math.round(k || (last[2] && amount < 1000) ? amount * 1000 : amount);
  });
  return { min: Math.min(...amounts), max: Math.max(...amounts), said: "" };
}
