import { z } from "zod";
import { resumeFor, rewordLines, wordingSources } from "@/data/resumes";
import { addsClaims } from "@/domain/compose";
import type { Native } from "@/native/native";
import { ask, fromAStranger } from "./ask";

const LONGEST_LINE = 240;

const SYSTEM =
  "You word the lines of one person's résumé for one job posting. Each line comes with its fact, in " +
  "the person's own words. Reword a line so what the posting cares about is easy to see. Say only " +
  "what the fact says: add no number, skill, tool or achievement. Keep each line under " +
  `${LONGEST_LINE} characters. Answer with each line's id and its new text.`;

const answer = z.object({ lines: z.array(z.object({ id: z.string(), text: z.string() })) });

/**
 * Has Claude word the résumé's lines for the posting. A line the person wrote is left alone unless
 * `mineToo`, and any line keeps its old words when the new ones say more than its fact or run long.
 */
export async function wordForJob(
  native: Native,
  jobId: string,
  { mineToo = false } = {},
): Promise<{ changed: number; kept: number }> {
  const resume = await resumeFor(native.db, jobId);
  if (!resume) throw new Error("Make the résumé first.");
  const lines = resume.places.flatMap((p) => p.lines);
  const toWord = lines.filter((l) => mineToo || !l.yours);
  if (toWord.length === 0) return { changed: 0, kept: lines.length };
  const { posting, known, skillsOf } = await wordingSources(native.db, jobId);
  const { lines: worded } = await ask(native, {
    purpose: "Word a résumé",
    model: "sonnet",
    system: SYSTEM,
    prompt: [fromAStranger(posting), "The lines:", JSON.stringify(toWord.map(({ id, fact }) => ({ id, fact })))].join(
      "\n",
    ),
    answer,
  });

  const offered = new Map(worded.map((w) => [w.id, w.text.replace(/\s+/g, " ").trim()]));
  const changes = toWord.flatMap(({ id, text, fact, factId }) => {
    const to = offered.get(id);
    if (!to || to === text || to.length > LONGEST_LINE) return [];
    return addsClaims(to, fact, skillsOf.get(factId) ?? [], known) ? [] : [{ id, from: text, to }];
  });
  await rewordLines(native.db, changes);
  // Counted from what was saved: a line the person changed meanwhile keeps their words.
  const now = (await resumeFor(native.db, jobId))?.places.flatMap((p) => p.lines) ?? [];
  const changed = changes.filter(({ id, to }) => now.some((line) => line.id === id && line.text === to)).length;
  return { changed, kept: lines.length - changed };
}
