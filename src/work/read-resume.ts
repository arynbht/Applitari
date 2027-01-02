import { z } from "zod";
import { insert, newId, type Statement } from "@/data/db";
import { allPlaces, type Place } from "@/data/facts";
import { addsClaims } from "@/domain/compose";
import { numbersStartWith, personCountry } from "@/domain/country";
import { numberDates } from "@/domain/dates";
import { numbersIn } from "@/domain/numbers";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";

/** A résumé of several pages is well under this. */
const LONGEST_RESUME = 40_000;
const LONGEST_SKILL = 60;
const LONGEST_FACT = 600;
const SHARE_OF_OWN_WORDS = 0.8;

const SYSTEM =
  "You split one person's résumé into the places they worked, studied or made something, and the facts " +
  "under each. Copy each fact in the résumé's own words: do not improve it, merge it, or add a number, " +
  "skill, tool or achievement. Keep each fact under 600 characters. A fact's skills are only the ones " +
  "the résumé names. Write dates as YYYY-MM, a year alone as January of that year. Write a place's end " +
  "as now only when the résumé says the person is still there. Write null for a start the résumé doesn't " +
  "give, and null when the résumé gives no end. Leave a detail empty when the résumé doesn't give it.";

const link = z.object({ label: z.string(), url: z.string() });

const answer = z.object({
  person: z.object({ name: z.string(), email: z.string(), phone: z.string(), links: z.array(link) }),
  places: z.array(
    z.object({
      kind: z.enum(["work", "project", "study"]),
      name: z.string().trim().min(1),
      role: z.string(),
      town: z.string(),
      started: z.string().nullable(),
      ended: z.string().nullable(),
      facts: z.array(z.object({ text: z.string().trim(), skills: z.array(z.string()) })),
    }),
  ),
});

type Answer = z.infer<typeof answer>;
export type ImportPerson = Answer["person"];
export type ImportPlace = Answer["places"][number] & {
  /** The résumé gave no end that can be read, so `ended: null` doesn't mean still there. */
  endUnread?: boolean;
};
type ImportFact = ImportPlace["facts"][number];

export interface FoundResume {
  person: ImportPerson;
  places: ImportPlace[];
  /** How many places were left out, and how many facts of the others, by why. */
  dropped: { places: number; numbers: number; words: number; long: number };
}

/**
 * Has Claude split a résumé into places and facts, then keeps only what the résumé itself says.
 */
export async function readResume(native: Native, text: string): Promise<FoundResume> {
  if (!text.trim()) throw new Error("Paste your résumé, or choose a PDF of it.");
  if (text.length > LONGEST_RESUME) throw new Error("That is too long for a résumé. Paste only the résumé.");
  const found = await ask(native, {
    purpose: "Read a résumé",
    model: "haiku",
    system: SYSTEM,
    prompt: [fromAStranger(text), ...datesMeant(text)].join("\n"),
    answer,
  });
  return keepWhatItSays(found, text);
}

const datesIn = (resume: string) => numberDates(resume, numbersStartWith(personCountry()));

/** 03/04/2019 is in March or in April, by where it was written. */
function datesMeant(resume: string): string[] {
  const dates = new Map(datesIn(resume).map(({ said, month }) => [said, month]));
  if (dates.size === 0) return [];
  return ["The months of its dates in numbers:", ...[...dates].map(([said, month]) => `${said} is ${month}`)];
}

function keepWhatItSays({ person, places }: Answer, resume: string): FoundResume {
  const stated = new Set(numbersIn(resume));
  const ownWords = new Set(wordsIn(resume));
  const written = writtenIn(resume);
  const years = new Set(plain(resume).match(/(?<!\d)\d{4}(?!\d)/g));
  const named = places.filter((place) => written(place.name));
  const dropped = { places: places.length - named.length, numbers: 0, words: 0, long: 0 };

  const keeps = ({ text }: ImportFact) => {
    if (!text) return false;
    if (text.length > LONGEST_FACT) dropped.long += 1;
    else if (numbersIn(text).some((n) => !stated.has(n))) dropped.numbers += 1;
    else if (!mostlyIn(ownWords, text)) dropped.words += 1;
    else return true;
    return false;
  };

  const inNumbers = datesIn(resume);
  /** The right month for one read with the day and the month the other way round. */
  const turned = (month: string) =>
    inNumbers.some((date) => date.month === month)
      ? month
      : (inNumbers.find((date) => date.swapped === month)?.month ?? month);

  const dated = (date: string | null) => {
    const month = yearAndMonth(date);
    return month && years.has(month.slice(0, 4)) ? turned(month) : null;
  };

  /** An end before the start was read wrong, so it is asked for like one that isn't there. */
  const datesOf = (place: Answer["places"][number]) => {
    const started = dated(place.started);
    if (place.ended === "now") return { started, ended: null };
    const ended = dated(place.ended);
    return ended && !(started && ended < started) ? { started, ended } : { started, ended: null, endUnread: true };
  };

  return {
    person: detailsIn(resume, person),
    places: named.map((place) => ({
      ...place,
      role: written(place.role),
      town: written(place.town),
      ...datesOf(place),
      facts: place.facts.filter(keeps).map((fact) => ({ text: fact.text, skills: skillsIn(fact) })),
    })),
    dropped,
  };
}

const wordsIn = (text: string): string[] =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .match(/\p{L}+/gu) ?? [];

/** Short words are everywhere, so the long ones decide when there are any. */
function mostlyIn(written: Set<string>, text: string): boolean {
  const all = wordsIn(text);
  const long = all.filter((word) => word.length >= 4);
  const words = long.length > 0 ? long : all;
  return words.filter((word) => written.has(word)).length >= words.length * SHARE_OF_OWN_WORDS;
}

const yearAndMonth = (date: string | null) => (date && /^\d{4}-(0[1-9]|1[0-2])$/.test(date) ? date : null);

/** Only the skills its own words name. One from a list at the end says nothing about this fact. */
function skillsIn({ text, skills }: ImportFact): string[] {
  const named = skills
    .map((skill) => skill.trim())
    .filter((skill) => skill && skill.length <= LONGEST_SKILL && !addsClaims(skill, text, [], [skill]));
  return [...new Set(named)];
}

/** One spelling for what a keyboard or a PDF writes several ways, for comparing only. */
const plain = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[‘’‚‛ʼ]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[\p{Pd}−]/gu, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const PART_OF_A_WORD = "[\\p{L}\\p{M}\\p{N}]";

/** Chinese, Japanese and Thai are written without spaces between words. */
const UNSPACED = "[\\p{scx=Han}\\p{scx=Hira}\\p{scx=Kana}\\p{scx=Thai}]";

const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** For mail addresses, phone numbers and links, which stand whole whatever is written beside them. */
const standsWhole = (whole: string, words: string): boolean =>
  new RegExp(`(?<!${PART_OF_A_WORD})${literally(words)}(?!${PART_OF_A_WORD})`, "u").test(whole);

/**
 * Whether a name, role or town is in the text. Beside writing without spaces, and before a Korean
 * ending, the next letter doesn't make it part of a longer word. One letter alone is too little for that.
 */
function standsAsName(whole: string, words: string): boolean {
  const letters = [...words];
  if (letters.length < 2) return standsWhole(whole, words);
  const startsUnspaced = new RegExp(`^${UNSPACED}`, "u").test(words);
  const endsUnspaced = new RegExp(`${UNSPACED}$`, "u").test(words);
  // A mark before the name ends the word before it, and a mark after it belongs to its last letter.
  const before = startsUnspaced ? `(?!(?!\\p{N})${UNSPACED})${PART_OF_A_WORD}` : PART_OF_A_WORD;
  const after = endsUnspaced ? `(?!(?=\\p{L})${UNSPACED})${PART_OF_A_WORD}` : PART_OF_A_WORD;
  const ending = koreanEndingsAfter(letters.at(-1)!);
  return new RegExp(`(?<!${before})${literally(words)}${ending}(?!${after})`, "u").test(whole);
}

/**
 * The short endings Korean writes straight after a name. Which of a pair follows depends on whether the
 * name ends in a consonant, so the last syllable of a longer name (the 은 of 김지은) isn't taken for one.
 */
function koreanEndingsAfter(last: string): string {
  if (!/[가-힣]/.test(last)) return "";
  const endsInConsonant = (last.codePointAt(0)! - "가".codePointAt(0)!) % 28 !== 0;
  const paired = endsInConsonant ? ["은", "이", "을", "과"] : ["는", "가", "를", "와"];
  return `(?:${[...paired, "의", "씨", "님", "에게", "입니다"].join("|")})?`;
}

/** Gives a detail back when the résumé has it. One it doesn't have was made up, so it comes back empty. */
function writtenIn(resume: string, stands = standsAsName): (detail: string) => string {
  const whole = plain(resume);
  return (detail) => (stands(whole, plain(detail)) ? detail.trim() : "");
}

function detailsIn(resume: string, { name, email, phone, links }: ImportPerson): ImportPerson {
  const whole = writtenIn(resume, standsWhole);
  return {
    name: writtenIn(resume)(name),
    email: whole(email),
    phone: whole(phone),
    links: links.flatMap(({ label, url }) => {
      const address = url
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/\/$/, "");
      const isWebAddress = /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(address);
      if (!isWebAddress || !whole(address)) return [];
      return [{ label: label.trim() || new URL(`https://${address}`).hostname, url: `https://${address}` }];
    }),
  };
}

type PlaceAsRead = Pick<Place, "kind" | "name" | "role" | "started"> & { facts: { text: string }[] };

const sameFact = (a: { text: string }, b: { text: string }) => plain(a.text) === plain(b.text);

/**
 * Whether a place on the résumé is one already saved. Claude can read a date differently the next time,
 * so without the same start, a missing one and the same role will do, or a fact in the same words.
 */
function isSamePlace(saved: PlaceAsRead, read: PlaceAsRead): boolean {
  if (saved.kind !== read.kind || plain(saved.name) !== plain(read.name)) return false;
  const bothSay = saved.started && read.started;
  return (
    (bothSay ? saved.started === read.started : plain(saved.role) === plain(read.role)) ||
    read.facts.some((fact) => saved.facts.some((own) => sameFact(own, fact)))
  );
}

/** Whether a place on a résumé is in the person's proof already, where its dates stay as they are. */
export const isSaved = (saved: PlaceAsRead[], place: PlaceAsRead): boolean => saved.some((p) => isSamePlace(p, place));

/** How many of the facts on a résumé are in the person's proof already. */
export const alreadyThere = (saved: PlaceAsRead[], places: PlaceAsRead[]): number =>
  places.flatMap((place) => {
    const own = saved.find((p) => isSamePlace(p, place))?.facts ?? [];
    return place.facts.filter((fact) => own.some((f) => sameFact(f, fact)));
  }).length;

/**
 * Saves what the person chose, all of it or none of it. Details they already wrote stay as they are,
 * and a place or a fact that is already there isn't added twice, nor one the résumé has twice.
 */
export async function saveImport({ db, now }: Native, places: ImportPlace[], person?: ImportPerson): Promise<void> {
  const at = now().toISOString();
  const there: (PlaceAsRead & { id: string })[] = (await allPlaces(db)).map((place) => ({
    ...place,
    facts: [...place.facts],
  }));
  const added: Statement[] = [];
  for (const { facts, ...place } of places) {
    let own = there.find((p) => isSamePlace(p, { ...place, facts }));
    if (!own) {
      own = { ...place, id: newId(), facts: [] };
      there.push(own);
      added.push(insert("places", { ...place, endUnread: undefined, id: own.id, created_at: at }));
    }
    for (const fact of facts) {
      if (own.facts.some((f) => sameFact(f, fact))) continue;
      own.facts.push(fact);
      added.push(...factRows(own.id, at)(fact));
    }
  }
  await db.batch(person ? [...added, fillEmptyDetails(person)] : added);
}

const factRows =
  (placeId: string, at: string) =>
  ({ text, skills }: ImportFact): Statement[] => {
    const id = newId();
    return [
      insert("facts", { id, place_id: placeId, text, created_at: at }),
      ...skills.map((skill) => insert("fact_skills", { fact_id: id, skill })),
    ];
  };

function fillEmptyDetails({ name, email, phone, links }: ImportPerson): Statement {
  return {
    sql: `update person set
      name = case when name = '' then ? else name end,
      email = case when email = '' then ? else email end,
      phone = case when phone = '' then ? else phone end,
      links = case when links = '[]' then ? else links end
      where id = 1`,
    params: [name, email, phone, JSON.stringify(links)],
  };
}
