import { z } from "zod";
import { wordingSources } from "@/data/resumes";
import { readVersion, versionsForJob, type VersionForJob } from "@/data/versions";
import { addsClaims } from "@/domain/compose";
import { count } from "@/domain/words";
import type { Native } from "@/native/native";
import { ask, BadAnswer, fromAStranger } from "./ask";

const LONGEST_REASON = 200;

const SYSTEM =
  "One person keeps several versions of their résumé. Each is a list of their facts. Choose the one that " +
  "fits a job posting best, and say why in one short, plain sentence spoken to the person as “you”. Choose " +
  "only from the versions given. Name only what that version's own facts say: add no skill, tool, number or " +
  "achievement, and no praise. Answer with the version's id and the reason.";

const answer = z.object({ id: z.string(), reason: z.string() });

export interface Suggestion {
  id: string;
  reason: string;
}

/** What the database knows about the fit, for when Claude's reason says more than the facts do. */
const plainReason = ({ answers, asks }: VersionForJob): string =>
  asks === 0
    ? "Its facts are the closest to this posting."
    : `Its facts show ${count(answers)} of the ${count(asks)} ${asks === 1 ? "thing" : "things"} they ask for.`;

/** Has Claude choose which of the person's versions fits a job best. It can't make or change one. */
export async function suggestVersion(native: Native, jobId: string): Promise<Suggestion> {
  const { db } = native;
  const versions = (await versionsForJob(db, jobId)).filter((v) => v.facts > 0);
  if (versions.length < 2) throw new Error("There is nothing to choose between until two versions have facts in them.");
  const { posting, known, skillsOf } = await wordingSources(db, jobId);
  const read = await Promise.all(
    versions.map(async (version) => {
      const facts = (await readVersion(db, version.id))?.places.flatMap((place) => place.inIt) ?? [];
      return { version, facts };
    }),
  );
  const offered = read.map(({ version: { id, name }, facts }) => ({ id, name, facts: facts.map((f) => f.text) }));
  const said = await ask(native, {
    purpose: "Choose a résumé version",
    model: "haiku",
    system: SYSTEM,
    prompt: [fromAStranger(posting), "The versions:", JSON.stringify(offered)].join("\n"),
    answer,
  });
  const chosen = read.find(({ version }) => version.id === said.id);
  if (!chosen) throw new BadAnswer("Claude chose a version you don’t have. Try again, or choose one yourself.");

  const reason = said.reason.replace(/\s+/g, " ").trim();
  const backing = [chosen.version.name, ...chosen.facts.map((f) => f.text)].join("\n");
  const skills = chosen.facts.flatMap((f) => skillsOf.get(f.id) ?? []);
  const stands = reason && reason.length <= LONGEST_REASON && !addsClaims(reason, backing, skills, known);
  return { id: said.id, reason: stands ? reason : plainReason(chosen.version) };
}
