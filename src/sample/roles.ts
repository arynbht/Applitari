import type { Db } from "@/data/db";
import { saveRoles, type NewRole } from "@/data/roles";
import { SAMPLE_NOW } from "./fill";

/** Kinds of work Claude would name for the sample's person. All of it is made up. */
const ROLES: NewRole[] = [
  {
    name: "Support engineer",
    titles: ["support engineer", "technical support"],
    asks: [
      { text: "Be on call for a service people rely on", skill: "AWS", factId: "booking" },
      { text: "Find out why something is slow", skill: "PostgreSQL", factId: "timetable" },
      { text: "Keep a help desk’s queue in order", skill: "Help desk tools", factId: null },
    ],
  },
  {
    name: "Accessibility tester",
    titles: ["accessibility tester", "accessibility specialist"],
    asks: [
      { text: "Test with people who can’t see the screen", skill: "Accessibility", factId: "aloud" },
      { text: "Check pages automatically on every release", skill: "CI/CD", factId: "releases" },
      { text: "Write up what fails a standard, and why", skill: "WCAG", factId: null },
    ],
  },
];

export const fillRoles = (db: Db): Promise<void> => saveRoles({ db, now: () => new Date(SAMPLE_NOW) }, ROLES);
