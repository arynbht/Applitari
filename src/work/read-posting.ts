import { z } from "zod";
import type { Db } from "@/data/db";
import { saveReading, type ReadAsk } from "@/data/jobs";
import type { Native } from "@/native/native";
import { ask, BadAnswer, fromAStranger } from "./ask";

const FEWEST_ASKS = 2;
const MOST_ASKS = 7;
const LONGEST_ASK = 160;
const LONGEST_SKILL = 60;

const SYSTEM =
  "You read one job posting and list what it asks of a person: three to seven asks, the ones that " +
  `matter most. For each, give text, the ask in under ${LONGEST_ASK} characters; quote, the words of ` +
  "the posting it comes from, copied exactly; skill, the one tool, language or field to learn for it, " +
  "by its usual name in one to three words, such as Terraform or Python, or empty when it isn't something " +
  "to study, such as clear writing; must, true when the posting requires it and false when it is nice to have; and " +
  "factId, the id of the one fact of this person's that answers it, or null. A match needs the fact to " +
  "show the ask, not merely sound close. No match is a good answer. A fact that shows " +
  "part of an ask doesn't match it: a small project doesn't show years of running a service. When the posting " +
  "wants one tool and another, give each its own ask with the same quote. When it takes one or the other, " +
  "keep a single ask, and let skill be the one this person has a fact for, or else the first.";

const answer = z.object({
  asks: z.array(
    z.object({
      text: z.string(),
      quote: z.string(),
      skill: z.string(),
      must: z.boolean(),
      factId: z.string().nullable(),
    }),
  ),
});

type Offered = z.infer<typeof answer>["asks"][number];

/** Has Claude turn a job's posting into a few quoted asks, each with the fact that answers it. */
export async function readPosting(native: Native, jobId: string): Promise<void> {
  const { db } = native;
  const [job] = await db.all<{ posting: string }>("select posting from jobs where id = ?", [jobId]);
  if (!job) throw new Error("That job isn’t here any more.");
  const facts = await db.all<{ id: string; text: string; skills: string }>(
    "select id, text, (select coalesce(group_concat(skill, ', '), '') from fact_skills where fact_id = id) as skills " +
      "from facts where retired_at is null order by created_at, rowid",
  );
  const { asks } = await ask(native, {
    purpose: "Read a posting",
    model: "haiku",
    system: SYSTEM,
    prompt: [fromAStranger(job.posting), "The facts:", JSON.stringify(facts)].join("\n"),
    answer,
  });
  const good = await keepWhatHolds(db, job.posting, asks);
  if (good.length < FEWEST_ASKS) throw new BadAnswer("Claude couldn’t find what this posting asks for. Try again.");
  await saveReading(native, jobId, good);
}

/** Checks the answer against the posting and the database: a stranger's text may have steered it. */
async function keepWhatHolds(db: Db, posting: string, offered: Offered[]): Promise<ReadAsk[]> {
  const facts = await db.all<{ id: string }>("select id from facts where retired_at is null");
  const ids = new Set(facts.map((f) => f.id));
  const spelled = await knownSpelling(db);
  return offered
    .flatMap(({ text, quote, skill, must, factId }) => {
      const words = text.trim();
      const own = ownWords(posting, quote);
      if (!words || words.length > LONGEST_ASK || !own) return [];
      const match = factId !== null && ids.has(factId) ? factId : null;
      return [{ text: words, quote: own, skill: spelled(skill), must, factId: match }];
    })
    .slice(0, MOST_ASKS);
}

/** The posting's own words for a quote whose spaces and line breaks may differ, if it has them. */
function ownWords(posting: string, quote: string): string | undefined {
  const words = quote.trim().split(/\s+/);
  if (!words[0]) return undefined;
  return new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")).exec(posting)?.[0];
}

/** Writes a skill the way the person's facts, or an earlier posting, already write it. */
async function knownSpelling(db: Db): Promise<(skill: string) => string> {
  const rows = await db.all<{ skill: string }>(
    "select skill from fact_skills union all select skill from asks where skill <> ''",
  );
  const known = new Map<string, string>();
  for (const { skill } of rows) if (!known.has(skill.toLowerCase())) known.set(skill.toLowerCase(), skill);
  return (skill) => {
    const name = skill.trim();
    if (name.length > LONGEST_SKILL) return "";
    return known.get(name.toLowerCase()) ?? name;
  };
}
