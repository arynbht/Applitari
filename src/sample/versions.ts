import { insert, type Db } from "@/data/db";
import type { Question } from "@/native/native";

/** The sample person's two résumé versions. Each is only a list of their facts. */
const VERSIONS = [
  {
    id: "backend",
    name: "Backend and data",
    usual: 1,
    facts: ["timetable", "booking", "tickets", "releases", "helper", "tides", "rocket"],
    fits: "It starts with your sailing timetable and the booking APIs, which is the work they ask about.",
  },
  {
    id: "web",
    name: "Web and accessibility",
    usual: 0,
    facts: ["booking", "stock", "releases", "aloud", "tides"],
    fits: "It starts with the stock app and the add-on that reads a page aloud, which is the work they ask about.",
  },
];

export async function fillVersions(db: Db): Promise<void> {
  await db.batch(
    VERSIONS.flatMap(({ id, name, usual, facts }) => [
      insert("resume_versions", { id, name, usual, created_at: "2026-12-07T11:00:00Z" }),
      ...facts.map((fact_id, i) => insert("resume_version_facts", { version_id: id, fact_id, position: i + 1 })),
    ]),
  );
}

/** What Claude would have said about which version fits. */
export function suggestedAlready({ prompt }: Question): unknown {
  const [posting, versions] = prompt.split("The versions:");
  if (!versions) return undefined;
  const chosen = VERSIONS[/accessib|front|react|screen reader/i.test(posting ?? "") ? 1 : 0]!;
  return { id: chosen.id, reason: chosen.fits };
}
