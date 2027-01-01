/** What a country decides: how days, times and money are written, its currency and its paper. */

/** Codes the platform can name that aren't one country. */
const NOT_A_COUNTRY = new Set(["EU", "EZ", "QO", "UN", "XA", "XB", "ZZ"]);

/** Every country by name, from the platform's own list. An old code gives way to today's. */
export function countries(): [code: string, name: string][] {
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  return letters
    .flatMap((first) => letters.map((second) => first + second))
    .filter((code) => !NOT_A_COUNTRY.has(code) && Intl.getCanonicalLocales(`und-${code}`)[0] === `und-${code}`)
    .flatMap((code): [string, string][] => {
      const name = names.of(code);
      return name ? [[code, name]] : [];
    })
    .sort(([, a], [, b]) => a.localeCompare(b));
}

const ALSO_CALLED: Record<string, string> = {
  us: "US",
  usa: "US",
  "united states of america": "US",
  uk: "GB",
  "great britain": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  "republic of ireland": "IE",
  holland: "NL",
  "czech republic": "CZ",
  turkey: "TR",
  uae: "AE",
};

/** Also a state or a town of another country, so the name alone doesn't say. */
const ALSO_ELSEWHERE = new Set(["GE", "JE", "JO", "LB", "PE", "CU", "ML"]);

let named: Map<string, string> | undefined;
const byName = () =>
  (named ??= new Map([
    ...countries()
      .filter(([code]) => !ALSO_ELSEWHERE.has(code))
      .map(([code, name]): [string, string] => [name.toLowerCase(), code]),
    ...Object.entries(ALSO_CALLED),
  ]));

/** The country a place ends with, as in "Leeds, UK" or "Remote in Canada", when it names one. */
export function countryIn(place: string): string | undefined {
  const last = place
    .split(",")
    .at(-1)!
    .toLowerCase()
    .replace(/[().]/g, "")
    .replace(/^\s*remote(?: in| from)?\b/, "")
    .replace(/^\s*the\s/, "")
    .trim();
  return byName().get(last);
}

const EURO = "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");

const CURRENCIES: Partial<Record<string, string>> = {
  ...Object.fromEntries(EURO.map((code) => [code, "EUR"])),
  ...Object.fromEntries("US PR EC SV PA".split(" ").map((code) => [code, "USD"])),
  GB: "GBP",
  CH: "CHF",
  LI: "CHF",
  CA: "CAD",
  AU: "AUD",
  NZ: "NZD",
  IN: "INR",
  PK: "PKR",
  BD: "BDT",
  LK: "LKR",
  NP: "NPR",
  SG: "SGD",
  HK: "HKD",
  TW: "TWD",
  JP: "JPY",
  CN: "CNY",
  KR: "KRW",
  PH: "PHP",
  ID: "IDR",
  MY: "MYR",
  TH: "THB",
  VN: "VND",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  IS: "ISK",
  PL: "PLN",
  CZ: "CZK",
  HU: "HUF",
  RO: "RON",
  UA: "UAH",
  TR: "TRY",
  IL: "ILS",
  AE: "AED",
  SA: "SAR",
  EG: "EGP",
  MA: "MAD",
  ZA: "ZAR",
  NG: "NGN",
  KE: "KES",
  GH: "GHS",
  BR: "BRL",
  MX: "MXN",
  AR: "ARS",
  CL: "CLP",
  CO: "COP",
  PE: "PEN",
};

/** The currency people are paid in there, or nothing when this doesn't know it. */
export const currencyOf = (country: string): string | undefined => CURRENCIES[country];

export const isCurrency = (code: string): boolean => Object.values(CURRENCIES).includes(code);

/** Those the platform's own tables give US Letter to. Everyone else prints on A4. */
const ON_LETTER = new Set("BZ CA CL CO CR GT MX NI PA PH PR SV US VE".split(" "));

export type Paper = "letter" | "a4";

export const paperOf = (country: string): Paper => (ON_LETTER.has(country) ? "letter" : "a4");

/** The paper of the country a place names, or else of the one the person is in. */
export const paperAt = (place: string, country = personCountry()): Paper => paperOf(countryIn(place) ?? country);

let here = "US";

const ofThisComputer = () =>
  new Intl.Locale(new Intl.DateTimeFormat().resolvedOptions().locale).maximize().region ?? "US";

/** The country the person said they are in, or the computer's while they haven't. */
export const orThisComputers = (country: string): string => country || ofThisComputer();

/**
 * Keeps the country the person said they are in, or the computer's while they haven't, for
 * everything written from now on. Says whether that is another one than before.
 */
export function writeFor(country: string): boolean {
  const before = here;
  here = orThisComputers(country);
  return here !== before;
}

/** The country everything is written for. */
export const personCountry = (): string => here;

/** English as it is written there. Where the platform knows none, English as most of the world writes it. */
function englishIn(country: string): string {
  const wanted = `en-${country}`;
  return new Intl.DateTimeFormat(wanted).resolvedOptions().locale === "en" ? "en-001" : wanted;
}

export const locale = (): string => englishIn(here);

/** What a date in numbers starts with there, as in 12/31 or 31/12. Nothing where years come first. */
export function numbersStartWith(country: string): "day" | "month" | undefined {
  const [first] = new Intl.DateTimeFormat(englishIn(country)).formatToParts(Date.UTC(2026, 11, 31));
  return first?.type === "day" || first?.type === "month" ? first.type : undefined;
}
