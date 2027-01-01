/**
 * The numbers a text states, written one way, so a résumé line can be checked against its fact.
 * The database calls these too, and src-tauri/src/numbers.rs does the same for the installed app.
 * migrations/number-cases.json holds both to the same answers.
 */

const TOKEN =
  /[a-z]*(?:\d{1,3}(?:\.\d{3}){2,}|\d[\d,]*(?:['’]\d{3})*(?:\.\d+)?)(?:\s?%|\s?per ?cent|\s?(?:thousand|million|billion|lakhs?|crores?)|[a-z]*)|[a-z]+/g;

const WORDS: Record<string, string> = {
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  dozen: "12",
  fifteen: "15",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
  hundreds: "100",
  thousand: "1000",
  thousands: "1000",
  lakh: "100000",
  lakhs: "100000",
  million: "1000000",
  millions: "1000000",
  crore: "10000000",
  crores: "10000000",
  billion: "1000000000",
  half: "half",
  halved: "half",
  halving: "half",
  twice: "2x",
  double: "2x",
  doubled: "2x",
  doubling: "2x",
  triple: "3x",
  tripled: "3x",
  tripling: "3x",
};

const TIMES: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  m: 1e6,
  million: 1e6,
  crore: 1e7,
  crores: 1e7,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

function read(token: string): string | null {
  if (!/\d/.test(token)) return WORDS[token] ?? null;
  // A digit after a letter belongs to a name, such as S3 or OAuth2.
  if (/^[a-z]/.test(token)) return null;
  const digits = /^[\d,.'’]+/.exec(token)?.[0] ?? "";
  const tail = token.slice(digits.length).trim();
  // Two points or more stand between thousands, as in 1.200.000. One is a decimal point.
  const whole = digits.replace(/[,'’]/g, "");
  const amount = Number(/\..*\./.test(whole) ? whole.replaceAll(".", "") : whole);
  const value = String(Math.round(amount * (TIMES[tail] ?? 1) * 100) / 100);
  if (tail === "%" || tail.startsWith("per")) return `${value}%`;
  return tail === "x" ? `${value}x` : value;
}

/** Every number a text states, each once, in order. */
export function numbersIn(text: string): string[] {
  const found = (text.toLowerCase().match(TOKEN) ?? []).map(read);
  return [...new Set(found.filter((n) => n !== null))];
}

/** The numbers a careful reader would ask about: shares, multiples, and counts from ten up. */
export function claimsIn(text: string): string[] {
  return numbersIn(text).filter((n) => {
    if (/[%x]$|^half$/.test(n)) return true;
    const value = Number(n);
    return value >= 10 && !(Number.isInteger(value) && value >= 1900 && value <= 2099);
  });
}
