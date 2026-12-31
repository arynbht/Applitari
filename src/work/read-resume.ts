import { z } from "zod";
import { insert, newId, type Statement } from "@/data/db";
import { addsClaims } from "@/domain/compose";
import { numbersIn } from "@/domain/numbers";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";

/** A résumé of several pages is well under this. */
const LONGEST_RESUME = 40_000;
const LONGEST_SKILL = 60;
const SHARE_OF_OWN_WORDS = 0.8;

const SYSTEM =
  "You split one person's résumé into the places they worked, studied or made something, and the facts " +
  "under each. Copy each fact in the résumé's own words: do not improve it, merge it, or add a number, " +
  "skill, tool or achievement. Keep each fact under 600 characters. A fact's skills are only the ones " +
  "the résumé names. Write dates as YYYY-MM, a year alone as January of that year, and null when there " +
  "is no date or the person is still there. Leave a detail empty when the résumé doesn't give it.";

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
      facts: z.array(z.object({ text: z.string().trim().min(1).max(600), skills: z.array(z.string()) })),
    }),
  ),
});

type Answer = z.infer<typeof answer>;
export type ImportPerson = Answer["person"];
export type ImportPlace = Answer["places"][number];
type ImportFact = ImportPlace["facts"][number];

export interface FoundResume {
  person: ImportPerson;
  places: ImportPlace[];
  /** How many facts were left out, by why. */
  dropped: { numbers: number; words: number };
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
    prompt: fromAStranger(text),
    answer,
  });
  return keepWhatItSays(found, text);
}

function keepWhatItSays({ person, places }: Answer, resume: string): FoundResume {
  const stated = new Set(numbersIn(resume));
  const written = new Set(longWords(resume));
  const dropped = { numbers: 0, words: 0 };

  const keeps = ({ text }: ImportFact) => {
    if (numbersIn(text).some((n) => !stated.has(n))) dropped.numbers += 1;
    else if (!mostlyIn(written, text)) dropped.words += 1;
    else return true;
    return false;
  };

  return {
    person: detailsIn(resume, person),
    places: places.map((place) => ({
      ...place,
      started: yearAndMonth(place.started),
      ended: yearAndMonth(place.ended),
      facts: place.facts.filter(keeps).map((fact) => ({ text: fact.text, skills: skillsIn(resume, fact.skills) })),
    })),
    dropped,
  };
}

const longWords = (text: string): string[] =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .match(/\p{L}{4,}/gu) ?? [];

function mostlyIn(written: Set<string>, text: string): boolean {
  const words = longWords(text);
  return words.filter((word) => written.has(word)).length >= words.length * SHARE_OF_OWN_WORDS;
}

const yearAndMonth = (date: string | null) => (date && /^\d{4}-(0[1-9]|1[0-2])$/.test(date) ? date : null);

function skillsIn(resume: string, skills: string[]): string[] {
  const named = skills
    .map((skill) => skill.trim())
    .filter((skill) => skill && skill.length <= LONGEST_SKILL && !addsClaims(skill, resume, [], [skill]));
  return [...new Set(named)];
}

const plain = (text: string) => text.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

/** A name, address, number or link that isn't written in the résumé was made up, so it is left empty. */
function detailsIn(resume: string, { name, email, phone, links }: ImportPerson): ImportPerson {
  const whole = plain(resume);
  const written = (detail: string) => (whole.includes(plain(detail)) ? detail.trim() : "");
  return {
    name: written(name),
    email: written(email),
    phone: written(phone),
    links: links.flatMap(({ label, url }) => {
      const address = url
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/\/$/, "");
      const isWebAddress = /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(address);
      if (!isWebAddress || !written(address)) return [];
      return [{ label: label.trim() || new URL(`https://${address}`).hostname, url: `https://${address}` }];
    }),
  };
}

/** Saves what the person chose, all of it or none of it. Details they already wrote stay as they are. */
export async function saveImport({ db, now }: Native, places: ImportPlace[], person?: ImportPerson): Promise<void> {
  const at = now().toISOString();
  const added = places.flatMap(({ facts, ...place }) => {
    const placeId = newId();
    return [insert("places", { ...place, id: placeId, created_at: at }), ...facts.flatMap(factRows(placeId, at))];
  });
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
