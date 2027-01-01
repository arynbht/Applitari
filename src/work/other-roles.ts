import { z } from "zod";
import { factsToDraftFrom } from "@/data/answers";
import { rolesKnown, saveRoles, type NewRole } from "@/data/roles";
import { roleKey } from "@/domain/roles";
import type { Native } from "@/native/native";
import { ask, BadAnswer } from "./ask";

const MOST_ROLES = 4;
const MOST_ASKS = 6;
const FEWEST_SHOWN = 2;
const MOST_TITLES = 3;
const LONGEST = { name: 60, text: 120, skill: 60 };

const SYSTEM =
  `You name up to ${MOST_ROLES} kinds of work, other than those one person already searches for, that what they ` +
  "have done would suit. For each, give name, the usual job title in the singular; titles, one to " +
  `${MOST_TITLES} job titles such postings use, lower case; and asks, three to ${MOST_ASKS} things such jobs usually ` +
  "ask for. For each ask, give text, in a few words; skill, the one tool, language or field to learn for it, in one " +
  "to three words, or empty; and fact, the id of the one fact that shows it, or null. A fact must show the ask, not " +
  `merely sound close, and at least ${FEWEST_SHOWN} asks of each kind need one. Leave in the asks they can't show: ` +
  "those are what they'd have to learn. Write no number, score, percentage, pay, praise or company. " +
  "Name fewer kinds rather than weak ones.";

const answer = z.object({
  roles: z.array(
    z.object({
      name: z.string(),
      titles: z.array(z.string()),
      asks: z.array(z.object({ text: z.string(), skill: z.string(), fact: z.string().nullable() })),
    }),
  ),
});

type Offered = z.infer<typeof answer>["roles"][number];

/** A kind is kept whole or not at all: one made-up fact means the rest can't be trusted either. */
function checked({ name, titles, asks }: Offered, ids: Set<string>): NewRole | null {
  const role = {
    name: name.trim(),
    titles: [...new Set([...titles].map((title) => title.trim().toLowerCase()).filter(Boolean))].slice(0, MOST_TITLES),
    asks: asks.slice(0, MOST_ASKS).map(({ text, skill, fact }) => ({
      text: text.trim(),
      skill: skill.trim(),
      factId: fact,
    })),
  };
  const named = asks.flatMap((a) => a.fact ?? []);
  const words = [role.name, ...role.titles, ...role.asks.map((a) => a.text)];
  const holds =
    roleKey(role.name) !== "" &&
    role.name.length <= LONGEST.name &&
    role.asks.every((a) => a.text !== "" && a.text.length <= LONGEST.text && a.skill.length <= LONGEST.skill) &&
    words.every((text) => !/[\d%]|:\/\//.test(text)) &&
    named.every((id) => ids.has(id)) &&
    role.asks.filter((a) => a.factId !== null).length >= FEWEST_SHOWN;
  return holds ? { ...role, titles: role.titles.length > 0 ? role.titles : [role.name.toLowerCase()] } : null;
}

/** Asks Claude for kinds of work the person isn't searching for, and keeps those that hold. Says how many. */
export async function findOtherRoles(native: Native): Promise<number> {
  const facts = await factsToDraftFrom(native.db);
  if (facts.length === 0) throw new Error("Add a fact in My proof first.");
  const known = await rolesKnown(native.db);
  const { roles } = await ask(native, {
    purpose: "Look for other kinds of work",
    model: "sonnet",
    system: SYSTEM,
    prompt: [
      "The facts:",
      JSON.stringify(facts),
      "Job titles they already search for:",
      JSON.stringify(known.searched),
      "Kinds never to name, by these or similar names:",
      JSON.stringify(known.named),
    ].join("\n"),
    answer,
  });
  const ids = new Set(facts.map((fact) => fact.id));
  const good = new Map<string, NewRole>();
  for (const offered of roles) {
    const role = checked(offered, ids);
    if (role && !known.isKnown(role.name) && !good.has(roleKey(role.name))) good.set(roleKey(role.name), role);
  }
  const kept = [...good.values()].slice(0, MOST_ROLES);
  if (kept.length === 0 && roles.length > 0)
    throw new BadAnswer("Nothing Claude named was new and held up against your facts. Add more proof, or try again.");
  await saveRoles(native, kept);
  return kept.length;
}
